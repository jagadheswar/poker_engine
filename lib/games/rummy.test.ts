import { describe, expect, it } from "vitest";
import {
  Rank,
  RANKS,
  SUITS,
  cardFromString,
  cardKey,
  makeCard,
  validateMeld,
} from "@/lib/engine";
import {
  addRummyMeld,
  createRummyGame,
  declareRummy,
  discardRummyCard,
  drawFromDeck,
  drawFromDiscard,
  rummyLegalActions,
  startRummyGame,
  RummyState,
} from "./rummy";

const players = [
  { id: "p1", name: "Alice" },
  { id: "p2", name: "Bob", isBot: true },
];
const rng = () => 0.37;

function dealt(): RummyState {
  return startRummyGame(createRummyGame({ players, rng }));
}

/** Put a player in the discard phase with an exactly controlled hand. */
function atDiscard(cards: string[], wild = "KS"): RummyState {
  const base = dealt();
  return {
    ...base,
    wildCard: cardFromString(wild),
    phase: "discard",
    players: base.players.map((player, index) =>
      index === 0
        ? {
            ...player,
            cards: cards.map(cardFromString),
            drawnCard: cardFromString(cards[cards.length - 1]),
            melds: [],
          }
        : player,
    ),
  };
}

const GROUPING = [
  "2S", "3S", "4S", "5S", // pure sequence of four
  "7H", "8H", "9H", // pure sequence
  "5C", "5H", "5D", // set of 5s
  "JC", "JD", "JS", // set of Jacks
];

const allDealtCards = (state: RummyState) => [
  state.wildCard,
  ...state.deck,
  ...state.discardPile,
  ...state.players.flatMap((p) => [...p.cards, ...p.melds.flat()]),
];

describe("createRummyGame", () => {
  it("builds a 52-card deck and removes the top card as the wild joker", () => {
    const state = createRummyGame({ players, rng });
    expect(state.game).toBe("rummy");
    expect(state.phase).toBe("draw");
    expect(state.round).toBe(0);
    expect(state.deck).toHaveLength(51);
    expect(state.deck.every((card) => card.rank !== Rank.JOKER)).toBe(true);
    expect(state.deck.some((c) => cardKey(c) === cardKey(state.wildCard))).toBe(false);
    expect(allDealtCards(state)).toHaveLength(52);
    expect(new Set(allDealtCards(state).map(cardKey)).size).toBe(52);
    expect(state.discardPile).toEqual([]);
    expect(state.currentPlayerIndex).toBe(0);
    expect(state.winnerId).toBeUndefined();
  });

  it("creates plain, JSON-serialisable player records", () => {
    const state = createRummyGame({ players, rng });
    expect(state.players).toHaveLength(2);
    expect(state.players[0].name).toBe("Alice");
    expect(state.players[0].isBot).toBe(false);
    expect(state.players[1].isBot).toBe(true);
    for (const player of state.players) {
      expect(player.cards).toEqual([]);
      expect(player.melds).toEqual([]);
      expect(player.drawnCard).toBeUndefined();
      expect(player.declared).toBe(false);
      expect(player.dropped).toBe(false);
    }
    expect(JSON.parse(JSON.stringify(state)).game).toBe("rummy");
  });

  it("honours an explicit wild card and removes it from the deck", () => {
    const wild = cardFromString("7H");
    const state = createRummyGame({ players, rng, wildCard: wild });
    expect(cardKey(state.wildCard)).toBe(cardKey(wild));
    expect(state.deck).toHaveLength(51);
    expect(state.deck.some((c) => cardKey(c) === cardKey(wild))).toBe(false);
    expect(state.deck.filter((c) => c.rank === wild.rank)).toHaveLength(3);
  });

  it("rejects invalid player lists", () => {
    expect(() => createRummyGame({ players: [], rng })).toThrow(/at least one player/i);
    expect(() =>
      createRummyGame({ players: [{ id: "p1", name: "A" }, { id: "p1", name: "B" }], rng }),
    ).toThrow(/duplicate/i);
    expect(() => createRummyGame({ players: [{ id: "", name: "A" }], rng })).toThrow(/id and a name/i);
  });
});

