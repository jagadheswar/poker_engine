import { describe, it, expect } from "vitest";
import { Hand, describeCards, groupByRank, groupBySuit } from "./hand";
import { cardFromString, makeCard, Rank, Suit } from "./types";

describe("Hand", () => {
  it("adds single cards and arrays", () => {
    const hand = new Hand();
    expect(hand.size).toBe(0);
    expect(hand.add(cardFromString("AS"))).toBe(hand);
    hand.add([cardFromString("KD"), cardFromString("10C")]);
    expect(hand.size).toBe(3);
    expect(hand.toString()).toBe("A♠ K♦ 10♣");
  });

  it("removes by card, index and predicate", () => {
    const hand = new Hand([cardFromString("AS"), cardFromString("KD"), cardFromString("QH")]);
    const removed = hand.remove(makeCard(Suit.Spades, Rank.ACE));
    expect(removed?.label).toBe("A♠");
    expect(hand.size).toBe(2);

    expect(hand.remove(0)?.label).toBe("K♦");
    expect(hand.size).toBe(1);

    expect(hand.remove((card) => card.suit === Suit.Hearts)?.label).toBe("Q♥");
    expect(hand.size).toBe(0);

    expect(hand.remove(99)).toBeUndefined();
    expect(hand.remove(cardFromString("AS"))).toBeUndefined();
  });

  it("checks membership and clears", () => {
    const hand = new Hand([cardFromString("AS")]);
    expect(hand.contains(makeCard(Suit.Spades, Rank.ACE))).toBe(true);
    expect(hand.contains(cardFromString("AH"))).toBe(false);
    expect(hand.clear()).toBe(hand);
    expect(hand.size).toBe(0);
  });

  it("sorts descending by rank with suit tiebreak", () => {
    const hand = new Hand([
      cardFromString("9H"),
      cardFromString("AS"),
      cardFromString("AD"),
      cardFromString("2C"),
    ]);
    hand.sort();
    expect(hand.getCards().map((c) => c.label)).toEqual(["A♦", "A♠", "9♥", "2♣"]);
  });

  it("sorts by suit then descending rank", () => {
    const hand = new Hand([
      cardFromString("3H"),
      cardFromString("9S"),
      cardFromString("KC"),
      cardFromString("5H"),
    ]);
    hand.sort("suit");
    expect(hand.getCards().map((c) => c.label)).toEqual(["K♣", "5♥", "3♥", "9♠"]);
  });

  it("clones independently and is iterable", () => {
    const hand = new Hand([cardFromString("AS"), cardFromString("KD")]);
    const copy = hand.clone();
    copy.add(cardFromString("QH"));
    expect(hand.size).toBe(2);
    expect(copy.size).toBe(3);
    expect([...hand].map((c) => c.label)).toEqual(["A♠", "K♦"]);
  });
});

describe("card grouping helpers", () => {
  it("groups by rank descending", () => {
    const groups = groupByRank([
      cardFromString("9H"),
      cardFromString("AS"),
      cardFromString("AD"),
      cardFromString("2C"),
    ]);
    expect([...groups.keys()]).toEqual([14, 9, 2]);
    expect(groups.get(14)).toHaveLength(2);
    expect(groups.get(9)?.[0].label).toBe("9♥");
  });

  it("groups jokers under rank value zero", () => {
    const groups = groupByRank([cardFromString("JOKER"), cardFromString("2C")]);
    expect([...groups.keys()]).toEqual([2, 0]);
  });

  it("groups by suit", () => {
    const groups = groupBySuit([
      cardFromString("AS"),
      cardFromString("AD"),
      cardFromString("KH"),
    ]);
    expect([...groups.keys()]).toEqual([Suit.Spades, Suit.Diamonds, Suit.Hearts]);
    expect(groups.get(Suit.Diamonds)).toHaveLength(1);
  });

  it("describes cards compactly", () => {
    expect(describeCards([cardFromString("AS"), cardFromString("10h")])).toBe("A♠ 10♥");
  });
});
