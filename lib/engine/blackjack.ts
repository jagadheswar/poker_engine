import { Card, Rank } from "./types";

export interface BlackjackTotal {
  /** Best total that does not bust. */
  total: number;
  /** True when an Ace is being counted as 11. */
  soft: boolean;
  blackjack: boolean;
  bust: boolean;
}

/** Compute a Blackjack hand total, counting Aces as 1 or 11 optimally. */
export function handValue(input: readonly Card[]): BlackjackTotal {
  const cards = input.filter((card) => card.rank !== Rank.JOKER);
  let total = 0;
  let aces = 0;
  for (const card of cards) {
    if (card.rank === Rank.ACE) aces++;
    total += card.rank === Rank.ACE ? 11 : Math.min(card.value, 10);
  }
  let soft = aces > 0;
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
    if (aces === 0) soft = false;
  }
  if (total > 21) soft = false;
  return {
    total,
    soft,
    blackjack: cards.length === 2 && total === 21,
    bust: total > 21,
  };
}

export function isBlackjack(cards: readonly Card[]): boolean {
  return handValue(cards).blackjack;
}

export function isBust(cards: readonly Card[]): boolean {
  return handValue(cards).bust;
}

/** Dealer stands on all 17s by default (including soft 17). */
export function dealerShouldHit(cards: readonly Card[], hitSoft17 = false): boolean {
  const value = handValue(cards);
  if (value.bust) return false;
  if (value.total < 17) return true;
  return hitSoft17 && value.total === 17 && value.soft;
}

export function canDouble(cards: readonly Card[], bankroll: number, bet: number): boolean {
  return cards.length === 2 && bankroll >= bet;
}

export function canSplit(cards: readonly Card[]): boolean {
  return cards.length === 2 && cards[0].value === cards[1].value;
}

/** Blackjack pays 3:2; a push returns the stake, insurance pays 2:1. */
export function blackjackPayout(bet: number, outcome: "blackjack" | "win" | "push" | "loss" | "insurance"): number {
  switch (outcome) {
    case "blackjack":
      return Math.round(bet * 2.5 * 100) / 100;
    case "win":
      return bet * 2;
    case "push":
      return bet;
    case "insurance":
      return bet * 3;
    case "loss":
    default:
      return 0;
  }
}
