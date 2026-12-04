export interface GameMeta {
  slug: string;
  name: string;
  short: string;
  description: string;
  icon: string;
  accent: string;
  ring: string;
  minPlayers: number;
  maxPlayers: number;
  available: boolean;
  rules: string[];
}

export const GAMES: Record<string, GameMeta> = {
  blackjack: {
    slug: "blackjack",
    name: "Blackjack",
    short: "Beat the dealer to 21",
    description:
      "A six-deck shoe, a dealer who stands on every 17, and the classic 3:2 payout for a natural. Double down and split when the odds turn your way.",
    icon: "spade",
    accent: "from-emerald-500/25 to-transparent",
    ring: "group-hover:border-emerald-400/50",
    minPlayers: 1,
    maxPlayers: 4,
    available: true,
    rules: ["Aces count as 1 or 11", "Dealer stands on 17", "Blackjack pays 3:2", "Double, split and hit available"],
  },
  poker: {
    slug: "poker",
    name: "Texas Hold'em",
    short: "Two hole cards, five community",
    description:
      "Post the blinds, play every street from pre-flop to river, and let the evaluator pick the best five of seven cards at showdown. Side pots included.",
    icon: "heart",
    accent: "from-rose-500/25 to-transparent",
    ring: "group-hover:border-rose-400/50",
    minPlayers: 2,
    maxPlayers: 6,
    available: true,
    rules: ["Small & big blinds", "Flop, turn and river", "Bet, raise, call, fold", "Side pots & 3:2-free showdowns"],
  },
  rummy: {
    slug: "rummy",
    name: "Indian Rummy",
    short: "13 cards, one declaration",
    description:
      "Draw, discard and arrange 13 cards into sets and sequences. A joker wild can fill a gap, but you still need a pure sequence to declare.",
    icon: "diamond",
    accent: "from-amber-500/25 to-transparent",
    ring: "group-hover:border-amber-400/50",
    minPlayers: 2,
    maxPlayers: 4,
    available: true,
    rules: ["13 cards per player", "Sets and 3+ card sequences", "Joker acts as a wild", "Need two sequences, one pure"],
  },
  gin: {
    slug: "gin",
    name: "Gin Rummy",
    short: "Knock and lay off",
    description: "Ten-card hands, knock when your deadwood is low, and lay off onto opponent melds.",
    icon: "club",
    accent: "from-sky-500/15 to-transparent",
    ring: "",
    minPlayers: 2,
    maxPlayers: 2,
    available: false,
    rules: ["Coming soon"],
  },
  teenpatti: {
    slug: "teenpatti",
    name: "Teen Patti",
    short: "Three-card showdown",
    description: "Trails, pure sequences, colours and pairs — evaluated by the same engine.",
    icon: "crown",
    accent: "from-violet-500/15 to-transparent",
    ring: "",
    minPlayers: 2,
    maxPlayers: 6,
    available: false,
    rules: ["Coming soon"],
  },
};

export const GAME_LIST = Object.values(GAMES);
