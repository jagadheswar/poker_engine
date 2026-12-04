import { NextResponse } from "next/server";
import { createRoom, getRoom, maxPlayersFor, RoomError } from "@/lib/rooms/server";
import { isValidRoomCode } from "@/lib/rooms/code";
import {
  GAME_SLUGS,
  PLAY_MODES,
  isRecord,
  type GameSlug,
  type PlayMode,
  type RoomPlayer,
} from "@/lib/rooms/types";

export const runtime = "nodejs";

const BOT_NAMES = ["Nova", "River", "Ace", "Sage", "Ember", "Juno"] as const;

function isGameSlug(value: unknown): value is GameSlug {
  return GAME_SLUGS.some((slug) => slug === value);
}

function isPlayMode(value: unknown): value is PlayMode {
  return PLAY_MODES.some((mode) => mode === value);
}

function errorResponse(error: string, status = 400): NextResponse {
  return NextResponse.json({ error }, { status });
}

function serverError(error: unknown): NextResponse {
  if (error instanceof RoomError) return errorResponse(error.message, error.status);
  console.error("rooms API error:", error);
  return errorResponse("Internal server error", 500);
}

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const code = new URL(request.url).searchParams.get("code");
    if (!code || !isValidRoomCode(code)) return errorResponse("A valid code query parameter is required");
    const room = await getRoom(code);
    if (!room) return errorResponse("Room not found", 404);
    return NextResponse.json({ room });
  } catch (error) {
    return serverError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse("Invalid JSON body");
    }
    if (!isRecord(body)) return errorResponse("Request body must be an object");

    const { game, mode, host, botCount, state } = body;
    if (!isGameSlug(game)) return errorResponse("Invalid or missing game");
    if (!isPlayMode(mode)) return errorResponse("Invalid or missing mode");
    if (
      !isRecord(host) ||
      typeof host.id !== "string" ||
      !host.id ||
      typeof host.name !== "string" ||
      !host.name
    ) {
      return errorResponse("host must be an object with id and name");
    }
    if (
      botCount !== undefined &&
      (typeof botCount !== "number" || !Number.isInteger(botCount) || botCount < 0)
    ) {
      return errorResponse("botCount must be a non-negative integer");
    }

    // Host takes seat 0; clamp bots to the game's seat limit.
    const count = Math.min(botCount ?? 0, maxPlayersFor(game) - 1);
    const players: RoomPlayer[] = [
      { id: host.id, name: host.name, isBot: false, seat: 0, ready: false },
    ];
    for (let i = 0; i < count; i += 1) {
      players.push({
        id: `bot-${i + 1}`,
        name: BOT_NAMES[i % BOT_NAMES.length],
        isBot: true,
        seat: i + 1,
        ready: false,
      });
    }

    const room = await createRoom({ game, mode, hostId: host.id, players, state: state ?? null });
    return NextResponse.json({ room, url: `/room/${room.code}` });
  } catch (error) {
    return serverError(error);
  }
}
