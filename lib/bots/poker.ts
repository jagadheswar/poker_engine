/**
 * Deterministic Texas Hold'em bot: hand strength versus pot odds.
 *
 * The bot only returns action types that `legalPokerActions` offers for the
 * current actor, and its raise amounts always satisfy the engine's minimum
 * raise rule. No randomness — the same state always produces the same action.
 */

import { Card, evaluateHand } from "@/lib/engine";
import { HoldemState, PokerAction, legalPokerActions } from "@/lib/games/poker";

function clamp(value: number, low = 0, high = 1): number {
  return Math.max(low, Math.min(high, value));
}

/** Rough pre-flop strength from pair value, high cards, suitedness and gaps. */
function preflopStrength(hole: readonly Card[]): number {
  if (hole.length < 2) return 0.3;
  const values = hole.map((card) => card.value).sort((a, b) => b - a);
  const suited = hole[0].suit === hole[1].suit;
  const gap = values[0] - values[1];
  let strength: number;
  if (gap === 0) {
    strength = 0.55 + ((values[0] - 2) / 12) * 0.3;
  } else {
    strength = 0.18 + ((values[0] + values[1] - 4) / 24) * 0.3;
  }
  if (suited) strength += 0.05;
  if (gap === 1) strength += 0.04;
  else if (gap === 2) strength += 0.02;
  if (values[0] === 14 && values[1] >= 12) strength += 0.04;
  return clamp(strength);
}

/** Post-flop: map the made hand category and top tiebreak into 0..1. */
function madeHandStrength(state: HoldemState, hole: readonly Card[]): number {
  const cards = [...hole, ...state.community];
  if (cards.length < 5) return preflopStrength(hole);
  const evaluation = evaluateHand(cards);
  const category = (evaluation.rank - 1) / 9;
  const top = (evaluation.tiebreak[0] ?? 0) / 14;
  return clamp(0.28 + category * 0.58 + top * 0.06);
}

export function handStrength(state: HoldemState, playerId: string): number {
  const player = state.players.find((entry) => entry.id === playerId);
  if (!player) return 0;
  if (state.phase === 'preflop' || state.community.length < 3) return preflopStrength(player.hole);
  return madeHandStrength(state, player.hole);
}

function raiseSize(state: HoldemState, playerIndex: number): number {
  const player = state.players[playerIndex];
  const outstanding = state.players.reduce((sum, entry) => sum + entry.bet, 0);
  const totalPot = state.pot + outstanding;
  const base = Math.max(state.currentBet, state.blinds.bb, totalPot);
  const wanted = Math.round(base * 2.75);
  const maximum = player.bet + player.stack;
  return Math.min(maximum, Math.max(state.currentBet + state.minRaise, wanted));
}

/**
 * Choose the bot's action. Falls back to a no-op when the player is not the
 * actor (there is no legal action in that case).
 */
export function choosePokerAction(state: HoldemState, playerId: string): PokerAction {
  const legal = legalPokerActions(state, playerId);
  if (legal.length === 0) return { type: 'check' };

  const has = (type: PokerAction['type']): boolean => legal.some((action) => action.type === type);
  const playerIndex = state.players.findIndex((entry) => entry.id === playerId);
  const player = state.players[playerIndex];
  const strength = handStrength(state, playerId);
  const callAmount = Math.max(0, state.currentBet - player.bet);
  const outstanding = state.players.reduce((sum, entry) => sum + entry.bet, 0);
  const totalPot = state.pot + outstanding;
  const potOdds = callAmount > 0 ? callAmount / (totalPot + callAmount) : 0;

  if ((strength >= 0.78 || (strength >= 0.62 && callAmount <= totalPot)) && has('raise')) {
    return { type: 'raise', amount: raiseSize(state, playerIndex) };
  }
  if (strength >= 0.7 && has('allin') && !has('raise')) {
    return { type: 'allin' };
  }
  if (callAmount === 0) {
    return has('check') ? { type: 'check' } : { type: 'fold' };
  }
  if (strength >= Math.min(0.85, potOdds + 0.1)) {
    if (has('call')) return { type: 'call' };
    if (has('allin')) return { type: 'allin' };
  }
  return has('fold') ? { type: 'fold' } : { type: 'check' };
}
