import { describe, it, expect } from "vitest";
import { Bank, ChipStack, CHIP_DENOMINATIONS } from "./bank";

describe("ChipStack", () => {
  it("uses the standard denominations", () => {
    expect([...CHIP_DENOMINATIONS]).toEqual([5, 10, 25, 100, 500]);
  });

  it("breaks an amount into chips greedily", () => {
    const stack = ChipStack.fromAmount(140);
    expect(stack.total).toBe(140);
    expect(stack.breakdown()).toEqual([
      { denomination: 5, count: 1 },
      { denomination: 10, count: 1 },
      { denomination: 25, count: 1 },
      { denomination: 100, count: 1 },
      { denomination: 500, count: 0 },
    ]);
    expect(ChipStack.fromAmount(1000).breakdown()[4].count).toBe(2);
  });

  it("adds and removes chips", () => {
    const stack = ChipStack.fromAmount(140);
    expect(stack.add(60).total).toBe(200);
    expect(stack.remove(50)).toBe(true);
    expect(stack.total).toBe(150);
    expect(stack.remove(200)).toBe(false);
    expect(stack.total).toBe(150);
  });

  it("checks coverage and clones independently", () => {
    const stack = ChipStack.fromAmount(100);
    expect(stack.canCover(100)).toBe(true);
    expect(stack.canCover(101)).toBe(false);
    const copy = stack.clone();
    copy.remove(100);
    expect(stack.total).toBe(100);
    expect(copy.total).toBe(0);
  });
});

describe("Bank betting", () => {
  const makeBank = () =>
    new Bank([
      { id: "a", stack: 100 },
      { id: "b", stack: 100 },
      { id: "c", stack: 30 },
    ]);

  it("tracks seats and validates ids", () => {
    const bank = makeBank();
    expect(bank.has("a")).toBe(true);
    expect(bank.has("z")).toBe(false);
    expect(bank.getStack("a")).toBe(100);
    expect(bank.allIds()).toEqual(["a", "b", "c"]);
    expect(bank.activeIds()).toEqual(["a", "b", "c"]);
    expect(() => bank.getSeat("z")).toThrow(/Unknown player/);
    bank.removePlayer("c");
    expect(bank.has("c")).toBe(false);
  });

  it("places bets and caps them at the stack", () => {
    const bank = makeBank();
    expect(bank.placeBet("a", 30)).toBe(30);
    expect(bank.getBet("a")).toBe(30);
    expect(bank.getStack("a")).toBe(70);
    expect(bank.getPot()).toBe(30);
    expect(bank.getCommitted()).toBe(30);
    expect(bank.placeBet("a", 500)).toBe(70);
    expect(bank.getSeat("a").allIn).toBe(true);
    expect(bank.getPot()).toBe(100);
  });

  it("raises to a target, calls, folds and goes all in", () => {
    const bank = makeBank();
    bank.placeBet("a", 20);
    expect(bank.raiseTo("a", 50)).toBe(30);
    expect(bank.getBet("a")).toBe(50);
    expect(bank.currentBet()).toBe(50);
    expect(bank.call("b")).toBe(50);
    expect(bank.getBet("b")).toBe(50);
    expect(bank.goAllIn("c")).toBe(30);
    expect(bank.getSeat("c").allIn).toBe(true);
    bank.fold("c");
    expect(bank.activeIds()).toEqual(["a", "b"]);
    expect(bank.placeBet("c", 10)).toBe(0);
    expect(bank.currentBet()).toBe(50);
  });

  it("awards chips and settles payouts", () => {
    const bank = makeBank();
    bank.placeBet("a", 30);
    expect(bank.award("a", 50)).toBe(50);
    expect(bank.getStack("a")).toBe(120);
    bank.settle([
      { id: "b", amount: 20 },
      { id: "c", amount: 10 },
    ]);
    expect(bank.getStack("b")).toBe(120);
    expect(bank.getStack("c")).toBe(40);
  });

  it("builds a main pot and a side pot with correct eligible players", () => {
    const bank = makeBank();
    bank.goAllIn("a");
    bank.goAllIn("b");
    bank.goAllIn("c");
    expect(bank.getCommitted()).toBe(230);
    expect(bank.buildPots()).toEqual([
      { level: 30, amount: 90, eligible: ["a", "b", "c"] },
      { level: 100, amount: 140, eligible: ["a", "b"] },
    ]);
  });

  it("keeps folded players' chips in the pot but removes eligibility", () => {
    const bank = makeBank();
    bank.goAllIn("a");
    bank.goAllIn("b");
    bank.goAllIn("c");
    bank.fold("c");
    const pots = bank.buildPots();
    // The folded player's chips stay in the pot, but only a and b can win them.
    // With identical eligible sets the implementation merges the levels.
    expect(pots).toHaveLength(1);
    expect(pots[0].amount).toBe(230);
    expect(pots[0].eligible).toEqual(["a", "b"]);
    expect(pots.reduce((sum, pot) => sum + pot.amount, 0)).toBe(230);
  });

  it("resets a round without losing committed chips, then resets the hand", () => {
    const bank = makeBank();
    bank.placeBet("a", 30);
    bank.placeBet("b", 30);
    bank.resetRound();
    expect(bank.getPot()).toBe(0);
    expect(bank.getCommitted()).toBe(60);
    expect(bank.getStack("a")).toBe(70);

    bank.fold("b");
    bank.resetHand();
    expect(bank.getCommitted()).toBe(0);
    expect(bank.activeIds()).toEqual(["a", "b", "c"]);
    expect(bank.getSeat("a").allIn).toBe(false);
    expect(bank.getStack("a")).toBe(70);
  });
});
