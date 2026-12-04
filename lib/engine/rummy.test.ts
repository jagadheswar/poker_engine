import { describe, it, expect } from "vitest";
import {
  canDeclare,
  findDeclaration,
  isPureSequence,
  isWild,
  validateMeld,
} from "./rummy";
import { cardFromString, makeCard, Rank, Suit } from "./types";

const c = cardFromString;

describe("validateMeld", () => {
  it("accepts a pure sequence", () => {
    const result = validateMeld([c("5S"), c("6S"), c("7S")]);
    expect(result.valid).toBe(true);
    expect(result.type).toBe("pure-sequence");
  });

  it("accepts a 3-card A-2-3 low-ace sequence", () => {
    const result = validateMeld([c("AS"), c("2S"), c("3S")]);
    expect(result.valid).toBe(true);
    expect(result.type).toBe("pure-sequence");
  });

  it("accepts an impure sequence using a joker", () => {
    const result = validateMeld([c("5S"), c("JOKER"), c("7S")]);
    expect(result.valid).toBe(true);
    expect(result.type).toBe("impure-sequence");
  });

  it("accepts a set, including one with a joker", () => {
    const set = validateMeld([c("AH"), c("AD"), c("AC")]);
    expect(set.valid).toBe(true);
    expect(set.type).toBe("set");

    const withJoker = validateMeld([c("AH"), c("AD"), c("JOKER")]);
    expect(withJoker.valid).toBe(true);
    expect(withJoker.type).toBe("set");
  });

  it("rejects invalid groups", () => {
    expect(validateMeld([c("5S"), c("6H")]).valid).toBe(false);
    expect(validateMeld([c("5S"), c("6H"), c("7S")]).reason).toMatch(/one suit/);
    expect(validateMeld([c("5S"), c("5S"), c("6S")]).reason).toMatch(/Duplicate rank/);
    expect(validateMeld([c("JOKER"), c("JOKER"), c("JOKER")]).reason).toMatch(/real card/);
    expect(validateMeld([c("5S"), c("9S"), c("KS")]).valid).toBe(false);
  });

  it("recognizes custom wild cards", () => {
    const wild = makeCard(Suit.Diamonds, Rank.THREE);
    expect(isWild(wild, [wild])).toBe(true);
    expect(validateMeld([c("5S"), wild, c("7S")], [wild]).type).toBe("impure-sequence");
  });

  it("reports purity correctly", () => {
    expect(isPureSequence([c("5S"), c("6S"), c("7S")])).toBe(true);
    expect(isPureSequence([c("AS"), c("2S"), c("3S")])).toBe(true);
    expect(isPureSequence([c("5S"), c("JOKER"), c("7S")])).toBe(false);
    expect(isPureSequence([c("5S"), c("6H"), c("7S")])).toBe(false);
  });
});

describe("canDeclare", () => {
  it("accepts 13 cards covered by two sequences (one pure) and two sets", () => {
    const hand = [
      c("AS"), c("2S"), c("3S"), c("4S"),
      c("6H"), c("JOKER"), c("8H"),
      c("5D"), c("5C"), c("5H"),
      c("KD"), c("KC"), c("KH"),
    ];
    const result = canDeclare(hand, [
      [c("AS"), c("2S"), c("3S"), c("4S")],
      [c("6H"), c("JOKER"), c("8H")],
      [c("5D"), c("5C"), c("5H")],
      [c("KD"), c("KC"), c("KH")],
    ]);
    expect(result.valid).toBe(true);
    expect(result.reason).toBeUndefined();
    expect(result.melds.map((m) => m.type)).toEqual([
      "pure-sequence", "impure-sequence", "set", "set",
    ]);
  });

  it("rejects a declaration with no pure sequence", () => {
    const hand = [
      c("6H"), c("JOKER"), c("8H"),
      c("9D"), c("JOKER"), c("JD"),
      c("5C"), c("5S"), c("5H"),
      c("2C"), c("2D"), c("2H"), c("2S"),
    ];
    const result = canDeclare(hand, [
      [c("6H"), c("JOKER"), c("8H")],
      [c("9D"), c("JOKER"), c("JD")],
      [c("5C"), c("5S"), c("5H")],
      [c("2C"), c("2D"), c("2H"), c("2S")],
    ]);
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/pure/);
  });

  it("rejects a declaration with fewer than two sequences", () => {
    const hand = [
      c("AS"), c("2S"), c("3S"), c("4S"),
      c("5D"), c("5C"), c("5H"),
      c("6D"), c("6C"), c("6H"),
      c("7D"), c("7C"), c("7H"),
    ];
    const result = canDeclare(hand, [
      [c("AS"), c("2S"), c("3S"), c("4S")],
      [c("5D"), c("5C"), c("5H")],
      [c("6D"), c("6C"), c("6H")],
      [c("7D"), c("7C"), c("7H")],
    ]);
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/two sequences/);
  });

  it("rejects a declaration that does not cover every card exactly once", () => {
    const hand = [
      c("AS"), c("2S"), c("3S"),
      c("6H"), c("JOKER"), c("8H"),
      c("5D"), c("5C"), c("5H"),
      c("9D"), c("9C"), c("9H"), c("KC"),
    ];
    const result = canDeclare(hand, [
      [c("AS"), c("2S"), c("3S")],
      [c("6H"), c("JOKER"), c("8H")],
      [c("5D"), c("5C"), c("5H")],
      [c("9D"), c("9C"), c("9H")],
    ]);
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/exactly one meld/);
  });

  it("rejects an invalid meld even when coverage is complete", () => {
    const hand = [c("5S"), c("6H"), c("7S"), c("AS"), c("2S"), c("3S"), c("KD"), c("KC"), c("KH")];
    const result = canDeclare(hand, [
      [c("5S"), c("6H"), c("7S")],
      [c("AS"), c("2S"), c("3S")],
      [c("KD"), c("KC"), c("KH")],
    ]);
    expect(result.valid).toBe(false);
    expect(result.melds[0].valid).toBe(false);
  });
});

describe("findDeclaration", () => {
  it("finds a valid grouping for a known 13-card winning hand", () => {
    const hand = [
      c("5S"), c("6S"), c("7S"),
      c("9H"), c("10H"), c("JH"),
      c("2D"), c("2C"), c("2H"),
      c("KD"), c("KC"), c("KH"), c("KS"),
    ];
    const melds = findDeclaration(hand);
    expect(melds).toBeDefined();
    const check = canDeclare(hand, melds!);
    expect(check.valid).toBe(true);
    expect(check.melds.filter((m) => m.type.includes("sequence"))).toHaveLength(2);
  });

  it("returns undefined for an undeclarable hand", () => {
    const hand = [
      c("2S"), c("4S"), c("6S"), c("8S"), c("KS"),
      c("2H"), c("4H"), c("6H"), c("8H"), c("KH"),
      c("2D"), c("4D"), c("6D"),
    ];
    expect(findDeclaration(hand)).toBeUndefined();
  });
});
