import { describe, it, expect } from "vitest";
import {
  PokerHandRank,
  ThreeCardRank,
  comparePokerHands,
  compareThreeCard,
  evaluateFive,
  evaluateHand,
  evaluateThreeCard,
  evaluationKey,
  straightHigh,
} from "./poker";
import { cardFromString } from "./types";

const c = cardFromString;

describe("evaluateFive - poker categories", () => {
  it("detects high card", () => {
    const e = evaluateFive([c("AS"), c("KD"), c("9C"), c("7H"), c("4S")]);
    expect(e.rank).toBe(PokerHandRank.HIGH_CARD);
    expect(e.label).toBe("High Card");
    expect(e.tiebreak).toEqual([14, 13, 9, 7, 4]);
    expect(e.best).toHaveLength(5);
  });

  it("detects one pair", () => {
    const e = evaluateFive([c("AH"), c("AD"), c("KS"), c("QC"), c("7H")]);
    expect(e.rank).toBe(PokerHandRank.ONE_PAIR);
    expect(e.tiebreak).toEqual([14, 13, 12, 7]);
  });

  it("detects two pair", () => {
    const e = evaluateFive([c("AH"), c("AD"), c("KS"), c("KC"), c("7H")]);
    expect(e.rank).toBe(PokerHandRank.TWO_PAIR);
    expect(e.tiebreak).toEqual([14, 13, 7]);
  });

  it("detects three of a kind", () => {
    const e = evaluateFive([c("AH"), c("AD"), c("AS"), c("KS"), c("QC")]);
    expect(e.rank).toBe(PokerHandRank.THREE_OF_A_KIND);
    expect(e.tiebreak).toEqual([14, 13, 12]);
  });

  it("detects a straight and the wheel", () => {
    expect(evaluateFive([c("9S"), c("8H"), c("7D"), c("6C"), c("5S")]).rank).toBe(
      PokerHandRank.STRAIGHT,
    );
    expect(straightHigh([14, 13, 12, 11, 10])).toBe(14);
    expect(straightHigh([14, 5, 4, 3, 2])).toBe(5);
    expect(straightHigh([14, 13, 7, 5, 2])).toBe(0);

    const wheel = evaluateFive([c("AS"), c("2H"), c("3D"), c("4C"), c("5S")]);
    expect(wheel.rank).toBe(PokerHandRank.STRAIGHT);
    expect(wheel.tiebreak).toEqual([5]);
    expect(wheel.best.map((card) => card.label)).toEqual(["A♠", "5♠", "4♣", "3♦", "2♥"]);
  });

  it("detects a flush", () => {
    const e = evaluateFive([c("AS"), c("9S"), c("7S"), c("5S"), c("3S")]);
    expect(e.rank).toBe(PokerHandRank.FLUSH);
    expect(e.tiebreak).toEqual([14, 9, 7, 5, 3]);
  });

  it("detects a full house", () => {
    const e = evaluateFive([c("AH"), c("AD"), c("AS"), c("KS"), c("KC")]);
    expect(e.rank).toBe(PokerHandRank.FULL_HOUSE);
    expect(e.tiebreak).toEqual([14, 13]);
  });

  it("detects four of a kind", () => {
    const e = evaluateFive([c("AH"), c("AD"), c("AS"), c("AC"), c("KS")]);
    expect(e.rank).toBe(PokerHandRank.FOUR_OF_A_KIND);
    expect(e.tiebreak).toEqual([14, 13]);
  });

  it("detects a straight flush (including the wheel)", () => {
    const e = evaluateFive([c("9S"), c("8S"), c("7S"), c("6S"), c("5S")]);
    expect(e.rank).toBe(PokerHandRank.STRAIGHT_FLUSH);
    expect(e.tiebreak).toEqual([9]);

    const wheel = evaluateFive([c("AS"), c("2S"), c("3S"), c("4S"), c("5S")]);
    expect(wheel.rank).toBe(PokerHandRank.STRAIGHT_FLUSH);
    expect(wheel.tiebreak).toEqual([5]);
  });

  it("detects a royal flush", () => {
    const e = evaluateFive([c("AS"), c("KS"), c("QS"), c("JS"), c("10S")]);
    expect(e.rank).toBe(PokerHandRank.ROYAL_FLUSH);
    expect(e.category).toBe("Royal Flush");
    expect(e.tiebreak).toEqual([14]);
  });

  it("rejects hands that are not exactly five cards", () => {
    expect(() => evaluateFive([c("AS"), c("KS")])).toThrow(/expects 5 cards/);
  });
});

