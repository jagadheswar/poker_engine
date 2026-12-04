/**
 * Blackjack game state machine for ShuffleX.
 *
 * Every function is pure: the input state is never mutated, and a fresh state
 * object is returned. The shoe is a plain `Card[]` drawn from the END with
 * `pop()`, so the whole state is JSON-serializable for Supabase Realtime.
 */

import {
  Card,
  Rng,
  RANKS,
  SUITS,
  blackjackPayout,
  canDouble,
  canSplit,
  dealerShouldHit,
  handValue,
  isBlackjack,
  makeCard,
  shuffleArray,
} from "@/lib/engine";

export type BJPhase = "betting" | "player-turn" | "dealer-turn" | "settled";

export interface BJPlayer {
  id: string;
  name: string;
  isBot: boolean;
  stack: number;
  bet: number;
  cards: Card[];
  stood: boolean;
  busted: boolean;
  doubled: boolean;
  splitFrom?: string;
  result?: "win" | "loss" | "push" | "blackjack" | "bust";
  payout?: number;
}

export interface BJState {
  game: "blackjack";
  phase: BJPhase;
  players: BJPlayer[];
  dealer: Card[];
  deck: Card[];
  shoeDecks: number;
  currentPlayerIndex: number;
  message: string;
  round: number;
  lastAction?: string;
}

export interface BJOptions {
  players: { id: string; name: string; isBot?: boolean; stack?: number }[];
  decks?: number;
  rng?: () => number;
  bet?: number;
}

/** Non-data settings (an rng function and the table's default bet) are kept
 *  outside the state so the state itself stays plain JSON data. A WeakMap also
 *  means it cannot leak into deep-equality checks or JSON.stringify output. */
interface BJSettings {
  rng: Rng;
  defaultBet: number;
}
const settingsByState = new WeakMap<BJState, BJSettings>();

function carrySettings(from: BJState, to: BJState): BJState {
  const settings = settingsByState.get(from);
  if (settings) settingsByState.set(to, settings);
  return to;
}

function settingsOf(state: BJState): BJSettings {
  return settingsByState.get(state) ?? { rng: Math.random, defaultBet: 10 };
}

/** Build an ordered N-deck shoe and shuffle it. Cards are drawn with pop(). */
function buildShoe(decks: number, rng: Rng): Card[] {
  const oneDeck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) oneDeck.push(makeCard(suit, rank));
  }
  const cards: Card[] = [];
  for (let i = 0; i < decks; i++) cards.push(...oneDeck);
  return shuffleArray(cards, rng);
}

function clonePlayer(player: BJPlayer): BJPlayer {
  return { ...player, cards: [...player.cards] };
}

function cloneState(state: BJState): BJState {
  return {
    ...state,
    players: state.players.map(clonePlayer),
    dealer: [...state.dealer],
    deck: [...state.deck],
  };
}

function requirePlayerIndex(state: BJState, playerId: string): number {
  const index = state.players.findIndex((p) => p.id === playerId);
  if (index < 0) throw new Error(`Player "${playerId}" is not in this blackjack game.`);
  return index;
}

function requireTurn(state: BJState, playerId: string, action: string): number {
  if (state.phase !== "player-turn") {
    throw new Error(
      `Cannot ${action}: game is in "${state.phase}" phase, expected "player-turn".`
    );
  }
  const index = requirePlayerIndex(state, playerId);
  if (index !== state.currentPlayerIndex) {
    const waiting = state.players[state.currentPlayerIndex]?.id ?? "nobody";
    throw new Error(
      `Cannot ${action}: it is not "${playerId}"'s turn (waiting for "${waiting}").`
    );
  }
  const player = state.players[index];
  if (player.stood || player.busted || player.cards.length === 0) {
    throw new Error(`Cannot ${action}: "${playerId}" has no active hand.`);
  }
  return index;
}

function isActionable(player: BJPlayer): boolean {
  return (
    player.cards.length > 0 &&
    !player.stood &&
    !player.busted &&
    !isBlackjack(player.cards)
  );
}

