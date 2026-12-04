/**
 * Deterministic basic-strategy bot for Blackjack.
 *
 * Uses the dealer's visible up-card (`state.dealer[0]`) and standard hard /
 * soft / pair strategy tables, with doubles only when the table allows them.
 */

import { Rank, canSplit, handValue } from "@/lib/engine";
import {
  blackjackLegalActions,
  type BJState,
} from "../games/blackjack";

type BJAction = "hit" | "stand" | "double" | "split";

/** Dealer up-card on strategy charts: 2..10, with an Ace treated as 11. */
function upCardValue(state: BJState): number {
  const up = state.dealer[0];
  if (!up) return 10;
  return up.rank === Rank.ACE ? 11 : Math.min(up.value, 10);
}

/** Pair rank for strategy charts: Aces are 1, faces are 10. */
function pairRank(cardRank: Rank, value: number): number {
  if (cardRank === Rank.ACE) return 1;
  return Math.min(value, 10);
}

function hardAction(total: number, up: number): BJAction {
  if (total >= 17) return "stand";
  if (total >= 13) return up <= 6 ? "stand" : "hit";
  if (total === 12) return up >= 4 && up <= 6 ? "stand" : "hit";
  if (total === 11) return up === 11 ? "hit" : "double";
  if (total === 10) return up <= 9 ? "double" : "hit";
  if (total === 9) return up >= 3 && up <= 6 ? "double" : "hit";
  return "hit";
}

function softAction(total: number, up: number): BJAction {
  if (total >= 19) return "stand";
  if (total === 18) {
    if (up >= 3 && up <= 6) return "double";
    if (up === 2 || up === 7 || up === 8) return "stand";
    return "hit";
  }
  if (total === 17) return up >= 3 && up <= 6 ? "double" : "hit";
  if (total === 15 || total === 16) return up >= 4 && up <= 6 ? "double" : "hit";
  return up === 5 || up === 6 ? "double" : "hit"; // soft 13 / 14
}

function pairAction(pair: number, up: number): BJAction {
  switch (pair) {
    case 1: // A,A
    case 8: // 8,8
      return "split";
    case 10: // 10s and face cards: never split
      return "stand";
    case 9:
      return up >= 2 && up <= 6 ? "split" : "stand";
    case 7:
      return up <= 7 ? "split" : "hit";
    case 6:
      return up <= 6 ? "split" : "hit";
    case 5: // 5,5 behaves like a hard 10
      return hardAction(10, up);
    case 4: // split only against 5 or 6 when doubling after splitting
      return up === 5 || up === 6 ? "split" : "hit";
    case 3:
    case 2:
      return up <= 7 ? "split" : "hit";
    default:
      return "hit";
  }
}

export function chooseBlackjackAction(
  state: BJState,
  playerId: string
): "hit" | "stand" | "double" | "split" {
  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.cards.length === 0) return "stand";

  const value = handValue(player.cards);
  if (value.bust || value.blackjack || player.stood) return "stand";

  const up = upCardValue(state);
  const canPair =
    canSplit(player.cards) &&
    !player.splitFrom &&
    !state.players.some((p) => p.id === `${player.id}#2`);

  let action: BJAction;
  if (canPair) {
    const pair = pairRank(player.cards[0].rank, player.cards[0].value);
    action = pairAction(pair, up);
  } else if (value.soft) {
    action = softAction(value.total, up);
  } else {
    action = hardAction(value.total, up);
  }

  const legal = blackjackLegalActions(state, playerId);
  if (legal.length > 0) {
    if (action === "double" && !legal.includes("double")) {
      action = value.total >= 17 && !value.soft ? "stand" : "hit";
    }
    if (action === "split" && !legal.includes("split")) {
      action = value.soft
        ? softAction(value.total, up)
        : hardAction(value.total, up);
    }
    if (action === "hit" && !legal.includes("hit")) action = "stand";
    if (action === "stand" && !legal.includes("stand")) action = "hit";
  }

  return action;
}

/**
 * Flat 10-chip bet, bumped to 2x when the remaining shoe is richer in tens
 * and aces than in low cards. Purely a function of the visible state.
 */
export function chooseBlackjackBet(state: BJState, playerId: string): number {
  const player = state.players.find((p) => p.id === playerId);
  const stack = Math.max(0, player?.stack ?? 0);
  const base = player && player.bet > 0 ? player.bet : 10;

  const high = state.deck.filter((card) => card.value >= 10).length;
  const low = state.deck.filter((card) => card.value <= 6).length;
  const favorable = state.deck.length >= 20 && high > low;

  const bet = favorable && stack >= base * 2 ? base * 2 : Math.min(base, stack);
  return Math.max(0, bet);
}
