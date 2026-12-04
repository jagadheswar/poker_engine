import { describe, expect, it } from "vitest";
import type { Room } from "@/lib/rooms/types";
import { createBlackjackGame, startBlackjackRound } from "./blackjack";
import { createRummyGame } from "./rummy";
import { validateRoomMove } from "./validate";

function room(overrides: Partial<Room> = {}): Room {
  return {
    code: "ABC123",
    game: "blackjack",
    mode: "friends",
    hostId: "host",
    status: "waiting",
    players: [
      { id: "host", name: "Host", isBot: false, seat: 0, ready: true },
      { id: "bot-1", name: "Nova", isBot: true, seat: 1, ready: false },
    ],
    state: null,
    version: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("validateRoomMove", () => {
  it("only lets the host initialise an empty table", () => {
    expect(validateRoomMove(room(), { playerId: "host", action: "init" }).ok).toBe(true);
    expect(validateRoomMove(room(), { playerId: "bot-1", action: "init" }).ok).toBe(false);
  });

  it("rejects moves from players who are not seated", () => {
    const result = validateRoomMove(room(), { playerId: "stranger", action: "init" });
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/not seated/);
  });

  it("applies a legal move through the game engine", () => {
    const state = startBlackjackRound(createBlackjackGame({
      players: [{ id: "host", name: "Host" }, { id: "bot-1", name: "Nova", isBot: true }],
    }));
    const result = validateRoomMove(room({ state }), { playerId: "host", action: "hit" });
    expect(result.ok).toBe(true);
    expect((result.state as { players: { cards: unknown[] }[] }).players[0].cards.length).toBe(3);
  });

  it("rejects a move from the wrong turn", () => {
    const state = startBlackjackRound(createBlackjackGame({
      players: [{ id: "host", name: "Host" }, { id: "bot-1", name: "Nova", isBot: true }],
    }));
    const result = validateRoomMove(room({ state }), { playerId: "bot-1", action: "hit" });
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/not .* turn/);
  });

  it("rejects unknown actions", () => {
    const state = createBlackjackGame({ players: [{ id: "host", name: "Host" }] });
    expect(validateRoomMove(room({ state }), { playerId: "host", action: "give-me-chips" }).ok).toBe(false);
  });

  it("validates rummy meld payloads", () => {
    const state = createRummyGame({ players: [{ id: "host", name: "Host" }] });
    const result = validateRoomMove(room({ game: "rummy", state }), {
      playerId: "host",
      action: "meld",
      payload: { cards: [{ suit: "NOT_A_SUIT", rank: "A" }] },
    });
    expect(result.ok).toBe(false);
  });
});