function firstActionable(players: BJPlayer[], from: number): number {
  for (let i = from; i < players.length; i++) {
    if (isActionable(players[i])) return i;
  }
  return players.length;
}

/** Move the turn to the next active hand; nobody left means the dealer plays. */
function moveOn(state: BJState, fromIndex: number): void {
  const next = firstActionable(state.players, fromIndex + 1);
  state.currentPlayerIndex = next;
  if (next >= state.players.length) {
    state.phase = "dealer-turn";
    state.message += " Dealer's turn.";
  }
}

/** Draw one card from the end of the shoe, rebuilding it if it ran dry. */
function drawFromDeck(state: BJState): Card {
  if (state.deck.length === 0) {
    state.deck = buildShoe(state.shoeDecks, settingsOf(state).rng);
  }
  const card = state.deck.pop();
  if (!card) throw new Error("Blackjack shoe is empty and could not be rebuilt.");
  return card;
}

export function createBlackjackGame(options: BJOptions): BJState {
  const decks = Math.max(1, Math.floor(options.decks ?? 1));
  const rng = options.rng ?? Math.random;
  const defaultBet = Math.max(0, options.bet ?? 10);

  const players: BJPlayer[] = options.players.map((p) => {
    const stack = Math.max(0, p.stack ?? 1000);
    const bet = Math.min(defaultBet, stack);
    return {
      id: p.id,
      name: p.name,
      isBot: p.isBot ?? false,
      stack: stack - bet,
      bet,
      cards: [],
      stood: false,
      busted: false,
      doubled: false,
    };
  });

  const state: BJState = {
    game: "blackjack",
    phase: "betting",
    players,
    dealer: [],
    deck: buildShoe(decks, rng),
    shoeDecks: decks,
    currentPlayerIndex: 0,
    message: "Place your bets.",
    round: 0,
  };
  settingsByState.set(state, { rng, defaultBet });
  return state;
}

/**
 * Set a player's wager for the next round. The difference between the old and
 * new bet is returned to / taken from the stack, so calling this repeatedly is
 * safe and chips are never counted twice.
 */
export function placeBet(state: BJState, playerId: string, amount: number): BJState {
  if (state.phase !== "betting" && state.phase !== "settled") {
    throw new Error(
      `Cannot place bet: game is in "${state.phase}" phase (expected "betting" or "settled").`
    );
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error(`Invalid bet amount: ${amount}. Must be a positive number.`);
  }
  const index = requirePlayerIndex(state, playerId);
  const player = state.players[index];
  const available = player.stack + player.bet;
  if (amount > available) {
    throw new Error(
      `Insufficient stack: "${playerId}" has ${available} chips available, cannot bet ${amount}.`
    );
  }

  const next = cloneState(state);
  const target = next.players[index];
  target.stack = available - amount;
  target.bet = amount;
  next.message = `${target.name} bets ${amount}.`;
  next.lastAction = `bet:${playerId}`;
  return carrySettings(state, next);
}

