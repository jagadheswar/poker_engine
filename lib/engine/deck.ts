import {
  Card,
  makeCard,
  RANKS,
  Rng,
  SUITS,
  Suit,
  Rank,
} from "./types";

/** Deterministic Fisher-Yates shuffle. Supply an rng to make games reproducible in tests. */
export function shuffleArray<T>(items: readonly T[], rng: Rng = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export interface DeckOptions {
  /** Add two jokers (default false). */
  jokers?: boolean;
  /** Injectable random function for deterministic tests. */
  rng?: Rng;
  /** Number of 52-card decks combined into one shoe (default 1). */
  decks?: number;
}

export class Deck {
  protected cards: Card[] = [];
  protected rng: Rng;
  protected readonly withJokers: boolean;
  protected readonly deckCount: number;
  protected discarded: Card[] = [];

  constructor(options: DeckOptions = {}) {
    this.rng = options.rng ?? Math.random;
    this.withJokers = options.jokers ?? false;
    this.deckCount = Math.max(1, options.decks ?? 1);
    this.reset();
  }

  /** Rebuild a fresh ordered deck (optionally with jokers) and clear the discard pile. */
  reset(): this {
    const oneDeck: Card[] = [];
    for (const suit of SUITS) {
      for (const rank of RANKS) oneDeck.push(makeCard(suit, rank));
    }
    if (this.withJokers) {
      oneDeck.push(makeCard(Suit.Joker, Rank.JOKER), makeCard(Suit.Joker, Rank.JOKER));
    }
    const all: Card[] = [];
    for (let i = 0; i < this.deckCount; i++) all.push(...oneDeck);
    this.cards = all;
    this.discarded = [];
    return this;
  }

  shuffle(): this {
    this.cards = shuffleArray(this.cards, this.rng);
    return this;
  }

  /** Draw and remove the top card. Returns undefined when the deck is exhausted. */
  draw(): Card | undefined {
    return this.cards.pop();
  }

  /** Draw n cards from the top. Returns fewer cards if the deck runs out. */
  deal(n: number): Card[] {
    if (n <= 0) return [];
    const dealt: Card[] = [];
    for (let i = 0; i < n; i++) {
      const card = this.draw();
      if (!card) break;
      dealt.push(card);
    }
    return dealt;
  }

  /** Return cards to the discard pile (e.g. after a rummy discard). */
  discard(...cards: Card[]): this {
    this.discarded.push(...cards);
    return this;
  }

  getDiscardPile(): readonly Card[] {
    return this.discarded;
  }

  /** Put discarded cards back into the draw pile and reshuffle. */
  recycleDiscards(): this {
    this.cards.push(...this.discarded);
    this.discarded = [];
    return this.shuffle();
  }

  /** Add a card back to the deck (e.g. returned by a player). */
  returnCard(card: Card): this {
    this.cards.push(card);
    return this;
  }

  get size(): number {
    return this.cards.length;
  }

  remaining(): number {
    return this.cards.length;
  }

  isEmpty(): boolean {
    return this.cards.length === 0;
  }

  peek(): Card | undefined {
    return this.cards[this.cards.length - 1];
  }

  getCards(): readonly Card[] {
    return this.cards;
  }
}

/** A multi-deck shoe used by casino Blackjack. */
export class Shoe extends Deck {
  constructor(decks = 6, options: Omit<DeckOptions, "decks"> = {}) {
    super({ ...options, decks });
  }

  /** Casinos typically burn the first card of a freshly shuffled shoe. */
  burn(): Card | undefined {
    return this.draw();
  }

  /** Reshuffle when fewer than `threshold` cards remain. */
  needsReshuffle(threshold = this.deckCount * 52 * 0.25): boolean {
    return this.cards.length < threshold;
  }
}
