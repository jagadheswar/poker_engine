import { subscribeToRoom } from "@/lib/supabase/channel";
import { getSupabaseServerClient } from "@/lib/supabase/client";
import { generateRoomCode, isValidRoomCode } from "./code";
import { isRecord, type GameSlug, type Room, type RoomPlayer } from "./types";

/** Server-only room persistence. Supabase when configured, in-memory otherwise. */

export class RoomError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = "RoomError";
  }
}

/** globalThis keeps demo rooms alive across Next.js hot reloads. */
const globalForRooms = globalThis as unknown as { __shufflexRooms?: Map<string, Room> };
const localRooms = globalForRooms.__shufflexRooms ?? new Map<string, Room>();
globalForRooms.__shufflexRooms = localRooms;

export function maxPlayersFor(game: GameSlug): number {
  return game === "poker" ? 6 : 4;
}

export interface CreateRoomInput {
  game: GameSlug;
  mode: Room["mode"];
  hostId: string;
  players?: RoomPlayer[];
  state?: unknown;
}

function isRoomValue(value: unknown): value is Room {
  return (
    isRecord(value) &&
    typeof value.code === "string" &&
    typeof value.game === "string" &&
    typeof value.mode === "string" &&
    typeof value.hostId === "string" &&
    typeof value.status === "string" &&
    Array.isArray(value.players) &&
    typeof value.version === "number" &&
    typeof value.createdAt === "string" &&
    typeof value.updatedAt === "string"
  );
}

function nextSeat(players: readonly RoomPlayer[]): number {
  const taken = new Set(players.map((player) => player.seat));
  let seat = 0;
  while (taken.has(seat)) seat += 1;
  return seat;
}

export async function createRoom(input: CreateRoomInput): Promise<Room> {
  const supabase = getSupabaseServerClient();

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const code = generateRoomCode();
    if (await getRoom(code)) continue;

    const now = new Date().toISOString();
    const room: Room = {
      code,
      game: input.game,
      mode: input.mode,
      hostId: input.hostId,
      status: "waiting",
      players: input.players ?? [],
      state: input.state ?? null,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };

    if (supabase) {
      const { error } = await supabase.from("rooms").insert({ code, data: room });
      if (error) {
        if (error.code === "23505") continue; // code collision: try another
        throw new RoomError(`Could not create room: ${error.message}`, 500);
      }
    } else {
      if (localRooms.has(code)) continue;
      localRooms.set(code, room);
    }
    return room;
  }

  throw new RoomError("Could not allocate a unique room code", 500);
}

export async function getRoom(code: string): Promise<Room | null> {
  if (!isValidRoomCode(code)) return null;

  const supabase = getSupabaseServerClient();
  if (!supabase) return localRooms.get(code) ?? null;

  const { data, error } = await supabase
    .from("rooms")
    .select("data")
    .eq("code", code)
    .single();
  if (error) {
    if (error.code === "PGRST116") return null; // single() found no row
    throw new RoomError(`Could not load room: ${error.message}`, 500);
  }
  const row: unknown = data;
  return isRecord(row) && isRoomValue(row.data) ? row.data : null;
}

/** Persist a new revision; the server always owns version and timestamp. */
export async function saveRoom(room: Room): Promise<Room> {
  const saved: Room = {
    ...room,
    version: room.version + 1,
    updatedAt: new Date().toISOString(),
  };

  const supabase = getSupabaseServerClient();
  if (supabase) {
    const { error } = await supabase.from("rooms").update({ data: saved }).eq("code", saved.code);
    if (error) throw new RoomError(`Could not save room: ${error.message}`, 500);
  } else {
    localRooms.set(saved.code, saved);
  }
  return saved;
}

export async function deleteRoom(code: string): Promise<void> {
  const supabase = getSupabaseServerClient();
  if (supabase) {
    const { error } = await supabase.from("rooms").delete().eq("code", code);
    if (error) throw new RoomError(`Could not delete room: ${error.message}`, 500);
  } else {
    localRooms.delete(code);
  }
}

export async function joinRoom(code: string, player: RoomPlayer): Promise<Room> {
  const room = await getRoom(code);
  if (!room) throw new RoomError("Room not found", 404);
  if (room.status !== "waiting") throw new RoomError("Game has already started", 409);
  if (room.players.some((existing) => existing.id === player.id)) return room; // idempotent
  if (room.players.length >= maxPlayersFor(room.game)) throw new RoomError("Room is full", 409);

  const joined: Room = {
    ...room,
    players: [...room.players, { ...player, seat: nextSeat(room.players) }],
  };
  return saveRoom(joined);
}

/** Best-effort realtime notification; persistence never depends on it. */
export async function broadcastRoomState(code: string, room: Room, senderId = "server"): Promise<void> {
  try {
    const channel = subscribeToRoom(code, () => {});
    await channel.send({
      kind: "state",
      senderId,
      state: room.state,
      version: room.version,
      players: room.players,
    });
    await channel.unsubscribe();
  } catch {
    // Realtime is optional: clients can always re-fetch via GET /api/rooms/[code].
  }
}
