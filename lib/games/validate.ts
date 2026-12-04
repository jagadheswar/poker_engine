/**
 * Shared move dispatcher for ShuffleX.
 *
 * The client never sends game state — only an action. Both the local bot table
 * and the server-side room validator replay actions through the exact same pure
 * game engines, so playing solo and playing with friends follow identical rules.
 * Illegal moves throw inside the engines and become a 400 response in rooms.
 */

import type { Card } from "@/lib/engine";
import type { GameSlug, MoveResult, Room, RoomMove, RoomPlayer } from "@/lib/rooms/types";
import {
  createBlackjackGame,
  blackjackHit,
  blackjackDouble,
  blackjackSplit,
  blackjackStand,
  placeBet,
  playDealer,
  startBlackjackRound,
  type BJState,
} from "./blackjack";
import {
  createHoldemGame,
  holdemAction,
  startHoldemHand,
  type HoldemState,
} from "./poker";
import {
  addRummyMeld,
  createRummyGame,
  declareRummy,
  discardRummyCard,
  drawFromDeck,
  drawFromDiscard,
  startRummyGame,
  type RummyState,
} from "./rummy";
import { newBlackjackRound, newPokerHand, newRummyRound } from "./transitions";

type Payload = Record<string, unknown>;

function isCard(value: unknown): value is Card {
  if (!value || typeof value !== "object") return false;
  const card = value as Record<string, unknown>;
  return typeof card.suit === "string" && typeof card.rank === "string";
}

function isCards(value: unknown): value is Card[] {
  return Array.isArray(value) && value.length > 0 && value.every(isCard);
}

/** Apply one legal action to a game state. Throws when the move is not allowed. */
export function applyGameAction(game: GameSlug, state: unknown, playerId: string, action: string, payload: Payload = {}): unknown {
  switch (game) {
    case "blackjack":
      return applyBlackjack(state as BJState, playerId, action, payload);
    case "poker":
      return applyPoker(state as HoldemState, playerId, action, payload);
    case "rummy":
      return applyRummy(state as RummyState, playerId, action, payload);
    default:
      throw new Error(`No game engine for "${game}"`);
  }
}

function applyBlackjack(state: BJState, playerId: string, action: string, payload: Payload): BJState {
  switch (action) {
    case "bet":
      return placeBet(state, playerId, Number(payload.amount));
    case "start":
      return startBlackjackRound(state);
    case "hit":
      return blackjackHit(state, playerId);
    case "stand":
      return blackjackStand(state, playerId);
    case "double":
      return blackjackDouble(state, playerId);
    case "split":
      return blackjackSplit(state, playerId);
    case "dealer":
      return playDealer(state);
    case "new-round":
      return newBlackjackRound(state);
    default:
      throw new Error(`Unknown blackjack action: ${action}`);
  }
}

function applyPoker(state: HoldemState, playerId: string, action: string, payload: Payload): HoldemState {
  switch (action) {
    case "start":
    case "new-hand":
      return startHoldemHand(state);
    case "fold":
    case "check":
    case "call":
    case "allin":
      return holdemAction(state, { playerId, type: action });
    case "raise": {
      const raiseTo = Number(payload.amount);
      if (!Number.isFinite(raiseTo)) throw new Error("A raise needs a valid amount");
      return holdemAction(state, { playerId, type: "raise", amount: raiseTo });
    }
    default:
      throw new Error(`Unknown poker action: ${action}`);
  }
}

function applyRummy(state: RummyState, playerId: string, action: string, payload: Payload): RummyState {
  switch (action) {
    case "start":
      return startRummyGame(state);
    case "draw-deck":
      return drawFromDeck(state, playerId);
    case "draw-discard":
      return drawFromDiscard(state, playerId);
    case "discard": {
      if (!isCard(payload.card)) throw new Error("A discard needs a card");
      return discardRummyCard(state, playerId, payload.card);
    }
    case "meld": {
      if (!isCards(payload.cards)) throw new Error("A meld needs cards");
      return addRummyMeld(state, playerId, payload.cards);
    }
    case "declare":
      return declareRummy(state, playerId);
    case "new-round":
      return newRummyRound(state);
    case "sort":
      return state;
    default:
      throw new Error(`Unknown rummy action: ${action}`);
  }
}

/** Validate a room move against authoritative state without trusting the client. */
function createInitialState(game: GameSlug, players: readonly RoomPlayer[]): unknown {
  const seats = players.map((player) => ({ id: player.id, name: player.name, isBot: player.isBot, stack: 1000 }));
  if (game === "blackjack") return createBlackjackGame({ players: seats, decks: 6 });
  if (game === "poker") return createHoldemGame({ players: seats, blinds: { sb: 5, bb: 10 } });
  if (game === "rummy") return createRummyGame({ players: seats });
  throw new Error(`No table setup for "${game}"`);
}

export function validateRoomMove(room: Room, move: RoomMove): MoveResult {
  if (!room.players.some((player) => player.id === move.playerId)) {
    return { ok: false, error: "Player is not seated in this room" };
  }
  if (move.action === "init") {
    if (room.state !== null && room.state !== undefined) return { ok: false, error: "Table is already initialised" };
    if (move.playerId !== room.hostId) return { ok: false, error: "Only the host can set up the table" };
    try {
      return { ok: true, state: createInitialState(room.game, room.players) };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Could not set up the table" };
    }
  }
  if (typeof move.action !== "string" || move.action.length > 40) {
    return { ok: false, error: "Invalid action" };
  }
  try {
    return { ok: true, state: applyGameAction(room.game, room.state, move.playerId, move.action, move.payload ?? {}) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Illegal move" };
  }
}
