import { describe, it, expect } from "vitest";
import {
  Rank,
  RANK_VALUE,
  SUITS,
  RANKS,
  SUIT_SYMBOL,
  SUIT_NAME,
  Suit,
  cardFromString,
  cardKey,
  isJoker,
  isRed,
  makeCard,
} from "./types";

describe("card types", () => {
  it("exposes a standard 52-card set", () => {
    expect(SUITS).toEqual([Suit.Spades, Suit.Hearts, Suit.Diamonds, Suit.Clubs]);
    expect(RANKS).toHaveLength(13);
    expect(RANKS[0]).toBe(Rank.TWO);
    expect(RANKS[12]).toBe(Rank.ACE);
  });

  it("makeCard fills in value and label", () => {
    const ace = makeCard(Suit.Spades, Rank.ACE);
    expect(ace.suit).toBe(Suit.Spades);
    expect(ace.rank).toBe(Rank.ACE);
    expect(ace.value).toBe(14);
    expect(ace.label).toBe("A♠");

    const ten = makeCard(Suit.Hearts, Rank.TEN);
    expect(ten.value).toBe(10);
    expect(ten.label).toBe("10♥");

    const jack = makeCard(Suit.Diamonds, Rank.JACK);
    expect(jack.value).toBe(11);
    expect(jack.label).toBe("J♦");
  });

  it("makeCard handles jokers specially", () => {
    const joker = makeCard(Suit.Joker, Rank.JOKER);
    expect(joker.value).toBe(0);
    expect(joker.label).toBe("JOKER🃏");
    expect(isJoker(joker)).toBe(true);
  });

  it("maps every suit to a symbol and name", () => {
    expect(SUIT_SYMBOL[Suit.Spades]).toBe("♠");
    expect(SUIT_SYMBOL[Suit.Hearts]).toBe("♥");
    expect(SUIT_SYMBOL[Suit.Diamonds]).toBe("♦");
    expect(SUIT_SYMBOL[Suit.Clubs]).toBe("♣");
    expect(SUIT_SYMBOL[Suit.Joker]).toBe("🃏");
    expect(SUIT_NAME[Suit.Clubs]).toBe("Clubs");
    expect(RANK_VALUE[Rank.QUEEN]).toBe(12);
    expect(RANK_VALUE[Rank.JOKER]).toBe(0);
  });

  it("parses compact and unicode card notation", () => {
    expect(cardFromString("AS")).toEqual(makeCard(Suit.Spades, Rank.ACE));
    expect(cardFromString("10h")).toEqual(makeCard(Suit.Hearts, Rank.TEN));
    expect(cardFromString("Q♠")).toEqual(makeCard(Suit.Spades, Rank.QUEEN));
    expect(cardFromString("JOKER")).toEqual(makeCard(Suit.Joker, Rank.JOKER));
    expect(cardFromString(" joker ")).toEqual(makeCard(Suit.Joker, Rank.JOKER));
    expect(cardFromString("Kd")).toEqual(makeCard(Suit.Diamonds, Rank.KING));
    expect(cardFromString("2C")).toEqual(makeCard(Suit.Clubs, Rank.TWO));
  });

  it("rejects invalid notation", () => {
    expect(() => cardFromString("XX")).toThrow(/Invalid card notation/);
    expect(() => cardFromString("A")).toThrow(/Invalid card notation/);
    expect(() => cardFromString("")).toThrow(/Invalid card notation/);
    expect(() => cardFromString("15S")).toThrow(/Invalid card notation/);
  });

  it("classifies colors and builds stable keys", () => {
    expect(isRed(makeCard(Suit.Hearts, Rank.ACE))).toBe(true);
    expect(isRed(makeCard(Suit.Diamonds, Rank.ACE))).toBe(true);
    expect(isRed(makeCard(Suit.Spades, Rank.ACE))).toBe(false);
    expect(isRed(makeCard(Suit.Joker, Rank.JOKER))).toBe(true);
    expect(cardKey(makeCard(Suit.Spades, Rank.ACE))).toBe("A-S");
    expect(cardKey(cardFromString("AS"))).toBe(cardKey(makeCard(Suit.Spades, Rank.ACE)));
  });
});
