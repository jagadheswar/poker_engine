/**
 * Heuristic Indian Rummy bot. Pure: it only reads state and returns the action
 * the caller should apply with the matching function from `@/lib/games/rummy`.
 */

import {
  Card,
  Rank,
  SUITS,
  Suit,
  canDeclare,
  cardKey,
  findDeclaration,
  makeCard,
  validateMeld,
} from "@/lib/engine";
import { RummyState, rummyLegalActions } from "@/lib/games/rummy";

type RummyBotAction = {
  action: "draw-deck" | "draw-discard" | "discard" | "meld" | "declare";
  card?: Card;
  cards?: Card[];
};

/** Same wild-joker convention as the game module: all suits of the wild rank. */
function cardsOfWildRank(wildCard: Card): Card[] {
  if (!wildCard || wildCard.rank === Rank.JOKER || wildCard.suit === Suit.Joker) return [];
  return SUITS.map((suit) => makeCard(suit, wildCard.rank));
}

function isWildCard(card: Card, wildCards: readonly Card[]): boolean {
  return (
    card.rank === Rank.JOKER ||
    card.suit === Suit.Joker ||
    wildCards.some((wild) => cardKey(wild) === cardKey(card))
  );
}

/** Does the face-up discard combine with 2 or 3 hand cards into a meld? */
function discardCompletesMeld(
  hand: readonly Card[],
  top: Card,
  wildCards: readonly Card[],
): boolean {
  for (let i = 0; i < hand.length; i++) {
    for (let j = i + 1; j < hand.length; j++) {
      if (validateMeld([hand[i], hand[j], top], wildCards).valid) return true;
      for (let k = j + 1; k < hand.length; k++) {
        if (validateMeld([hand[i], hand[j], hand[k], top], wildCards).valid) return true;
      }
    }
  }
  return false;
}

function hasDeclaration(state: RummyState, player: RummyState["players"][number]): boolean {
  const wildCards = cardsOfWildRank(state.wildCard);
  const allCards = [...player.cards, ...player.melds.flat()];
  if (
    player.drawnCard &&
    !allCards.some((card) => cardKey(card) === cardKey(player.drawnCard!))
  ) {
    allCards.push({ ...player.drawnCard });
  }
  if (canDeclare(allCards, player.melds, wildCards).valid) return true;
  if (allCards.length === 13) return !!findDeclaration(allCards, wildCards);
  if (allCards.length === 14) {
    const keys = [...new Set(allCards.map(cardKey))];
    const drawnKey = player.drawnCard ? cardKey(player.drawnCard) : undefined;
    keys.sort((a, b) => (a === drawnKey ? -1 : b === drawnKey ? 1 : 0));
    for (const key of keys) {
      const index = allCards.findIndex((card) => cardKey(card) === key);
      const subset = [...allCards.slice(0, index), ...allCards.slice(index + 1)];
      if (subset.length === 13 && findDeclaration(subset, wildCards)) return true;
    }
  }
  return false;
}

/**
 * Pick a discard: cards already in a meld, wilds, pairs and near-sequences are
 * protected. Among the leftovers the highest (least sequence-potential) card
 * goes first.
 */
function chooseDiscard(hand: readonly Card[], wildCards: readonly Card[]): Card | undefined {
  if (hand.length === 0) return undefined;

  const inMeld = new Set<string>();
  for (let i = 0; i < hand.length; i++) {
    for (let j = i + 1; j < hand.length; j++) {
      for (let k = j + 1; k < hand.length; k++) {
        if (validateMeld([hand[i], hand[j], hand[k]], wildCards).valid) {
          inMeld.add(cardKey(hand[i]));
          inMeld.add(cardKey(hand[j]));
          inMeld.add(cardKey(hand[k]));
        }
      }
    }
  }

  let best = hand[0];
  let bestScore = Number.POSITIVE_INFINITY;
  for (let i = 0; i < hand.length; i++) {
    const card = hand[i];
    let score = inMeld.has(cardKey(card)) ? 100 : 0;
    if (isWildCard(card, wildCards)) score += 50;
    for (let j = 0; j < hand.length; j++) {
      if (i === j) continue;
      const other = hand[j];
      if (other.rank === card.rank) score += 2; // pair / set potential
      const gap = Math.abs(other.value - card.value);
      if (other.suit === card.suit && gap <= 2) score += gap === 1 ? 3 : 1;
    }
    if (score < bestScore || (score === bestScore && card.value > best.value)) {
      best = card;
      bestScore = score;
    }
  }
  return best;
}

/** Choose the next rummy move for `playerId` from the current state. */
export function chooseRummyAction(state: RummyState, playerId: string): RummyBotAction {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) throw new Error(`Player "${playerId}" is not part of this rummy game`);

  const legal = rummyLegalActions(state, playerId);
  if (legal.length === 0) {
    throw new Error(`No legal rummy actions for ${playerId} in '${state.phase}' phase`);
  }
  const ensureLegal = (action: RummyBotAction): RummyBotAction =>
    legal.includes(action.action) ? action : ({ action: legal[0] as RummyBotAction["action"] });

  const wildCards = cardsOfWildRank(state.wildCard);

  if (state.phase === "draw") {
    const top = state.discardPile[state.discardPile.length - 1];
    const usefulDiscard = !!top && discardCompletesMeld(player.cards, top, wildCards);
    if (top && (usefulDiscard || state.deck.length === 0)) {
      return ensureLegal({ action: "draw-discard" });
    }
    return ensureLegal({ action: "draw-deck" });
  }

  if (state.phase === "discard") {
    if (hasDeclaration(state, player)) return ensureLegal({ action: "declare" });
    const card = chooseDiscard(player.cards, wildCards);
    if (!card) throw new Error(`Player ${playerId} has no card to discard`);
    return ensureLegal({ action: "discard", card: { ...card } });
  }

  throw new Error(`Cannot choose a rummy action in '${state.phase}' phase`);
}
