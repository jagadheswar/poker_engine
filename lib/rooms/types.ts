/** Shared shapes for multiplayer rooms. Framework-agnostic, safe on client and server. */

export type GameSlug = "blackjack" | "poker" | "rummy" | "gin" | "teenpatti";
export type PlayMode = "computer" | "friends";
export type RoomStatus = "waiting" | "playing" | "finished";

/** Allowed values, kept alongside the types so API routes can validate input. */
export const GAME_SLUGS = ["blackjack", "poker", "rummy", "gin", "teenpatti"] as const satisfies readonly GameSlug[];
export const PLAY_MODES = ["computer", "friends"] as const satisfies readonly PlayMode[];

export interface RoomPlayer {
  id: string;
  name: string;
  isBot: boolean;
  seat: number;
  ready: boolean;
}

export interface Room {
  code: string;
  game: GameSlug;
  mode: PlayMode;
  hostId: string;
  status: RoomStatus;
  players: RoomPlayer[];
  /** Game-specific engine state; intentionally opaque to the room layer. */
  state: unknown;
  /** Server-authoritative revision, incremented on every save. */
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface RoomMove {
  playerId: string;
  action: string;
  payload?: Record<string, unknown>;
}

export interface MoveResult {
  ok: boolean;
  error?: string;
  state?: unknown;
  version?: number;
}

/** Narrow JSON-parsed values without resorting to `any`. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
