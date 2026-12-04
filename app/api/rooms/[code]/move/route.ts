import { NextResponse } from "next/server";
import { isValidRoomCode } from "@/lib/rooms/code";
import { broadcastRoomState, getRoom, saveRoom, RoomError } from "@/lib/rooms/server";
import { isRecord, type MoveResult, type RoomMove } from "@/lib/rooms/types";
import { validateRoomMove } from "@/lib/games/validate";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ code: string }> };

function errorResponse(error: string, status = 400): NextResponse {
  return NextResponse.json({ error }, { status });
}

function serverError(error: unknown): NextResponse {
  if (error instanceof RoomError) return errorResponse(error.message, error.status);
  console.error("move API error:", error);
  return errorResponse("Internal server error", 500);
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

    const { playerId, action, payload } = body;
    if (typeof playerId !== "string" || !playerId) return errorResponse("playerId is required");
    if (typeof action !== "string" || !action) return errorResponse("action is required");
    if (payload !== undefined && !isRecord(payload)) return errorResponse("payload must be an object");

    const room = await getRoom(code);
    if (!room) return errorResponse("Room not found", 404);

    const move: RoomMove = { playerId, action, payload: isRecord(payload) ? payload : undefined };
    const result = validateRoomMove(room, move);
    if (!result.ok) {
      return NextResponse.json<MoveResult>(result, { status: 400 });
    }

    // Only the validated state is persisted; client-supplied state is ignored.
    const saved = await saveRoom({ ...room, state: result.state ?? room.state });
    await broadcastRoomState(code, saved, playerId);

    return NextResponse.json<MoveResult>({ ok: true, state: saved.state, version: saved.version });
  } catch (error) {
    return serverError(error);
  }
}
