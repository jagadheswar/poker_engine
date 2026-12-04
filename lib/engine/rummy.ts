import { Card, Rank, Suit, cardKey } from "./types";

export type MeldType = "pure-sequence" | "impure-sequence" | "set" | "invalid";

export interface MeldResult {
  valid: boolean;
  type: MeldType;
  cards: Card[];
  reason?: string;
}

export interface DeclarationResult {
  valid: boolean;
  reason?: string;
  melds: MeldResult[];
}

export function isWild(card: Card, wildCards: readonly Card[] = []): boolean {
  return card.rank === Rank.JOKER || card.suit === Suit.Joker || wildCards.some((w) => cardKey(w) === cardKey(card));
}

/** Evaluate a group of 3+ cards as a sequence or set, considering wild cards. */
export function validateMeld(input: readonly Card[], wildCards: readonly Card[] = []): MeldResult {
  const cards = [...input];
  if (cards.length < 3) {
    return { valid: false, type: "invalid", cards, reason: "A meld needs at least 3 cards" };
  }

  const wilds = cards.filter((c) => isWild(c, wildCards));
  const naturals = cards.filter((c) => !isWild(c, wildCards));
  if (!naturals.length) {
    return { valid: false, type: "invalid", cards, reason: "A meld needs at least one real card" };
  }

  // --- Set: same rank, different suits (wilds may stand in for missing suits). ---
  const distinctRanks = new Set(naturals.map((c) => c.rank));
  const distinctSuits = new Set(naturals.map((c) => c.suit));
  if (distinctRanks.size === 1 && distinctSuits.size === naturals.length) {
    // A set may include wild cards standing in for missing suits.
    return { valid: true, type: "set", cards };
  }

  // --- Sequence: consecutive cards of one suit; wilds fill gaps. ---
  if (new Set(naturals.map((c) => c.suit)).size !== 1) {
    return { valid: false, type: "invalid", cards, reason: "Sequences must share one suit" };
  }
  const values = naturals.map((c) => c.value).sort((a, b) => b - a);
  if (new Set(values).size !== values.length) {
    return { valid: false, type: "invalid", cards, reason: "Duplicate rank in sequence" };
  }

  const highAce = sequenceFits(values, wilds.length, false);
  const lowAce = values.includes(14) && sequenceFits(values, wilds.length, true);
  if (!highAce && !lowAce) {
    return {
      valid: false,
      type: "invalid",
      cards,
      reason: wilds.length ? "Cards cannot form a sequence with the available jokers" : "Cards are not consecutive",
    };
  }
  return {
    valid: true,
    type: wilds.length ? "impure-sequence" : "pure-sequence",
    cards,
  };
}

function sequenceFits(values: number[], wildCount: number, aceLow: boolean): boolean {
  const adjusted = values.map((v) => (aceLow && v === 14 ? 1 : v)).sort((a, b) => b - a);
  const span = adjusted[0] - adjusted[adjusted.length - 1] + 1;
  if (span > 14) return false;
  const missing = span - adjusted.length;
  return missing <= wildCount && missing >= 0;
}

/** True when a group is a pure (joker-free) sequence. */
export function isPureSequence(cards: readonly Card[], wildCards: readonly Card[] = []): boolean {
  return validateMeld(cards, wildCards).type === "pure-sequence";
}

function sameMultiset(a: readonly Card[], b: readonly Card[]): boolean {
  if (a.length !== b.length) return false;
  const counts = new Map<string, number>();
  for (const card of a) counts.set(cardKey(card), (counts.get(cardKey(card)) ?? 0) + 1);
  for (const card of b) {
    const count = counts.get(cardKey(card)) ?? 0;
    if (count === 0) return false;
    counts.set(cardKey(card), count - 1);
  }
  return true;
}

/**
 * Indian Rummy declaration: all 13 cards must be covered by valid melds,
 * with at least two sequences, one of them pure.
 */
export function canDeclare(
  allCards: readonly Card[],
  melds: readonly (readonly Card[])[],
  wildCards: readonly Card[] = [],
): DeclarationResult {
  const evaluated = melds.map((meld) => validateMeld(meld, wildCards));
  const invalid = evaluated.find((meld) => !meld.valid);
  if (invalid) {
    return { valid: false, reason: invalid.reason ?? "Invalid meld", melds: evaluated };
  }
  const used = evaluated.flatMap((meld) => meld.cards);
  if (!sameMultiset(used, allCards)) {
    return { valid: false, reason: "Every card in your hand must appear in exactly one meld", melds: evaluated };
  }
  const sequences = evaluated.filter((m) => m.type === "pure-sequence" || m.type === "impure-sequence");
  if (sequences.length < 2) {
    return { valid: false, reason: "You need at least two sequences", melds: evaluated };
  }
  if (!evaluated.some((m) => m.type === "pure-sequence")) {
    return { valid: false, reason: "At least one sequence must be pure (no joker)", melds: evaluated };
  }
  return { valid: true, melds: evaluated };
}

function indexCombinations(total: number, size: number): number[][] {
  const result: number[][] = [];
  const walk = (start: number, picked: number[]) => {
    if (picked.length === size) {
      result.push([...picked]);
      return;
    }
    for (let i = start; i <= total - (size - picked.length); i++) {
      picked.push(i);
      walk(i + 1, picked);
      picked.pop();
    }
  };
  walk(0, []);
  return result;
}

/** Find a full, valid grouping for a 13-card hand (used for hints and bots). */
export function findDeclaration(
  cards: readonly Card[],
  wildCards: readonly Card[] = [],
): Card[][] | undefined {
  const all = [...cards];
  const byMask = new Map<number, Card[][]>();
  for (let size = 3; size <= 5; size++) {
    for (const indices of indexCombinations(all.length, size)) {
      const combo = indices.map((i) => all[i]);
      if (!validateMeld(combo, wildCards).valid) continue;
      const mask = indices.reduce((acc, i) => acc | (1 << i), 0);
      const list = byMask.get(mask) ?? [];
      list.push(combo);
      byMask.set(mask, list);
    }
  }
  const target = (1 << all.length) - 1;

  const search = (covered: number, chosen: Card[][]): Card[][] | undefined => {
    if (covered === target) {
      const result = canDeclare(all, chosen, wildCards);
      return result.valid ? chosen : undefined;
    }
    const firstFree = all.findIndex((_, i) => !(covered & (1 << i)));
    for (const [mask, melds] of byMask) {
      if ((mask & (1 << firstFree)) === 0 || (mask & covered) !== 0) continue;
      for (const meld of melds) {
        const found = search(covered | mask, [...chosen, meld]);
        if (found) return found;
      }
    }
    return undefined;
  };
  return search(0, []);
}