describe("comparePokerHands", () => {
  it("compares categories first", () => {
    const twoPair = evaluateFive([c("AH"), c("AD"), c("KS"), c("KC"), c("7H")]);
    const onePair = evaluateFive([c("QH"), c("QD"), c("AS"), c("KC"), c("7H")]);
    expect(comparePokerHands(twoPair, onePair)).toBeGreaterThan(0);
    expect(comparePokerHands(onePair, twoPair)).toBeLessThan(0);
  });

  it("breaks pairs by pair value then kickers", () => {
    const aces = evaluateFive([c("AH"), c("AD"), c("KS"), c("QC"), c("7H")]);
    const queens = evaluateFive([c("QH"), c("QD"), c("AS"), c("KC"), c("7H")]);
    expect(comparePokerHands(aces, queens)).toBeGreaterThan(0);

    const betterKicker = evaluateFive([c("AH"), c("AD"), c("KS"), c("QC"), c("7H")]);
    const worseKicker = evaluateFive([c("AH"), c("AD"), c("JS"), c("QC"), c("9H")]);
    expect(comparePokerHands(betterKicker, worseKicker)).toBeGreaterThan(0);
  });

  it("breaks full houses by trips first, then the pair", () => {
    const acesFull = evaluateFive([c("AH"), c("AD"), c("AS"), c("KS"), c("KC")]);
    const kingsFull = evaluateFive([c("KH"), c("KD"), c("KS"), c("AS"), c("AC")]);
    expect(comparePokerHands(acesFull, kingsFull)).toBeGreaterThan(0);

    const acesFullNines = evaluateFive([c("AH"), c("AD"), c("AS"), c("9S"), c("9C")]);
    expect(comparePokerHands(acesFull, acesFullNines)).toBeGreaterThan(0);
  });

  it("returns zero for equal evaluations", () => {
    const a = evaluateFive([c("AS"), c("KD"), c("9C"), c("7H"), c("4S")]);
    const b = evaluateFive([c("AH"), c("KS"), c("9D"), c("7C"), c("4H")]);
    expect(comparePokerHands(a, b)).toBe(0);
    // Keys include the concrete best cards, so card order must not matter.
    expect(evaluationKey(a)).toBe(evaluationKey(evaluateFive([...a.best].reverse())));
  });
});

describe("evaluateHand - best five of seven", () => {
  it("chooses four of a kind over a full house", () => {
    const e = evaluateHand([
      c("AH"), c("AD"), c("AS"), c("AC"), c("KS"), c("QC"), c("2H"),
    ]);
    expect(e.rank).toBe(PokerHandRank.FOUR_OF_A_KIND);
    expect(e.tiebreak).toEqual([14, 13]);
    expect(e.best).toHaveLength(5);
  });

  it("chooses the straight over a pair", () => {
    const e = evaluateHand([
      c("9S"), c("8H"), c("7D"), c("6C"), c("5S"), c("AH"), c("AD"),
    ]);
    expect(e.rank).toBe(PokerHandRank.STRAIGHT);
    expect(e.tiebreak).toEqual([9]);
  });

  it("passes through exactly five cards", () => {
    const cards = [c("AS"), c("KS"), c("QS"), c("JS"), c("10S")];
    expect(evaluateHand(cards).rank).toBe(PokerHandRank.ROYAL_FLUSH);
  });

  it("requires at least five cards", () => {
    expect(() => evaluateHand([c("AS"), c("KS")])).toThrow(/at least 5 cards/);
  });
});

describe("evaluateThreeCard - Teen Patti", () => {
  it("detects a trail", () => {
    const e = evaluateThreeCard([c("AH"), c("AD"), c("AS")]);
    expect(e.rank).toBe(ThreeCardRank.TRAIL);
    expect(e.tiebreak).toEqual([14]);
  });

  it("detects a pure sequence including A-2-3", () => {
    expect(evaluateThreeCard([c("6S"), c("7S"), c("8S")]).rank).toBe(
      ThreeCardRank.PURE_SEQUENCE,
    );
    const a23 = evaluateThreeCard([c("AS"), c("2S"), c("3S")]);
    expect(a23.rank).toBe(ThreeCardRank.PURE_SEQUENCE);
    expect(a23.tiebreak).toEqual([3]);
  });

  it("detects a sequence (mixed suits)", () => {
    const e = evaluateThreeCard([c("AH"), c("2D"), c("3C")]);
    expect(e.rank).toBe(ThreeCardRank.SEQUENCE);
    expect(e.tiebreak).toEqual([3]);
  });

  it("detects color", () => {
    const e = evaluateThreeCard([c("AS"), c("9S"), c("5S")]);
    expect(e.rank).toBe(ThreeCardRank.COLOR);
    expect(e.tiebreak).toEqual([14, 9, 5]);
  });

  it("detects a pair with kicker", () => {
    const e = evaluateThreeCard([c("AH"), c("AD"), c("KS")]);
    expect(e.rank).toBe(ThreeCardRank.PAIR);
    expect(e.tiebreak).toEqual([14, 13]);
  });

  it("detects high card", () => {
    const e = evaluateThreeCard([c("AH"), c("KD"), c("9C")]);
    expect(e.rank).toBe(ThreeCardRank.HIGH_CARD);
    expect(e.tiebreak).toEqual([14, 13, 9]);
  });

  it("compares ranks and tie-breakers", () => {
    const trail = evaluateThreeCard([c("2H"), c("2D"), c("2S")]);
    const pure = evaluateThreeCard([c("AS"), c("2S"), c("3S")]);
    expect(compareThreeCard(trail, pure)).toBeGreaterThan(0);

    const highPair = evaluateThreeCard([c("KH"), c("KD"), c("2S")]);
    const lowPair = evaluateThreeCard([c("JH"), c("JD"), c("AS")]);
    expect(compareThreeCard(highPair, lowPair)).toBeGreaterThan(0);

    const a = evaluateThreeCard([c("AH"), c("KD"), c("9C")]);
    const b = evaluateThreeCard([c("AD"), c("KS"), c("9H")]);
    expect(compareThreeCard(a, b)).toBe(0);
  });

  it("rejects hands that are not exactly three cards", () => {
    expect(() => evaluateThreeCard([c("AS"), c("KS")])).toThrow(/exactly 3 cards/);
  });
});
