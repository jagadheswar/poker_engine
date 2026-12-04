import { describe, expect, it } from "vitest";
import { cardFromString, cardKey } from "@/lib/engine";
import {
  RummyState,
  createRummyGame,
  discardRummyCard,
  drawFromDeck,
  drawFromDiscard,
  declareRummy,
  rummyLegalActions,
  startRummyGame,
} from "@/lib/games/rummy";
import { chooseRummyAction } from "./rummy";

const players = [{ id: "p1", name: "Alice" }, { id: "p2", name: "Bob", isBot: true }];

function base(wild = "KS"): RummyState {
  const state = startRummyGame(createRummyGame({ players, rng: () => 0.2 }));
  return { ...state, wildCard: cardFromString(wild) };
}

function drawPhase(cards: string[], wild = "KS", pile: string[] = []): RummyState {
  const state = base(wild);
  return {
    ...state,
    phase: "draw",
    discardPile: pile.map(cardFromString),
    players: state.players.map((p, i) =>
      i === 0
        ? { ...p, cards: cards.map(cardFromString), drawnCard: undefined, melds: [] }
        : p,
    ),
  };
}

function discardPhase(cards: string[], wild = "KS"): RummyState {
  const state = base(wild);
  return {
    ...state,
    phase: "discard",
    players: state.players.map((p, i) =>
      i === 0
        ? {
            ...p,
            cards: cards.map(cardFromString),
            drawnCard: cardFromString(cards[cards.length - 1]),
            melds: [],
          }
        : p,
    ),
  };
}

const GROUPING = [
  "2S", "3S", "4S", "5S",
  "7H", "8H", "9H",
  "5C", "5H", "5D",
  "JC", "JD", "JS",
];

describe("chooseRummyAction — draw decisions", () => {
  it("takes the discard when it completes a sequence", () => {
    const state = drawPhase(["2S", "3S", "4S", "5H", "6H", "9D"], "KS", ["7H"]);
    const action = chooseRummyAction(state, "p1");
    expect(action.action).toBe("draw-discard");
    expect(rummyLegalActions(state, "p1")).toContain(action.action);
  });

  it("takes the discard when it completes a set", () => {
    const state = drawPhase(["8S", "8H", "2D", "4C"], "KS", ["8D"]);
    expect(chooseRummyAction(state, "p1").action).toBe("draw-discard");
  });

  it("draws from the deck when the discard is not useful", () => {
    const state = drawPhase(["2S", "4H", "6D", "9C"], "KS", ["JH"]);
    const action = chooseRummyAction(state, "p1");
    expect(action.action).toBe("draw-deck");
    expect(rummyLegalActions(state, "p1")).toContain(action.action);
  });

  it("takes the discard when the draw pile is exhausted", () => {
    const state = { ...drawPhase(["2S", "4H", "6D", "9C"], "KS", ["JH"]), deck: [] };
    expect(chooseRummyAction(state, "p1").action).toBe("draw-discard");
  });

  it("returns actions the game engine can actually apply", () => {
    const state = drawPhase(["2S", "3S", "4S", "5H", "6H", "9D"], "KS", ["7H"]);
    const draw = chooseRummyAction(state, "p1");
    const afterDraw = draw.action === "draw-discard"
      ? drawFromDiscard(state, "p1")
      : drawFromDeck(state, "p1");
    const discard = chooseRummyAction(afterDraw, "p1");
    expect(["discard", "meld", "declare"]).toContain(discard.action);
    expect(discard.card).toBeDefined();
    const afterDiscard = discardRummyCard(afterDraw, "p1", discard.card!);
    expect(afterDiscard.currentPlayerIndex).toBe(1);
    expect(afterDiscard.phase).toBe("draw");
  });
});

describe("chooseRummyAction — discard decisions", () => {
  it("declares a complete 13-card grouping", () => {
    const state = discardPhase(GROUPING);
    const action = chooseRummyAction(state, "p1");
    expect(action.action).toBe("declare");
    expect(rummyLegalActions(state, "p1")).toContain("declare");
    expect(declareRummy(state, "p1").winnerId).toBe("p1");
  });

  it("declares a 13-card grouping when holding the extra drawn card", () => {
    const state = discardPhase([...GROUPING, "AS"]);
    expect(chooseRummyAction(state, "p1").action).toBe("declare");
  });

  it("discards the highest isolated card instead of breaking a sequence or pair", () => {
    const state = discardPhase(["2S", "3S", "4S", "8H", "8D", "KS"], "AH");
    const action = chooseRummyAction(state, "p1");
    expect(action.action).toBe("discard");
    expect(cardKey(action.card!)).toBe("K-S");
    expect(["2-S", "3-S", "4-S", "8-H", "8-D"]).not.toContain(cardKey(action.card!));
  });

  it("keeps wild cards out of the discard", () => {
    const state = discardPhase(["9S", "2H", "4D", "KC"], "9S");
    const action = chooseRummyAction(state, "p1");
    expect(action.action).toBe("discard");
    expect(cardKey(action.card!)).not.toBe("9-S");
  });

  it("never returns an action outside rummyLegalActions", () => {
    const draw = drawPhase(["2S", "4H", "6D", "9C"], "KS", ["JH"]);
    expect(rummyLegalActions(draw, "p1")).toContain(chooseRummyAction(draw, "p1").action);
    const discard = discardPhase(["2S", "3S", "4S", "8H", "8D", "KS"]);
    expect(rummyLegalActions(discard, "p1")).toContain(chooseRummyAction(discard, "p1").action);
  });

  it("is pure and guards invalid inputs", () => {
    const state = discardPhase(["2S", "3S", "4S", "8H", "8D", "KS"]);
    const before = JSON.stringify(state);
    chooseRummyAction(state, "p1");
    expect(JSON.stringify(state)).toBe(before);
    expect(() => chooseRummyAction(state, "ghost")).toThrow(/not part of/i);
    expect(() => chooseRummyAction({ ...state, phase: "finished" }, "p1")).toThrow(
      /No legal rummy actions/i,
    );
  });
});