describe("startRummyGame", () => {
  it("deals 13 cards each and starts the discard pile", () => {
    const created = createRummyGame({ players, rng });
    const state = startRummyGame(created);
    expect(state.players[0].cards).toHaveLength(13);
    expect(state.players[1].cards).toHaveLength(13);
    expect(state.deck).toHaveLength(51 - 26 - 1);
    expect(state.discardPile).toHaveLength(1);
    expect(state.phase).toBe("draw");
    expect(state.currentPlayerIndex).toBe(0);
    expect(new Set(allDealtCards(state).map(cardKey)).size).toBe(52);
    expect(allDealtCards(state)).toHaveLength(52);
    expect(state.message).toMatch(/dealt/i);
  });

  it("does not mutate the input state", () => {
    const created = createRummyGame({ players, rng });
    const before = JSON.stringify(created);
    const state = startRummyGame(created);
    expect(JSON.stringify(created)).toBe(before);
    expect(state).not.toBe(created);
  });

  it("guards re-dealing and insufficient cards", () => {
    const created = createRummyGame({ players, rng });
    const dealtState = startRummyGame(created);
    expect(() => startRummyGame(dealtState)).toThrow(/already been dealt/i);
    expect(() => startRummyGame({ ...created, deck: [] })).toThrow(/Not enough cards/i);
  });
});

