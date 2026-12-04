import { describe, it, expect } from "vitest";
import { Deck, Shoe, shuffleArray } from "./deck";
import { cardFromString, makeCard, Rank, Suit, type Card } from "./types";

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("Deck", () => {
  it("starts with 52 ordered cards", () => {
    const deck = new Deck();
    expect(deck.size).toBe(52);
    expect(deck.remaining()).toBe(52);
    expect(deck.isEmpty()).toBe(false);
    expect(deck.getCards()[0]).toEqual(makeCard(Suit.Spades, Rank.TWO));
    // Cards are appended suit-by-suit, so the top card is the last suit's ace.
    expect(deck.peek()).toEqual(makeCard(Suit.Clubs, Rank.ACE));
  });

  it("optionally adds two jokers", () => {
    const deck = new Deck({ jokers: true });
    expect(deck.size).toBe(54);
    expect(deck.getCards().filter((c) => c.rank === Rank.JOKER)).toHaveLength(2);
  });

  it("shuffles deterministically with a seeded rng", () => {
    const a = new Deck({ rng: seeded(42) }).shuffle();
    const b = new Deck({ rng: seeded(42) }).shuffle();
    const c = new Deck({ rng: seeded(7) }).shuffle();
    expect(a.getCards().map((card) => card.label)).toEqual(b.getCards().map((card) => card.label));
    expect(a.getCards().map((card) => card.label)).not.toEqual(c.getCards().map((card) => card.label));
  });

  it("shuffleArray does not mutate its input", () => {
    const input = [1, 2, 3, 4, 5];
    const shuffled = shuffleArray(input, seeded(1));
    expect(input).toEqual([1, 2, 3, 4, 5]);
    expect([...shuffled].sort()).toEqual(input);
  });

  it("deals n cards from the top", () => {
    const deck = new Deck({ rng: seeded(3) }).shuffle();
    const top = deck.peek();
    const dealt = deck.deal(5);
    expect(dealt).toHaveLength(5);
    expect(deck.size).toBe(47);
    expect(dealt[0]).toEqual(top);
    expect(deck.deal(0)).toEqual([]);
    expect(deck.deal(-2)).toEqual([]);
  });

  it("draws until empty and stops returning cards", () => {
    const deck = new Deck({ jokers: true });
    const drawn: Card[] = [];
    for (let i = 0; i < 54; i++) {
      const card = deck.draw();
      if (card) drawn.push(card);
    }
    expect(drawn).toHaveLength(54);
    // Both jokers share a key, so 52 distinct real cards + 2 jokers = 53 keys.
    expect(drawn.filter((card) => card.rank === Rank.JOKER)).toHaveLength(2);
    expect(new Set(drawn.map((c) => `${c.rank}-${c.suit}`)).size).toBe(53);
    expect(deck.isEmpty()).toBe(true);
    expect(deck.draw()).toBeUndefined();
    expect(deck.peek()).toBeUndefined();
    expect(deck.deal(3)).toEqual([]);
  });

  it("tracks discards and recycles them back into the draw pile", () => {
    const deck = new Deck({ rng: seeded(9) });
    const cards = deck.deal(3);
    deck.discard(...cards);
    expect(deck.getDiscardPile()).toEqual(cards);
    expect(deck.size).toBe(49);
    deck.recycleDiscards();
    expect(deck.size).toBe(52);
    expect(deck.getDiscardPile()).toEqual([]);
    for (const card of cards) expect(deck.getCards()).toContainEqual(card);
  });

  it("accepts returned cards", () => {
    const deck = new Deck();
    const card = cardFromString("AS");
    deck.returnCard(card);
    expect(deck.size).toBe(53);
    expect(deck.peek()).toEqual(card);
  });

  it("reset rebuilds a fresh deck and clears discards", () => {
    const deck = new Deck({ rng: seeded(5) });
    deck.deal(10);
    deck.discard(cardFromString("AS"));
    expect(deck.reset()).toBe(deck);
    expect(deck.size).toBe(52);
    expect(deck.getDiscardPile()).toEqual([]);
    expect(deck.peek()).toEqual(makeCard(Suit.Clubs, Rank.ACE));
  });
});

describe("Shoe", () => {
  it("holds six 52-card decks and can burn a card", () => {
    const shoe = new Shoe(6, { rng: seeded(11) });
    expect(shoe.size).toBe(312);
    const burned = shoe.burn();
    expect(burned).toBeDefined();
    expect(shoe.size).toBe(311);
    expect(shoe.needsReshuffle()).toBe(false);
  });

  it("flags reshuffling below a quarter of a shoe", () => {
    const shoe = new Shoe(6, { rng: seeded(12) });
    shoe.deal(312 - 77);
    expect(shoe.remaining()).toBe(77);
    expect(shoe.needsReshuffle()).toBe(true);
    expect(shoe.needsReshuffle(50)).toBe(false);
  });
});
