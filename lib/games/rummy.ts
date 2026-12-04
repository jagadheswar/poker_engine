/**
 * Indian Rummy (13-card) state machine for ShuffleX.
 *
 * Wild-joker convention: the engine's `isWild` only recognises printed Joker
 * cards, but this game uses the standard Indian Rummy rule where the card
 * turned up at deal time makes every card of that rank wild. We keep a small
 * local helper (`cardsOfWildRank`) and always pass that explicit `wildCards`
 * array to the engine validators (`validateMeld`, `canDeclare`,
 * `findDeclaration`), so engine and game agree on what is wild.
 *
 * Every exported function is pure: inputs are never mutated and all state is
 * plain JSON-serialisable data (no class instances). Cards are drawn from the
 * END of `deck` / `discardPile` using array pops.
 */

import {
  Card,
  Rank,
  RANKS,
  SUITS,
  Suit,
  canDeclare,
  cardKey,
  findDeclaration,
  makeCard,
  shuffleArray,
  validateMeld,
} from "@/lib/engine";

export type RummyPhase = "draw" | "discard" | "declared" | "finished";

export interface RummyPlayer {
  id: string;
  name: string;
  isBot: boolean;
  cards: Card[];
  melds: Card[][];
  drawnCard?: Card;
  declared: boolean;
  dropped: boolean;
}

export interface RummyState {
  game: "rummy";
  phase: RummyPhase;
  players: RummyPlayer[];
  deck: Card[];
  discardPile: Card[];
  currentPlayerIndex: number;
  wildCard: Card;
  message: string;
  round: number;
  winnerId?: string;
  lastAction?: string;
}

export interface RummyOptions {
  players: { id: string; name: string; isBot?: boolean }[];
  rng?: () => number;
  wildCard?: Card;
}

/** All four suits of the active wild rank — the explicit wild list the engine expects. */
function cardsOfWildRank(wildCard: Card): Card[] {
  if (!wildCard || wildCard.rank === Rank.JOKER || wildCard.suit === Suit.Joker) {
    // Printed Jokers are already treated as wild by the engine itself.
    return [];
  }
  return SUITS.map((suit) => makeCard(suit, wildCard.rank));
}

function cloneState(state: RummyState): RummyState {
  return {
    ...state,
    wildCard: { ...state.wildCard },
    deck: [...state.deck],
    discardPile: [...state.discardPile],
    players: state.players.map((player) => ({
      ...player,
      cards: [...player.cards],
      melds: player.melds.map((meld) => [...meld]),
      drawnCard: player.drawnCard ? { ...player.drawnCard } : undefined,
    })),
  };
}

function requirePlayer(state: RummyState, playerId: string): RummyPlayer {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) {
    throw new Error(`Player "${playerId}" is not part of this rummy game`);
  }
  return player;
}

function requirePhase(state: RummyState, phase: RummyPhase, action: string): void {
  if (state.phase !== phase) {
    throw new Error(
      `Cannot ${action} while the rummy game is in '${state.phase}' phase (expected '${phase}')`,
    );
  }
}

function requireTurn(state: RummyState, playerId: string): RummyPlayer {
  const player = requirePlayer(state, playerId);
  const current = state.players[state.currentPlayerIndex];
  if (!current || current.id !== playerId) {
    throw new Error(
      `It is not ${playerId}'s turn; it is ${current ? current.id : "no one"}'s turn`,
    );
  }
  return player;
}

function buildOrderedDeck(): Card[] {
  const cards: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) cards.push(makeCard(suit, rank));
  }
  return cards;
}

