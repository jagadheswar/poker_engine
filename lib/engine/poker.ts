import { Card, Rank, cardKey } from "./types";

export enum PokerHandRank {
  HIGH_CARD = 1,
  ONE_PAIR = 2,
  TWO_PAIR = 3,
  THREE_OF_A_KIND = 4,
  STRAIGHT = 5,
  FLUSH = 6,
  FULL_HOUSE = 7,
  FOUR_OF_A_KIND = 8,
  STRAIGHT_FLUSH = 9,
  ROYAL_FLUSH = 10,
}

export interface PokerEvaluation {
  /** Numeric strength, 1 = high card … 10 = royal flush. */
  rank: PokerHandRank;
  category: string;
  label: string;
  /** Values used to break ties, strongest first. */
  tiebreak: number[];
  /** The five cards that make up the best hand. */
  best: Card[];
}

const CATEGORY_LABEL: Record<PokerHandRank, string> = {
  [PokerHandRank.HIGH_CARD]: "High Card",
  [PokerHandRank.ONE_PAIR]: "One Pair",
  [PokerHandRank.TWO_PAIR]: "Two Pair",
  [PokerHandRank.THREE_OF_A_KIND]: "Three of a Kind",
  [PokerHandRank.STRAIGHT]: "Straight",
  [PokerHandRank.FLUSH]: "Flush",
  [PokerHandRank.FULL_HOUSE]: "Full House",
  [PokerHandRank.FOUR_OF_A_KIND]: "Four of a Kind",
  [PokerHandRank.STRAIGHT_FLUSH]: "Straight Flush",
  [PokerHandRank.ROYAL_FLUSH]: "Royal Flush",
};

function real(cards: readonly Card[]): Card[] {
  return cards.filter((card) => card.rank !== Rank.JOKER && card.suit !== "JOKER");
}

function valuesDesc(cards: readonly Card[]): number[] {
  return cards.map((c) => c.value).sort((a, b) => b - a);
}

/** Highest card of a straight, or 0. Handles the A-2-3-4-5 wheel. */
export function straightHigh(values: readonly number[]): number {
  const unique = [...new Set(values)].sort((a, b) => b - a);
  if (unique.length < 5) return 0;
  for (let i = 0; i <= unique.length - 5; i++) {
    const window = unique.slice(i, i + 5);
    if (window.every((v, idx) => idx === 0 || v === window[idx - 1] - 1)) {
      return window[0];
    }
  }
  // Wheel: A,5,4,3,2
  if ([14, 5, 4, 3, 2].every((v) => unique.includes(v))) return 5;
  return 0;
}

function countByValue(cards: readonly Card[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const card of cards) counts.set(card.value, (counts.get(card.value) ?? 0) + 1);
  return counts;
}

function groupsOfSize(counts: Map<number, number>, size: number): number[] {
  return [...counts.entries()]
    .filter(([, n]) => n === size)
    .map(([value]) => value)
    .sort((a, b) => b - a);
}

/** Pick one card per requested value, preferring the highest suit for ties. */
function pickCards(cards: readonly Card[], values: readonly number[]): Card[] {
  const pool = [...cards];
  const picked: Card[] = [];
  const suitOrder: Record<string, number> = { S: 3, H: 2, D: 1, C: 0 };
  for (const value of values) {
    const idx = pool.findIndex((c) => c.value === value);
    if (idx >= 0) {
      const matches = pool.filter((c) => c.value === value);
      matches.sort((a, b) => (suitOrder[b.suit] ?? 0) - (suitOrder[a.suit] ?? 0));
      picked.push(matches[0]);
      pool.splice(pool.indexOf(matches[0]), 1);
    }
  }
  return picked;
}