export function startBlackjackRound(state: BJState): BJState {
  if (state.phase !== "betting" && state.phase !== "settled") {
    throw new Error(
      `Cannot start a round: game is in "${state.phase}" phase (expected "betting" or "settled").`
    );
  }

  const next = cloneState(state);
  const settings = settingsOf(state);

  // Fold split hands back into their original seat before a new hand starts.
  for (const hand of next.players.filter((p) => p.splitFrom)) {
    const base = next.players.find((p) => p.id === hand.splitFrom);
    if (base) base.stack += hand.stack;
  }
  next.players = next.players.filter((p) => !p.splitFrom);

  for (const player of next.players) {
    if (player.bet <= 0) {
      const autoBet = Math.min(settings.defaultBet, player.stack);
      player.bet = autoBet;
      player.stack -= autoBet;
    }
    if (player.bet <= 0) {
      throw new Error(`Player "${player.id}" has no chips to cover a bet.`);
    }
    player.cards = [];
    player.stood = false;
    player.busted = false;
    player.doubled = false;
    player.result = undefined;
    player.payout = undefined;
  }

  if (next.deck.length < 52) next.deck = buildShoe(next.shoeDecks, settings.rng);
  next.dealer = [];

  // Standard deal: one card to each seat, the dealer's visible up-card, then
  // the second card to each seat and finally the dealer's hole card.
  for (let pass = 0; pass < 2; pass++) {
    for (const player of next.players) player.cards.push(drawFromDeck(next));
    next.dealer.push(drawFromDeck(next));
  }
  for (const player of next.players) {
    if (isBlackjack(player.cards)) player.stood = true;
  }

  next.round = state.round + 1;
  next.dealer = next.dealer.slice(0, 2);
  const first = firstActionable(next.players, 0);
  next.currentPlayerIndex = first;
  next.phase = first >= next.players.length ? "dealer-turn" : "player-turn";
  next.message =
    next.phase === "player-turn"
      ? `Round ${next.round}: ${next.players[first].name}'s turn.`
      : `Round ${next.round}: dealer's turn.`;
  next.lastAction = "deal";
  return carrySettings(state, next);
}

export function blackjackHit(state: BJState, playerId: string): BJState {
  const index = requireTurn(state, playerId, "hit");
  const next = cloneState(state);
  const player = next.players[index];
  const card = drawFromDeck(next);
  player.cards.push(card);

  const value = handValue(player.cards);
  player.busted = value.bust;
  next.lastAction = `hit:${playerId}`;
  if (value.bust) {
    player.stood = true;
    next.message = `${player.name} busts with ${value.total}.`;
    moveOn(next, index);
  } else {
    next.message = `${player.name} has ${value.total}${value.soft ? " soft" : ""}.`;
  }
  return carrySettings(state, next);
}

export function blackjackStand(state: BJState, playerId: string): BJState {
  const index = requireTurn(state, playerId, "stand");
  const next = cloneState(state);
  const player = next.players[index];
  player.stood = true;
  next.lastAction = `stand:${playerId}`;
  next.message = `${player.name} stands on ${handValue(player.cards).total}.`;
  moveOn(next, index);
  return carrySettings(state, next);
}

export function blackjackDouble(state: BJState, playerId: string): BJState {
  const index = requireTurn(state, playerId, "double");
  const player = state.players[index];
  if (player.cards.length !== 2) {
    throw new Error(`Cannot double: "${playerId}" must have exactly two cards.`);
  }
  if (!canDouble(player.cards, player.stack, player.bet)) {
    throw new Error(
      `Cannot double: "${playerId}" needs ${player.bet} chips in reserve to match the bet.`
    );
  }

  const next = cloneState(state);
  const target = next.players[index];
  target.stack -= target.bet;
  target.bet *= 2;
  target.doubled = true;
  const card = drawFromDeck(next);
  target.cards.push(card);
  const value = handValue(target.cards);
  target.busted = value.bust;
  target.stood = true;
  next.lastAction = `double:${playerId}`;
  next.message = `${target.name} doubles and draws ${card.label} (${value.total}).`;
  moveOn(next, index);
  return carrySettings(state, next);
}

export function blackjackSplit(state: BJState, playerId: string): BJState {
  const index = requireTurn(state, playerId, "split");
  const player = state.players[index];
  if (player.cards.length !== 2 || !canSplit(player.cards)) {
    throw new Error(`Cannot split: "${playerId}" does not hold a pair of equal cards.`);
  }
  if (player.splitFrom) {
    throw new Error(`Cannot split: "${playerId}" is already a split hand.`);
  }
  if (player.stack < player.bet) {
    throw new Error(
      `Cannot split: "${playerId}" needs ${player.bet} chips to match the bet.`
    );
  }
  const newId = `${player.id}#2`;
  if (state.players.some((p) => p.id === newId)) {
    throw new Error(`Cannot split: seat "${newId}" already exists.`);
  }

  const next = cloneState(state);
  const original = next.players[index];
  const movedCard = original.cards.pop()!;
  const wallet = original.stack - original.bet;
  const firstHalf = Math.floor(wallet / 2);
  original.stack = firstHalf;

  const secondHand: BJPlayer = {
    id: newId,
    name: `${original.name} 2`,
    isBot: original.isBot,
    stack: wallet - firstHalf,
    bet: original.bet,
    cards: [movedCard],
    stood: false,
    busted: false,
    doubled: false,
    splitFrom: original.id,
  };
  next.players.splice(index + 1, 0, secondHand);
  next.lastAction = `split:${playerId}`;
  next.message = `${original.name} splits into two hands.`;
  return carrySettings(state, next);
}

