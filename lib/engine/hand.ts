import { Card, Rank, RANK_VALUE, SUIT_SYMBOL, cardKey } from "./types";

export type SortBy = "rank" | "suit";

/** An ordered collection of cards held by one player. */
export class Hand {
  private cards: Card[];

  constructor(cards: Card[] = []) {
    this.cards = [...cards];
  }

  get size(): number {
    return this.cards.length;
  }

  getCards(): readonly Card[] {
    return this.cards;
  }

  add(card: Card | Card[]): this {
    this.cards.push(...(Array.isArray(card) ? card : [card]));
    return this;
  }

  /** Remove by exact card identity, by index, or by a predicate. Returns the removed card. */
  remove(target: Card | number | ((card: Card) => boolean)): Card | undefined {
    const index =
      typeof target === "number"
        ? target
        : typeof target === "function"
          ? this.cards.findIndex(target)
          : this.cards.findIndex((card) => cardKey(card) === cardKey(target));
    if (index < 0 || index >= this.cards.length) return undefined;
    return this.cards.splice(index, 1)[0];
  }

  contains(card: Card): boolean {
    return this.cards.some((c) => cardKey(c) === cardKey(card));
  }

  clear(): this {
    this.cards = [];
    return this;
  }

  /** Sort descending by rank (ties broken by suit) or group by suit. */
  sort(by: SortBy = "rank"): this {
    if (by === "rank") {
      this.cards.sort((a, b) => b.value - a.value || a.suit.localeCompare(b.suit));
    } else {
      this.cards.sort(
        (a, b) => a.suit.localeCompare(b.suit) || b.value - a.value,
      );
    }
    return this;
  }

  clone(): Hand {
    return new Hand([...this.cards]);
  }

  toString(): string {
    return this.cards.map((card) => card.label).join(" ");
  }

  [Symbol.iterator](): Iterator<Card> {
    return this.cards[Symbol.iterator]();
  }
}

/** Group cards by rank value (descending) — handy for meld and evaluator helpers. */
export function groupByRank(cards: readonly Card[]): Map<number, Card[]> {
  const groups = new Map<number, Card[]>();
  for (const card of cards) {
    const key = card.rank === Rank.JOKER ? 0 : RANK_VALUE[card.rank];
    const group = groups.get(key);
    if (group) group.push(card);
    else groups.set(key, [card]);
  }
  return new Map([...groups.entries()].sort((a, b) => b[0] - a[0]));
}

/** Group cards by suit — handy for flush and sequence checks. */
export function groupBySuit(cards: readonly Card[]): Map<string, Card[]> {
  const groups = new Map<string, Card[]>();
  for (const card of cards) {
    const group = groups.get(card.suit);
    if (group) group.push(card);
    else groups.set(card.suit, [card]);
  }
  return groups;
}

export function describeCards(cards: readonly Card[]): string {
  return cards.map((card) => `${card.rank}${SUIT_SYMBOL[card.suit]}`).join(" ");
}
