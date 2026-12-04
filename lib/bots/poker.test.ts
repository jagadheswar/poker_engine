import { describe, it, expect } from "vitest";
import { Card, cardFromString } from "@/lib/engine";
import {
  HoldemState,
  createHoldemGame,
  holdemAction,
  legalPokerActions,
  nextHoldemActor,
  startHoldemHand,
} from "@/lib/games/poker";
import { choosePokerAction, handStrength } from "./poker";

const c = cardFromString;

function table(): HoldemState {
  return startHoldemHand(createHoldemGame({
    players: [
      { id: "p0", name: "Alice" },
      { id: "p1", name: "Bob", isBot: true },
      { id: "p2", name: "Carol", isBot: true },
    ],
  }));
}

function withHole(state: HoldemState, playerId: string, hole: Card[]): HoldemState {
  return {
    ...state,
    players: state.players.map((player) => player.id === playerId ? { ...player, hole } : player),
  };
}

function isLegal(state: HoldemState, playerId: string, action: { type: string; amount?: number }): boolean {
  const legal = legalPokerActions(state, playerId);
  const match = legal.find((option) => option.type === action.type);
  if (!match) return false;
  if (action.type === "raise") {
    const player = state.players.find((entry) => entry.id === playerId)!;
    const minimum = state.currentBet + state.minRaise;
    const maximum = player.bet + player.stack;
    return action.amount === undefined
      ? !!match.amount
      : action.amount > state.currentBet && action.amount <= maximum && (action.amount >= minimum || action.amount === maximum);
  }
  return true;
}

describe("choosePokerAction - pre-flop", () => {
  it("folds a weak hand facing the big blind", () => {
    const state = withHole(table(), "p0", [c("2C"), c("7D")]);
    const action = choosePokerAction(state, "p0");
    expect(action.type).toBe("fold");
    expect(isLegal(state, "p0", action)).toBe(true);
    expect(handStrength(state, "p0")).toBeLessThan(0.3);
  });

  it("raises premium cards with a legal 2.5-3x size", () => {
    const state = withHole(table(), "p0", [c("AS"), c("AH")]);
    const action = choosePokerAction(state, "p0");
    expect(action.type).toBe("raise");
    expect(action.amount).toBeGreaterThanOrEqual(state.currentBet + state.minRaise);
    expect(action.amount).toBeLessThanOrEqual(state.players[0].bet + state.players[0].stack);
    expect(action.amount).toBeGreaterThanOrEqual(25);
    expect(isLegal(state, "p0", action)).toBe(true);
  });

  it("calls a medium hand at acceptable pot odds", () => {
    const state = withHole(table(), "p0", [c("AS"), c("KD")]);
    const action = choosePokerAction(state, "p0");
    expect(action.type).toBe("call");
    expect(isLegal(state, "p0", action)).toBe(true);
  });

  it("folds a weak hand to a large bet regardless of pot odds", () => {
    const base = withHole(table(), "p0", [c("3C"), c("8D")]);
    const state: HoldemState = {
      ...base,
      pot: 50,
      currentBet: 200,
      minRaise: 50,
      players: base.players.map((player) => ({ ...player, bet: 0 })),
    };
    const action = choosePokerAction(state, "p0");
    expect(action.type).toBe("fold");
    expect(isLegal(state, "p0", action)).toBe(true);
  });

  it("checks the big blind option with a weak hand", () => {
    let state = table();
    state = holdemAction(state, { type: "call", playerId: "p0" });
    state = holdemAction(state, { type: "call", playerId: "p1" });
    state = withHole(state, "p2", [c("4C"), c("9D")]);
    expect(choosePokerAction(state, "p2").type).toBe("check");
  });
});

describe("choosePokerAction - post-flop and edge cases", () => {
  it("raises a made full house", () => {
    let state = table();
    state = holdemAction(state, { type: "call", playerId: "p0" });
    state = holdemAction(state, { type: "call", playerId: "p1" });
    state = holdemAction(state, { type: "check", playerId: "p2" });
    state = {
      ...state,
      phase: "river",
      actingIndex: 0,
      players: state.players.map((player, index) => index === 0 ? { ...player, hole: [c("AS"), c("AH")] } : player),
      community: [c("AD"), c("7C"), c("2H"), c("7D"), c("9C")],
    };
    expect(handStrength(state, "p0")).toBeGreaterThan(0.7);
    const action = choosePokerAction(state, "p0");
    expect(action.type).toBe("raise");
    expect(isLegal(state, "p0", action)).toBe(true);
  });

  it("sizes an all-in raise to the short stack", () => {
    const state = withHole(startHoldemHand(createHoldemGame({
      players: [
        { id: "p0", name: "A", stack: 15 },
        { id: "p1", name: "B" },
        { id: "p2", name: "C" },
      ],
    })), "p0", [c("AS"), c("AH")]);
    const action = choosePokerAction(state, "p0");
    expect(action.type).toBe("raise");
    expect(action.amount).toBe(15);
    expect(isLegal(state, "p0", action)).toBe(true);
  });

  it("is deterministic and does not mutate state", () => {
    const state = withHole(table(), "p0", [c("QS"), c("QH")]);
    const snapshot = JSON.stringify(state);
    expect(choosePokerAction(state, "p0")).toEqual(choosePokerAction(state, "p0"));
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it("only ever returns legal actions while playing a whole hand", () => {
    let state = table();
    let actions = 0;
    while (state.phase !== "finished" && actions < 30) {
      const actor = nextHoldemActor(state);
      expect(actor).toBeDefined();
      const action = choosePokerAction(state, actor!);
      expect(isLegal(state, actor!, action)).toBe(true);
      state = holdemAction(state, { ...action, playerId: actor! });
      actions++;
    }
    expect(state.phase).toBe("finished");
    expect(actions).toBeLessThan(30);
    expect(state.winners.length).toBeGreaterThan(0);
  });
});