/** Dealer draws while total < 17, stands on all 17s, then settles the round. */
export function playDealer(state: BJState): BJState {
  const canPlay =
    state.phase === "dealer-turn" ||
    (state.phase === "player-turn" && nextBlackjackPlayer(state) === undefined);
  if (!canPlay) {
    throw new Error(
      `Cannot play dealer: game is in "${state.phase}" phase (players still have hands to play).`
    );
  }

  const next = cloneState(state);
  let guard = 0;
  while (dealerShouldHit(next.dealer) && guard++ < 60) {
    next.dealer.push(drawFromDeck(next));
  }
  const value = handValue(next.dealer);
  next.message = `Dealer has ${value.total}${value.bust ? " (bust)" : ""}.`;
  next.lastAction = "dealer";
  return carrySettings(state, settleBlackjack(next));
}

export function settleBlackjack(state: BJState): BJState {
  if (state.phase === "settled") return state;

  const next = cloneState(state);
  const dealerValue = handValue(next.dealer);
  const dealerBlackjack = isBlackjack(next.dealer);
  const dealerTotal = dealerValue.bust ? 0 : dealerValue.total;
  const outcomes: string[] = [];

  for (const player of next.players) {
    const value = handValue(player.cards);
    const playerBlackjack = isBlackjack(player.cards);

    let result: BJPlayer["result"];
    if (value.bust) {
      result = "bust";
    } else if (playerBlackjack && dealerBlackjack) {
      result = "push";
    } else if (playerBlackjack) {
      result = "blackjack";
    } else if (dealerBlackjack) {
      result = "loss";
    } else if (dealerValue.bust || value.total > dealerTotal) {
      result = "win";
    } else if (value.total === dealerTotal) {
      result = "push";
    } else {
      result = "loss";
    }

    const payout = blackjackPayout(player.bet, result === "bust" ? "loss" : result);
    player.result = result;
    player.payout = payout;
    // The wager was already deducted when it was placed; the payout is the
    // gross return (stake included), so credit it and clear the betting circle.
    player.stack += payout;
    player.bet = 0;
    outcomes.push(`${player.name}: ${result} (+${payout})`);
  }

  next.phase = "settled";
  next.currentPlayerIndex = next.players.length;
  next.message = `Round settled. ${outcomes.join(", ")}.`;
  next.lastAction = "settle";
  return carrySettings(state, next);
}

/** Id of the next hand that still needs to act, or undefined when none do. */
export function nextBlackjackPlayer(state: BJState): string | undefined {
  if (state.phase !== "player-turn") return undefined;
  const index = firstActionable(state.players, Math.max(0, state.currentPlayerIndex));
  return index < state.players.length ? state.players[index].id : undefined;
}

export function blackjackLegalActions(state: BJState, playerId: string): string[] {
  if (state.phase !== "player-turn") return [];
  const index = state.players.findIndex((p) => p.id === playerId);
  if (index < 0 || index !== state.currentPlayerIndex) return [];

  const player = state.players[index];
  if (!isActionable(player)) return [];

  const actions = ["hit", "stand"];
  if (canDouble(player.cards, player.stack, player.bet)) actions.push("double");
  if (
    canSplit(player.cards) &&
    player.stack >= player.bet &&
    !player.splitFrom &&
    !state.players.some((p) => p.id === `${player.id}#2`)
  ) {
    actions.push("split");
  }
  return actions;
}
