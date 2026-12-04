import { describe, it, expect } from "vitest";
import {
  blackjackPayout,
  canDouble,
  canSplit,
  dealerShouldHit,
  handValue,
  isBlackjack,
  isBust,
} from "./blackjack";
import { cardFromString } from "./types";

const c = cardFromString;

describe("handValue", () => {
  it("counts face cards as ten and numbers at face value", () => {
    const v = handValue([c("KH"), c("9D")]);
    expect(v.total).toBe(19);
    expect(v.soft).toBe(false);
    expect(v.blackjack).toBe(false);
    expect(v.bust).toBe(false);
  });

  it("treats an ace as 11 when possible (soft hand)", () => {
    const v = handValue([c("AS"), c("9H")]);
    expect(v.total).toBe(20);
    expect(v.soft).toBe(true);
  });

  it("counts only one ace as 11: A+A+9 is soft 21", () => {
    const v = handValue([c("AS"), c("AH"), c("9C")]);
    expect(v.total).toBe(21);
    expect(v.soft).toBe(true);
    expect(v.blackjack).toBe(false);
  });

  it("drops aces to one when needed: A+9+9 is hard 19", () => {
    const v = handValue([c("AS"), c("9H"), c("9D")]);
    expect(v.total).toBe(19);
    expect(v.soft).toBe(false);
  });

  it("detects blackjack only on two cards", () => {
    expect(isBlackjack([c("AS"), c("KH")])).toBe(true);
    expect(handValue([c("AS"), c("KH")]).blackjack).toBe(true);
    expect(handValue([c("10S"), c("QH")]).blackjack).toBe(false);
    expect(isBlackjack([c("7S"), c("7H"), c("7D")])).toBe(false);
  });

  it("detects busts", () => {
    const v = handValue([c("KS"), c("QH"), c("5D")]);
    expect(v.total).toBe(25);
    expect(v.bust).toBe(true);
    expect(v.soft).toBe(false);
    expect(isBust([c("9S"), c("8H"), c("2D")])).toBe(false);
  });

  it("ignores jokers", () => {
    const v = handValue([c("AS"), c("JOKER"), c("9H")]);
    expect(v.total).toBe(20);
  });
});

describe("dealerShouldHit", () => {
  it("hits below 17 and stands on 17+", () => {
    expect(dealerShouldHit([c("10S"), c("6H")])).toBe(true);
    expect(dealerShouldHit([c("10S"), c("7H")])).toBe(false);
    expect(dealerShouldHit([c("AS"), c("8H")])).toBe(false);
  });

  it("optionally hits soft 17", () => {
    const soft17 = [c("AS"), c("6H")];
    expect(handValue(soft17).soft).toBe(true);
    expect(dealerShouldHit(soft17)).toBe(false);
    expect(dealerShouldHit(soft17, true)).toBe(true);
  });

  it("never hits a bust", () => {
    expect(dealerShouldHit([c("KS"), c("QH"), c("5D")])).toBe(false);
  });
});

describe("doubling and splitting", () => {
  it("allows a double with two cards and enough bankroll", () => {
    expect(canDouble([c("5S"), c("6H")], 100, 50)).toBe(true);
    expect(canDouble([c("5S"), c("6H")], 40, 50)).toBe(false);
    expect(canDouble([c("5S"), c("6H"), c("2D")], 100, 50)).toBe(false);
  });

  it("allows splitting equal values only", () => {
    expect(canSplit([c("10S"), c("10H")])).toBe(true);
    expect(canSplit([c("AH"), c("AD")])).toBe(true);
    expect(canSplit([c("10S"), c("JH")])).toBe(false);
    expect(canSplit([c("8S"), c("8H"), c("8D")])).toBe(false);
  });
});

describe("blackjackPayout", () => {
  it("pays blackjack at 3:2", () => {
    expect(blackjackPayout(20, "blackjack")).toBe(50);
    expect(blackjackPayout(21, "blackjack")).toBe(52.5);
  });

  it("handles win, push, insurance and loss", () => {
    expect(blackjackPayout(20, "win")).toBe(40);
    expect(blackjackPayout(20, "push")).toBe(20);
    expect(blackjackPayout(20, "insurance")).toBe(60);
    expect(blackjackPayout(20, "loss")).toBe(0);
  });
});