/** Evaluate exactly five cards. */
export function evaluateFive(input: readonly Card[]): PokerEvaluation {
  const cards = real(input);
  if (cards.length !== 5) {
    throw new Error(`evaluateFive expects 5 cards, received ${cards.length}`);
  }

  const values = valuesDesc(cards);
  const counts = countByValue(cards);
  const flush = cards.every((c) => c.suit === cards[0].suit);
  const straight = straightHigh(values);
  const quads = groupsOfSize(counts, 4);
  const trips = groupsOfSize(counts, 3);
  const pairs = groupsOfSize(counts, 2);

  let rank: PokerHandRank;
  let tiebreak: number[];
  let best: Card[];

  if (flush && straight) {
    rank = straight === 14 ? PokerHandRank.ROYAL_FLUSH : PokerHandRank.STRAIGHT_FLUSH;
    tiebreak = [straight];
    best = straight === 5 ? pickCards(cards, [14, 5, 4, 3, 2]) : pickCards(cards, [straight, straight - 1, straight - 2, straight - 3, straight - 4]);
  } else if (quads.length) {
    rank = PokerHandRank.FOUR_OF_A_KIND;
    const kicker = values.find((v) => v !== quads[0])!;
    tiebreak = [quads[0], kicker];
    best = pickCards(cards, [quads[0], quads[0], quads[0], quads[0], kicker]);
  } else if (trips.length && pairs.length) {
    rank = PokerHandRank.FULL_HOUSE;
    tiebreak = [trips[0], pairs[0]];
    best = pickCards(cards, [trips[0], trips[0], trips[0], pairs[0], pairs[0]]);
  } else if (flush) {
    rank = PokerHandRank.FLUSH;
    tiebreak = values;
    best = [...cards].sort((a, b) => b.value - a.value);
  } else if (straight) {
    rank = PokerHandRank.STRAIGHT;
    tiebreak = [straight];
    best = straight === 5 ? pickCards(cards, [14, 5, 4, 3, 2]) : pickCards(cards, [straight, straight - 1, straight - 2, straight - 3, straight - 4]);
  } else if (trips.length) {
    rank = PokerHandRank.THREE_OF_A_KIND;
    const kickers = values.filter((v) => v !== trips[0]).slice(0, 2);
    tiebreak = [trips[0], ...kickers];
    best = pickCards(cards, [trips[0], trips[0], trips[0], ...kickers]);
  } else if (pairs.length >= 2) {
    rank = PokerHandRank.TWO_PAIR;
    const [high, low] = pairs;
    const kicker = values.find((v) => v !== high && v !== low)!;
    tiebreak = [high, low, kicker];
    best = pickCards(cards, [high, high, low, low, kicker]);
  } else if (pairs.length === 1) {
    rank = PokerHandRank.ONE_PAIR;
    const kickers = values.filter((v) => v !== pairs[0]).slice(0, 3);
    tiebreak = [pairs[0], ...kickers];
    best = pickCards(cards, [pairs[0], pairs[0], ...kickers]);
  } else {
    rank = PokerHandRank.HIGH_CARD;
    tiebreak = values;
    best = [...cards].sort((a, b) => b.value - a.value);
  }

  return { rank, category: CATEGORY_LABEL[rank], label: CATEGORY_LABEL[rank], tiebreak, best };
}

