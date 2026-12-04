import { NextResponse } from "next/server";
import { isValidRoomCode } from "@/lib/rooms/code";
import { broadcastRoomState, getRoom, joinRoom, maxPlayersFor, RoomError } from "@/lib/rooms/server";
import { isRecord, type RoomPlayer } from "@/lib/rooms/types";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ code: string }> };
const BOT_NAMES = ["Nova", "River", "Ace", "Sage", "Ember", "Juno"] as const;

function errorResponse(error: string, status = 400): NextResponse {
  return NextResponse.json({ error }, { status });
}

function serverError(error: unknown): NextResponse {
  if (error instanceof RoomError) return errorResponse(error.message, error.status);
  console.error("room API error:", error);
  return errorResponse("Internal server error", 500);
}

function makeBots(players: readonly RoomPlayer[], count: number): RoomPlayer[] {
  const usedIds = new Set(players.map((player) => player.id));
  const bots: RoomPlayer[] = [];
  let index = 1;
  while (bots.length < count) {
    const id = `bot-${index}`;
    if (!usedIds.has(id)) {
      bots.push({
        id,
        name: BOT_NAMES[(index - 1) % BOT_NAMES.length],
        isBot: true,
        seat: players.length + bots.length,
        ready: false,
      });
    }
    index += 1;
  }
  return bots;
}

export async function GET(_request: Request, { params }: RouteContext): Promise<NextResponse> {
  try {
    const { code } = await params;
    if (!isValidRoomCode(code)) return errorResponse("Invalid room code");
    const room = await getRoom(code);
    if (!room) return errorResponse("Room not found", 404);
    return NextResponse.json({ room });
  } catch (error) {
    return serverError(error);
  }
}

export async function POST(request: Request, { params }: RouteContext): Promise<NextResponse> {
  try {
    const { code } = await params;
    if (!isValidRoomCode(code)) return errorResponse("Invalid room code");

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse("Invalid JSON body");
    }
    if (!isRecord(body)) return errorResponse("Request body must be an object");

    const { playerId, name, botCount } = body;
    if (typeof playerId !== "string" || !playerId) return errorResponse("playerId is required");
    if (typeof name !== "string" || !name) return errorResponse("name is required");
    if (
      botCount !== undefined &&
      (typeof botCount !== "number" || !Number.isInteger(botCount) || botCount < 0)
    ) {
      return errorResponse("botCount must be a non-negative integer");
    }

    const current = await getRoom(code);
    if (!current) return errorResponse("Room not found", 404);
    if (current.status !== "waiting") return errorResponse("Game has already started", 409);

    const extraBots = botCount ?? 0;
    if (current.players.length + 1 + extraBots > maxPlayersFor(current.game)) {
      return errorResponse("Room is full", 409);
    }

    let joined = await joinRoom(code, { id: playerId, name, isBot: false, seat: 0, ready: false });
    for (const bot of makeBots(current.players, extraBots)) {
      joined = await joinRoom(code, bot);
    }

    await broadcastRoomState(code, joined, playerId);
    return NextResponse.json({ room: joined });
  } catch (error) {
    return serverError(error);
  }
}