describe("draw and discard turn flow", () => {
  it("draws from the end of the deck and enters the discard phase", () => {
    const state = dealt();
    const before = JSON.stringify(state);
    const top = state.deck[state.deck.length - 1];
    const next = drawFromDeck(state, "p1");
    expect(JSON.stringify(state)).toBe(before);
    expect(next).not.toBe(state);
    expect(next.phase).toBe("discard");
    expect(next.players[0].cards).toHaveLength(14);
    expect(cardKey(next.players[0].drawnCard!)).toBe(cardKey(top));
    expect(next.deck).toHaveLength(23);
    expect(next.deck.some((c) => cardKey(c) === cardKey(top))).toBe(false);
    expect(next.lastAction).toBe("draw-deck");
  });

  it("discards from hand, clears the drawn card and advances the turn", () => {
    const drawn = drawFromDeck(dealt(), "p1");
    const card = drawn.players[0].cards[2];
    const next = discardRummyCard(drawn, "p1", card);
    expect(next.phase).toBe("draw");
    expect(next.currentPlayerIndex).toBe(1);
    expect(next.players[0].cards).toHaveLength(13);
    expect(next.players[0].drawnCard).toBeUndefined();
    expect(next.players[0].cards.some((c) => cardKey(c) === cardKey(card))).toBe(false);
    expect(next.discardPile).toHaveLength(2);
    expect(cardKey(next.discardPile[next.discardPile.length - 1])).toBe(cardKey(card));
    expect(next.lastAction).toBe("discard");
    expect(rummyLegalActions(next, "p2")).toEqual(["draw-deck", "draw-discard"]);
  });

  it("draws the top discard and returns the turn to the first player", () => {
    const firstDraw = drawFromDeck(dealt(), "p1");
    const afterFirst = discardRummyCard(firstDraw, "p1", firstDraw.players[0].cards[0]);
    const top = afterFirst.discardPile[afterFirst.discardPile.length - 1];
    const next = drawFromDiscard(afterFirst, "p2");
    expect(cardKey(next.players[1].drawnCard!)).toBe(cardKey(top));
    expect(next.discardPile).toHaveLength(afterFirst.discardPile.length - 1);
    expect(next.discardPile.some((c) => cardKey(c) === cardKey(top))).toBe(false);
    expect(next.players[1].cards).toHaveLength(14);
    expect(next.lastAction).toBe("draw-discard");
    const back = discardRummyCard(next, "p2", next.players[1].cards[0]);
    expect(back.currentPlayerIndex).toBe(0);
    expect(back.phase).toBe("draw");
  });

  it("rejects draws in the wrong phase, wrong turn or with empty piles", () => {
    const state = dealt();
    const drawn = drawFromDeck(state, "p1");
    expect(() => drawFromDeck(drawn, "p1")).toThrow(/phase/i);
    expect(() => drawFromDeck(state, "p2")).toThrow(/not p2's turn/i);
    expect(() => drawFromDeck({ ...state, deck: [] }, "p1")).toThrow(/empty/i);
    expect(() => drawFromDiscard({ ...state, discardPile: [] }, "p1")).toThrow(/empty/i);
    expect(() => drawFromDiscard(drawn, "p1")).toThrow(/phase/i);
    expect(() => drawFromDeck(state, "ghost")).toThrow(/not part of/i);
  });

  it("rejects discards in the wrong phase, wrong turn or from outside the hand", () => {
    const state = dealt();
    const drawn = drawFromDeck(state, "p1");
    expect(() => discardRummyCard(state, "p1", state.players[0].cards[0])).toThrow(/phase/i);
    expect(() => discardRummyCard(drawn, "p2", drawn.players[1].cards[0])).toThrow(/turn/i);
    const absent = RANKS.flatMap((rank) =>
      SUITS.map((suit) => makeCard(suit, rank)),
    ).find((card) => !drawn.players[0].cards.some((held) => cardKey(held) === cardKey(card)))!;
    expect(() => discardRummyCard(drawn, "p1", absent)).toThrow(/not in .* hand/i);
    expect(() => discardRummyCard(drawn, "p1", drawn.players[1].cards[0])).toThrow(/not in .* hand/i);
  });
});

describe("meld validation", () => {
  it("accepts a pure sequence and removes it from hand without ending the turn", () => {
    const state = atDiscard(["5S", "6S", "7S", "2H", "4D"]);
    const before = JSON.stringify(state);
    const cards = state.players[0].cards.slice(0, 3);
    const next = addRummyMeld(state, "p1", cards);
    expect(JSON.stringify(state)).toBe(before);
    expect(next.players[0].melds).toHaveLength(1);
    expect(next.players[0].melds[0].map(cardKey)).toEqual(["5-S", "6-S", "7-S"]);
    expect(next.players[0].cards).toHaveLength(2);
    expect(next.phase).toBe("discard");
    expect(next.currentPlayerIndex).toBe(0);
    expect(cardKey(next.players[0].drawnCard!)).toBe("4-D");
    expect(next.lastAction).toBe("meld");
  });

  it("accepts a set of equal ranks in different suits", () => {
    const cards = [cardFromString("9S"), cardFromString("9H"), cardFromString("9D")];
    expect(validateMeld(cards).type).toBe("set");
    const state = atDiscard(["9S", "9H", "9D", "3C"]);
    expect(addRummyMeld(state, "p1", cards).players[0].melds[0]).toHaveLength(3);
  });

  it("uses the wild rank as joker for impure sequences", () => {
    const state = atDiscard(["8S", "9H", "10H", "2C"], "8S");
    const cards = [cardFromString("8S"), cardFromString("9H"), cardFromString("10H")];
    expect(validateMeld(cards).valid).toBe(false);
    expect(validateMeld(cards, SUITS.map((suit) => makeCard(suit, Rank.EIGHT))).valid).toBe(true);
    expect(addRummyMeld(state, "p1", cards).players[0].melds).toHaveLength(1);
    expect(() =>
      addRummyMeld(atDiscard(["8S", "9H", "10H", "2C"], "KS"), "p1", cards),
    ).toThrow(/Invalid meld/);
  });

  it("rejects invalid melds, missing cards and wrong phases", () => {
    const state = atDiscard(["5S", "6S", "7S", "2H", "4D"]);
    const bad = [cardFromString("5S"), cardFromString("7S"), cardFromString("4D")];
    expect(() => addRummyMeld(state, "p1", bad)).toThrow(/Invalid meld/);
    expect(() => addRummyMeld(state, "p1", bad.slice(0, 2))).toThrow(/at least 3/i);
    expect(() => addRummyMeld(state, "p1", [cardFromString("AS"), ...bad.slice(1)])).toThrow(
      /not in .* hand/i,
    );
    expect(() => addRummyMeld({ ...state, phase: "draw" }, "p1", bad)).toThrow(/phase/i);
    expect(() => addRummyMeld(state, "p2", bad)).toThrow(/turn/i);
  });
});

describe("declareRummy", () => {
  it("declares a complete 13-card grouping made of sequences and sets", () => {
    const state = atDiscard(GROUPING);
    const before = JSON.stringify(state);
    const won = declareRummy(state, "p1");
    expect(won.phase).toBe("finished");
    expect(won.winnerId).toBe("p1");
    expect(won.players[0].declared).toBe(true);
    expect(won.lastAction).toBe("declare");
    expect(JSON.stringify(state)).toBe(before);
    expect(rummyLegalActions(won, "p1")).toEqual([]);
  });

  it("declares when all 13 cards are already laid in melds", () => {
    const state = atDiscard(["JS"]);
    const melds = [
      ["2S", "3S", "4S", "5S"],
      ["7H", "8H", "9H"],
      ["5C", "5H", "5D"],
      ["JC", "JD", "JS"],
    ].map((meld) => meld.map(cardFromString));
    const withMelds: RummyState = {
      ...state,
      players: state.players.map((player, index) =>
        index === 0
          ? { ...player, cards: [], melds, drawnCard: cardFromString("JS") }
          : player,
      ),
    };
    expect(declareRummy(withMelds, "p1").winnerId).toBe("p1");
  });

  it("accepts a 14-card hand by dropping the drawn card at declaration", () => {
    const state = atDiscard([...GROUPING, "AS"]);
    expect(declareRummy(state, "p1").phase).toBe("finished");
  });

  it("finds a regrouping when partially laid melds do not cover the hand", () => {
    const state = atDiscard(GROUPING.slice(3));
    const withMeld: RummyState = {
      ...state,
      players: state.players.map((player, index) =>
        index === 0
          ? {
              ...player,
              melds: [[cardFromString("2S"), cardFromString("3S"), cardFromString("4S")]],
            }
          : player,
      ),
    };
    expect(declareRummy(withMeld, "p1").winnerId).toBe("p1");
  });

  it("rejects declarations in the wrong phase, wrong turn or with an invalid grouping", () => {
    const state = atDiscard(GROUPING);
    expect(() => declareRummy({ ...state, phase: "draw" }, "p1")).toThrow(/phase/i);
    expect(() => declareRummy(state, "p2")).toThrow(/turn/i);
    const bad = atDiscard([
      "2S", "4H", "6D", "8C", "JS", "KH", "3S", "5H", "7D", "9C", "QS", "KD", "2H",
    ]);
    expect(() => declareRummy(bad, "p1")).toThrow(/Cannot declare/i);
    expect(bad.phase).toBe("discard");
    expect(bad.winnerId).toBeUndefined();
  });
});

describe("rummyLegalActions", () => {
  it("reports actions for each phase", () => {
    const state = dealt();
    expect(rummyLegalActions(state, "p1")).toEqual(["draw-deck", "draw-discard"]);
    const drawn = drawFromDeck(state, "p1");
    expect(rummyLegalActions(drawn, "p1")).toEqual(["discard", "meld", "declare"]);
    const won = declareRummy(atDiscard(GROUPING), "p1");
    expect(rummyLegalActions(won, "p1")).toEqual([]);
    expect(rummyLegalActions({ ...state, phase: "declared" }, "p1")).toEqual([]);
    expect(() => rummyLegalActions(state, "ghost")).toThrow(/not part of/i);
  });
});