/** Create a new, undealt game. The wild card is the top card and is removed from the deck. */
export function createRummyGame(options: RummyOptions): RummyState {
  if (!options || !Array.isArray(options.players) || options.players.length === 0) {
    throw new Error("Rummy needs at least one player");
  }
  const seen = new Set<string>();
  const players: RummyPlayer[] = options.players.map((p) => {
    if (!p || !p.id || !p.name) {
      throw new Error("Every rummy player needs an id and a name");
    }
    if (seen.has(p.id)) {
      throw new Error(`Duplicate rummy player id: ${p.id}`);
    }
    seen.add(p.id);
    return {
      id: p.id,
      name: p.name,
      isBot: p.isBot ?? false,
      cards: [],
      melds: [],
      declared: false,
      dropped: false,
    };
  });

  const deck = shuffleArray(buildOrderedDeck(), options.rng);
  let wildCard: Card;
  if (options.wildCard) {
    wildCard = { ...options.wildCard };
    const index = deck.findIndex((card) => cardKey(card) === cardKey(wildCard));
    if (index >= 0) deck.splice(index, 1);
  } else {
    const top = deck.pop();
    if (!top) throw new Error("Could not choose a wild card from an empty deck");
    wildCard = top;
  }

  return {
    game: "rummy",
    phase: "draw",
    players,
    deck,
    discardPile: [],
    currentPlayerIndex: 0,
    wildCard,
    message: "Rummy game created. Deal to begin play.",
    round: 0,
  };
}

/** Deal 13 cards to each player and turn one card face up to start the discard pile. */
export function startRummyGame(state: RummyState): RummyState {
  requirePhase(state, "draw", "deal cards");
  if (state.players.some((p) => p.cards.length > 0 || p.melds.length > 0)) {
    throw new Error("Cards have already been dealt in this rummy game");
  }
  const needed = state.players.length * 13 + 1;
  if (state.deck.length < needed) {
    throw new Error(
      `Not enough cards to deal: need ${needed}, have ${state.deck.length}`,
    );
  }
  const next = cloneState(state);
  for (const player of next.players) {
    player.cards = next.deck.splice(-13);
  }
  const firstDiscard = next.deck.pop();
  if (!firstDiscard) throw new Error("Could not start the discard pile: deck is empty");
  next.discardPile = [firstDiscard];
  next.currentPlayerIndex = 0;
  next.phase = "draw";
  next.message = "Cards dealt. Draw a card to start your turn.";
  next.lastAction = "start";
  return next;
}

/** Draw the top card of the deck (the end of the array). */
export function drawFromDeck(state: RummyState, playerId: string): RummyState {
  requirePhase(state, "draw", "draw from the deck");
  const player = requireTurn(state, playerId);
  if (state.deck.length === 0) throw new Error("The draw pile is empty");
  if (player.drawnCard) throw new Error(`${playerId} has already drawn a card this turn`);

  const next = cloneState(state);
  const card = next.deck[next.deck.length - 1];
  next.deck.pop();
  const nextPlayer = next.players.find((p) => p.id === playerId)!;
  nextPlayer.cards.push({ ...card });
  nextPlayer.drawnCard = { ...card };
  next.phase = "discard";
  next.message = `${player.name} drew from the deck.`;
  next.lastAction = "draw-deck";
  return next;
}

/** Draw the top card of the discard pile (the end of the array). */
export function drawFromDiscard(state: RummyState, playerId: string): RummyState {
  requirePhase(state, "draw", "draw from the discard pile");
  const player = requireTurn(state, playerId);
  if (state.discardPile.length === 0) throw new Error("The discard pile is empty");
  if (player.drawnCard) throw new Error(`${playerId} has already drawn a card this turn`);

  const next = cloneState(state);
  const card = next.discardPile[next.discardPile.length - 1];
  next.discardPile.pop();
  const nextPlayer = next.players.find((p) => p.id === playerId)!;
  nextPlayer.cards.push({ ...card });
  nextPlayer.drawnCard = { ...card };
  next.phase = "discard";
  next.message = `${player.name} drew from the discard pile.`;
  next.lastAction = "draw-discard";
  return next;
}

/** Discard one card from hand and pass the turn to the next player. */
export function discardRummyCard(state: RummyState, playerId: string, card: Card): RummyState {
  requirePhase(state, "discard", "discard a card");
  const player = requireTurn(state, playerId);
  if (!player.drawnCard) throw new Error(`${playerId} must draw a card before discarding`);
  const index = player.cards.findIndex((held) => cardKey(held) === cardKey(card));
  if (index < 0) {
    throw new Error(`Card ${card.label} is not in ${playerId}'s hand`);
  }

  const next = cloneState(state);
  const nextPlayer = next.players.find((p) => p.id === playerId)!;
  const discarded = nextPlayer.cards.splice(index, 1)[0];
  next.discardPile.push({ ...discarded });
  nextPlayer.drawnCard = undefined;
  next.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length;
  next.phase = "draw";
  next.message = `${player.name} discarded ${discarded.label}.`;
  next.lastAction = "discard";
  return next;
}

