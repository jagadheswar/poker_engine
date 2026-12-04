/**
 * ShuffleX core card types.
 * Pure data definitions — no UI, no framework, no side effects.
 */

export enum Suit {
  Spades = "S",
  Hearts = "H",
  Diamonds = "D",
  Clubs = "C",
  /** Only present when a deck is created with jokers. */
  Joker = "JOKER",
}

export enum Rank {
  TWO = "2",
  THREE = "3",
  FOUR = "4",
  FIVE = "5",
  SIX = "6",
  SEVEN = "7",
  EIGHT = "8",
  NINE = "9",
  TEN = "10",
  JACK = "J",
  QUEEN = "Q",
  KING = "K",
  ACE = "A",
  /** Only present when a deck is created with jokers. */
  JOKER = "JOKER",
}

export interface Card {
  readonly suit: Suit;
  readonly rank: Rank;
  /** Blackjack / poker ordering value: 2..10, J=11, Q=12, K=13, A=14, Joker=0. */
  readonly value: number;
  /** Human-readable label, e.g. "A♠". */
  readonly label: string;
}

export type Rng = () => number;

export const SUITS: readonly Suit[] = [Suit.Spades, Suit.Hearts, Suit.Diamonds, Suit.Clubs];
export const RANKS: readonly Rank[] = [
  Rank.TWO,
  Rank.THREE,
  Rank.FOUR,
  Rank.FIVE,
  Rank.SIX,
  Rank.SEVEN,
  Rank.EIGHT,
  Rank.NINE,
  Rank.TEN,
  Rank.JACK,
  Rank.QUEEN,
  Rank.KING,
  Rank.ACE,
];

export const SUIT_SYMBOL: Record<Suit, string> = {
  [Suit.Spades]: "♠",
  [Suit.Hearts]: "♥",
  [Suit.Diamonds]: "♦",
  [Suit.Clubs]: "♣",
  [Suit.Joker]: "🃏",
};

export const SUIT_NAME: Record<Suit, string> = {
  [Suit.Spades]: "Spades",
  [Suit.Hearts]: "Hearts",
  [Suit.Diamonds]: "Diamonds",
  [Suit.Clubs]: "Clubs",
  [Suit.Joker]: "Joker",
};

export const RANK_VALUE: Record<Rank, number> = {
  [Rank.TWO]: 2,
  [Rank.THREE]: 3,
  [Rank.FOUR]: 4,
  [Rank.FIVE]: 5,
  [Rank.SIX]: 6,
  [Rank.SEVEN]: 7,
  [Rank.EIGHT]: 8,
  [Rank.NINE]: 9,
  [Rank.TEN]: 10,
  [Rank.JACK]: 11,
  [Rank.QUEEN]: 12,
  [Rank.KING]: 13,
  [Rank.ACE]: 14,
  [Rank.JOKER]: 0,
};

export function makeCard(suit: Suit, rank: Rank): Card {
  return {
    suit,
    rank,
    value: rank === Rank.JOKER ? 0 : RANK_VALUE[rank],
    label: `${rank}${SUIT_SYMBOL[suit]}`,
  };
}

export function isRed(card: Card): boolean {
  return card.suit === Suit.Hearts || card.suit === Suit.Diamonds || card.suit === Suit.Joker;
}

export function isJoker(card: Card): boolean {
  return card.rank === Rank.JOKER || card.suit === Suit.Joker;
}

export function cardKey(card: Card): string {
  return `${card.rank}-${card.suit}`;
}

/** Parse compact card notation such as "AS", "10h", "Q♠" or "JOKER". */
export function cardFromString(input: string): Card {
  const text = input.trim().replace(/\s+/g, "");
  if (/^joker$/i.test(text)) return makeCard(Suit.Joker, Rank.JOKER);

  const suitSymbol = [...text].find((ch) => "♠♥♦♣".includes(ch));
  const rankPart = suitSymbol ? text.replace(suitSymbol, "") : text.slice(0, -1);
  const suitPart = suitSymbol ?? text.slice(-1);

  const suitMap: Record<string, Suit> = {
    S: Suit.Spades,
    H: Suit.Hearts,
    D: Suit.Diamonds,
    C: Suit.Clubs,
    "♠": Suit.Spades,
    "♥": Suit.Hearts,
    "♦": Suit.Diamonds,
    "♣": Suit.Clubs,
  };
  const suit = suitMap[suitPart.toUpperCase()] ?? suitMap[suitPart];

  const rankMap: Record<string, Rank> = {
    TWO: Rank.TWO,
    THREE: Rank.THREE,
    FOUR: Rank.FOUR,
    FIVE: Rank.FIVE,
    SIX: Rank.SIX,
    SEVEN: Rank.SEVEN,
    EIGHT: Rank.EIGHT,
    NINE: Rank.NINE,
    TEN: Rank.TEN,
    JACK: Rank.JACK,
    QUEEN: Rank.QUEEN,
    KING: Rank.KING,
    ACE: Rank.ACE,
  };
  for (const r of RANKS) rankMap[r] = r;
  const rank = rankMap[rankPart.toUpperCase()] ?? rankMap[rankPart];
  if (!suit || !rank) {
    throw new Error(`Invalid card notation: "${input}"`);
  }
  return makeCard(suit, rank);
}