/** Compare two evaluations: positive if a wins, negative if b wins, 0 for a tie. */
export function comparePokerHands(a: PokerEvaluation, b: PokerEvaluation): number {
  if (a.rank !== b.rank) return a.rank - b.rank;
  const length = Math.max(a.tiebreak.length, b.tiebreak.length);
  for (let i = 0; i < length; i++) {
    const diff = (a.tiebreak[i] ?? 0) - (b.tiebreak[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function combinations<T>(items: readonly T[], size: number): T[][] {
  const result: T[][] = [];
  const combine = (start: number, picked: T[]) => {
    if (picked.length === size) {
      result.push([...picked]);
      return;
    }
    for (let i = start; i <= items.length - (size - picked.length); i++) {
      picked.push(items[i]);
      combine(i + 1, picked);
      picked.pop();
    }
  };
  combine(0, []);
  return result;
}

/** Best five-card hand out of any 5–7 cards (Texas Hold'em showdown). */
export function evaluateHand(input: readonly Card[]): PokerEvaluation {
  const cards = real(input);
  if (cards.length < 5) {
    throw new Error(`evaluateHand needs at least 5 cards, received ${cards.length}`);
  }
  if (cards.length === 5) return evaluateFive(cards);

  let bestEval: PokerEvaluation | undefined;
  for (const combo of combinations(cards, 5)) {
    const candidate = evaluateFive(combo);
    if (!bestEval || comparePokerHands(candidate, bestEval) > 0) bestEval = candidate;
  }
  return bestEval!;
}

// ---------------------------------------------------------------------------
// Teen Patti (3-card) evaluation — reuses the same card primitives.
// ---------------------------------------------------------------------------

export enum ThreeCardRank {
  HIGH_CARD = 1,
  PAIR = 2,
  COLOR = 3,
  SEQUENCE = 4,
  PURE_SEQUENCE = 5,
  TRAIL = 6,
}

const THREE_LABEL: Record<ThreeCardRank, string> = {
  [ThreeCardRank.HIGH_CARD]: "High Card",
  [ThreeCardRank.PAIR]: "Pair",
  [ThreeCardRank.COLOR]: "Color",
  [ThreeCardRank.SEQUENCE]: "Sequence",
  [ThreeCardRank.PURE_SEQUENCE]: "Pure Sequence",
  [ThreeCardRank.TRAIL]: "Trail",
};

export interface ThreeCardEvaluation {
  rank: ThreeCardRank;
  label: string;
  tiebreak: number[];
  best: Card[];
}

/** Teen Patti hand strength: Trail > Pure Sequence > Sequence > Color > Pair > High Card. */
export function evaluateThreeCard(input: readonly Card[]): ThreeCardEvaluation {
  const cards = real(input);
  if (cards.length !== 3) throw new Error("evaluateThreeCard expects exactly 3 cards");
  const values = valuesDesc(cards);
  const flush = cards.every((c) => c.suit === cards[0].suit);
  const high = values[0] - values[1] === 1 && values[1] - values[2] === 1 ? values[0] : 0;
  const wheel = values[0] === 14 && values[1] === 3 && values[2] === 2 ? 3 : 0;
  const straightHighValue = high || wheel;

  if (values[0] === values[1] && values[1] === values[2]) {
    return { rank: ThreeCardRank.TRAIL, label: THREE_LABEL[ThreeCardRank.TRAIL], tiebreak: [values[0]], best: cards };
  }
  if (straightHighValue && flush) {
    return { rank: ThreeCardRank.PURE_SEQUENCE, label: THREE_LABEL[ThreeCardRank.PURE_SEQUENCE], tiebreak: [straightHighValue], best: cards };
  }
  if (straightHighValue) {
    return { rank: ThreeCardRank.SEQUENCE, label: THREE_LABEL[ThreeCardRank.SEQUENCE], tiebreak: [straightHighValue], best: cards };
  }
  if (flush) {
    return { rank: ThreeCardRank.COLOR, label: THREE_LABEL[ThreeCardRank.COLOR], tiebreak: values, best: cards };
  }
  if (values[0] === values[1] || values[1] === values[2]) {
    const pairValue = values[0] === values[1] ? values[0] : values[1];
    return { rank: ThreeCardRank.PAIR, label: THREE_LABEL[ThreeCardRank.PAIR], tiebreak: [pairValue, ...values.filter((v) => v !== pairValue)], best: cards };
  }
  return { rank: ThreeCardRank.HIGH_CARD, label: THREE_LABEL[ThreeCardRank.HIGH_CARD], tiebreak: values, best: cards };
}

export function compareThreeCard(a: ThreeCardEvaluation, b: ThreeCardEvaluation): number {
  if (a.rank !== b.rank) return a.rank - b.rank;
  for (let i = 0; i < Math.max(a.tiebreak.length, b.tiebreak.length); i++) {
    const diff = (a.tiebreak[i] ?? 0) - (b.tiebreak[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/** Stable identity for a 5-card best hand, useful for splitting pots deterministically. */
export function evaluationKey(evaluation: PokerEvaluation): string {
  return `${evaluation.rank}:${evaluation.tiebreak.join(",")}:${evaluation.best.map(cardKey).join("|")}`;
}