/** Lay a validated sequence or set on the table without ending the turn. */
export function addRummyMeld(
  state: RummyState,
  playerId: string,
  cards: Card[],
): RummyState {
  requirePhase(state, "discard", "form a meld");
  const player = requireTurn(state, playerId);
  if (!player.drawnCard) throw new Error(`${playerId} must draw a card before forming a meld`);
  if (!Array.isArray(cards) || cards.length < 3) {
    throw new Error("A rummy meld needs at least 3 cards");
  }

  const available = new Map<string, number>();
  for (const held of player.cards) {
    const key = cardKey(held);
    available.set(key, (available.get(key) ?? 0) + 1);
  }
  for (const card of cards) {
    const key = cardKey(card);
    if ((available.get(key) ?? 0) < 1) {
      throw new Error(`Card ${card.label} is not in ${playerId}'s hand`);
    }
    available.set(key, (available.get(key) ?? 0) - 1);
  }

  const result = validateMeld(cards, cardsOfWildRank(state.wildCard));
  if (!result.valid) {
    throw new Error(
      `Invalid meld: ${result.reason ?? "cards do not form a valid sequence or set"}`,
    );
  }

  const next = cloneState(state);
  const nextPlayer = next.players.find((p) => p.id === playerId)!;
  for (const card of cards) {
    const index = nextPlayer.cards.findIndex((held) => cardKey(held) === cardKey(card));
    if (index >= 0) nextPlayer.cards.splice(index, 1);
  }
  nextPlayer.melds.push(cards.map((card) => ({ ...card })));
  next.message = `${player.name} laid down a ${result.type}.`;
  next.lastAction = "meld";
  return next;
}

/**
 * Declare a win. Either the current melds already cover every held card, or a
 * complete 13-card grouping exists after dropping the drawn (14th) card — in
 * which case the drawn card is effectively the declaration discard.
 */
export function declareRummy(state: RummyState, playerId: string): RummyState {
  requirePhase(state, "discard", "declare rummy");
  const player = requireTurn(state, playerId);
  if (player.dropped) throw new Error(`${playerId} has dropped out and cannot declare`);

  const wildCards = cardsOfWildRank(state.wildCard);
  const allCards = [...player.cards, ...player.melds.flat()];
  if (
    player.drawnCard &&
    !allCards.some((card) => cardKey(card) === cardKey(player.drawnCard!))
  ) {
    allCards.push({ ...player.drawnCard });
  }

  const direct = canDeclare(allCards, player.melds, wildCards);
  let canWin = direct.valid;
  if (!canWin && allCards.length === 13 && findDeclaration(allCards, wildCards)) {
    canWin = true;
  }
  if (!canWin && allCards.length === 14) {
    // Try dropping the drawn card first, then any other single card.
    const keys = [...new Set(allCards.map(cardKey))];
    const drawnKey = player.drawnCard ? cardKey(player.drawnCard) : undefined;
    keys.sort((a, b) => (a === drawnKey ? -1 : b === drawnKey ? 1 : 0));
    for (const key of keys) {
      const index = allCards.findIndex((card) => cardKey(card) === key);
      const subset = [...allCards.slice(0, index), ...allCards.slice(index + 1)];
      if (subset.length === 13 && findDeclaration(subset, wildCards)) {
        canWin = true;
        break;
      }
    }
  }
  if (!canWin) {
    throw new Error(
      `Cannot declare rummy: ${direct.reason ?? "no valid 13-card grouping was found"}`,
    );
  }

  const next = cloneState(state);
  const nextPlayer = next.players.find((p) => p.id === playerId)!;
  nextPlayer.declared = true;
  nextPlayer.drawnCard = undefined;
  next.winnerId = playerId;
  next.phase = "finished";
  next.message = `${player.name} declared a valid rummy!`;
  next.lastAction = "declare";
  return next;
}

/** Actions available to the active player in the current phase. */
export function rummyLegalActions(state: RummyState, playerId: string): string[] {
  requirePlayer(state, playerId);
  switch (state.phase) {
    case "draw":
      return ["draw-deck", "draw-discard"];
    case "discard":
      return ["discard", "meld", "declare"];
    case "declared":
    case "finished":
      return [];
  }
}
