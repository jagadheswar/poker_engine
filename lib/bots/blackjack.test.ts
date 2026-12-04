import { describe, expect, it } from "vitest";
import { Card, cardFromString } from "@/lib/engine";
import {
  BJState,
  createBlackjackGame,
} from "../games/blackjack";
import { chooseBlackjackAction, chooseBlackjackBet } from "./blackjack";

function botState(
  cards: string[],
  up: string,
  stack = 100,
  bet = 10,
  deck: Card[] = []
): BJState {
  const base = createBlackjackGame({
    players: [{ id: "bot", name: "Bot", isBot: true }],
    bet,
  });
  return {
    ...base,
    phase: "player-turn",
    players: [
      {
        ...base.players[0],
        cards: cards.map(cardFromString),
        stack,
        bet,
      },
    ],
    dealer: [cardFromString(up), cardFromString("6H")],
    deck,
    currentPlayerIndex: 0,
  };
}

describe("chooseBlackjackAction - pairs", () => {
  it("splits 8s and aces regardless of the up-card", () => {
    expect(chooseBlackjackAction(botState(["8S", "8H"], "10S"), "bot")).toBe("split");
    expect(chooseBlackjackAction(botState(["8S", "8H"], "AS"), "bot")).toBe("split");
    expect(chooseBlackjackAction(botState(["AS", "AH"], "9S"), "bot")).toBe("split");
  });

  it("never splits tens or face cards", () => {
    expect(chooseBlackjackAction(botState(["10S", "KH"], "6S"), "bot")).toBe("stand");
    expect(chooseBlackjackAction(botState(["QS", "JH"], "10S"), "bot")).toBe("stand");
  });

  it("uses pair-specific rules for other pairs", () => {
    expect(chooseBlackjackAction(botState(["9S", "9H"], "6S"), "bot")).toBe("split");
    expect(chooseBlackjackAction(botState(["9S", "9H"], "7S"), "bot")).toBe("stand");
    expect(chooseBlackjackAction(botState(["5S", "5H"], "9S"), "bot")).toBe("double");
    expect(chooseBlackjackAction(botState(["2S", "2H"], "8S"), "bot")).toBe("hit");
    expect(chooseBlackjackAction(botState(["6S", "6H"], "4S"), "bot")).toBe("split");
  });
});

describe("chooseBlackjackAction - hard and soft totals", () => {
  it("hits hard 16 against a ten but stands against a six", () => {
    expect(chooseBlackjackAction(botState(["10S", "6H"], "10S"), "bot")).toBe("hit");
    expect(chooseBlackjackAction(botState(["10S", "6H"], "6S"), "bot")).toBe("stand");
    expect(chooseBlackjackAction(botState(["10S", "5H"], "10S"), "bot")).toBe("hit");
  });

  it("stands on hard 17 and above", () => {
    expect(chooseBlackjackAction(botState(["10S", "7H"], "10S"), "bot")).toBe("stand");
    expect(chooseBlackjackAction(botState(["AS", "6H"], "10S"), "bot")).toBe("hit");
    expect(chooseBlackjackAction(botState(["10S", "9H"], "AS"), "bot")).toBe("stand");
  });

  it("doubles 11 and 10 where strategy calls for it", () => {
    expect(chooseBlackjackAction(botState(["5S", "6H"], "10S"), "bot")).toBe("double");
    expect(chooseBlackjackAction(botState(["5S", "6H"], "AS"), "bot")).toBe("hit");
    expect(chooseBlackjackAction(botState(["5S", "5H"], "10S"), "bot")).toBe("hit");
    expect(chooseBlackjackAction(botState(["5S", "5H"], "9S"), "bot")).toBe("double");
  });

  it("follows soft-total and 12 rules", () => {
    expect(chooseBlackjackAction(botState(["AS", "7H"], "3S"), "bot")).toBe("double");
    expect(chooseBlackjackAction(botState(["AS", "7H"], "9S"), "bot")).toBe("hit");
    expect(chooseBlackjackAction(botState(["AS", "8H"], "10S"), "bot")).toBe("stand");
    expect(chooseBlackjackAction(botState(["10S", "2H"], "4S"), "bot")).toBe("stand");
    expect(chooseBlackjackAction(botState(["10S", "2H"], "2S"), "bot")).toBe("hit");
  });

  it("respects table limits on doubling and splitting and is deterministic", () => {
    expect(chooseBlackjackAction(botState(["5S", "6H"], "10S", 5), "bot")).toBe("hit");
    expect(chooseBlackjackAction(botState(["8S", "8H"], "10S", 5), "bot")).toBe("hit");
    const state = botState(["10S", "6H"], "10S");
    expect(chooseBlackjackAction(state, "bot")).toBe(chooseBlackjackAction(state, "bot"));
  });
});

describe("chooseBlackjackBet", () => {
  const fresh = createBlackjackGame({
    players: [{ id: "bot", name: "Bot", isBot: true }],
    bet: 10,
  }).deck;

  it("keeps a flat bet when the shoe is neutral", () => {
    expect(chooseBlackjackBet(botState([], "6S", 100, 0, fresh), "bot")).toBe(10);
  });

  it("doubles when remaining cards favor tens and aces", () => {
    const favorable: Card[] = [
      ...Array.from({ length: 14 }, () => cardFromString("10S")),
      ...Array.from({ length: 6 }, () => cardFromString("2S")),
    ];
    expect(chooseBlackjackBet(botState([], "6S", 100, 10, favorable), "bot")).toBe(20);
    expect(chooseBlackjackBet(botState([], "6S", 15, 10, favorable), "bot")).toBe(10);
    expect(chooseBlackjackBet(botState([], "6S", 5, 10, favorable), "bot")).toBe(5);
  });
});
