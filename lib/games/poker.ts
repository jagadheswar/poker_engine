/**
 * Texas Hold'em state machine for ShuffleX.
 *
 * Everything here is a pure function over a plain, JSON-serializable state
 * object: no class instances, no hidden RNG stored in state. The deck is a
 * `Card[]` and cards are drawn from the END with `pop()`, matching `Deck.draw`.
 * Supabase Realtime can persist the state verbatim.
 */

import {
  Card,
  PokerEvaluation,
  RANKS,
  SUITS,
  comparePokerHands,
  evaluateHand,
  makeCard,
  shuffleArray,
} from "@/lib/engine";

export type PokerPhase = 'preflop'|'flop'|'turn'|'river'|'showdown'|'finished';

export interface HoldemPlayer {
  id:string;
  name:string;
  isBot:boolean;
  stack:number;
  hole:Card[];
  folded:boolean;
  allIn:boolean;
  /** Chips committed in the current betting round. */
  bet:number;
  /** Chips committed over the whole hand (used for side pots). */
  contributed:number;
  acted:boolean;
  result?:string;
  payout?:number;
  bestHand?:PokerEvaluation;
}

export interface HoldemState {
  game:'poker';
  phase:PokerPhase;
  players:HoldemPlayer[];
  community:Card[];
  deck:Card[];
  currentBet:number;
  minRaise:number;
  lastRaise:number;
  actingIndex:number;
  dealerIndex:number;
  handNumber:number;
  blinds:{sb:number;bb:number};
  pot:number;
  winners:string[];
  message:string;
  lastActor?:string;
}

export interface HoldemOptions {
  players:{id:string;name:string;isBot?:boolean;stack?:number}[];
  blinds?:{sb:number;bb:number};
  rng?:()=>number;
}

export type PokerAction = { type:'fold'|'check'|'call'|'raise'|'allin'; amount?:number };

const BETTING_PHASES: PokerPhase[] = ['preflop', 'flop', 'turn', 'river'];

function freshDeck(rng: () => number): Card[] {
  const cards: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) cards.push(makeCard(suit, rank));
  }
  return shuffleArray(cards, rng);
}

function cloneEvaluation(evaluation: PokerEvaluation): PokerEvaluation {
  return {
    ...evaluation,
    tiebreak: [...evaluation.tiebreak],
    best: [...evaluation.best],
  };
}

/** Deep copy so callers can never observe a mutation of the input state. */
function cloneState(state: HoldemState): HoldemState {
  return {
    ...state,
    players: state.players.map((player) => ({
      ...player,
      hole: [...player.hole],
      bestHand: player.bestHand ? cloneEvaluation(player.bestHand) : undefined,
    })),
    community: [...state.community],
    deck: [...state.deck],
    blinds: { ...state.blinds },
    winners: [...state.winners],
  };
}

/** Move chips from a stack into the current bet; returns the amount actually moved. */
function commit(state: HoldemState, index: number, amount: number): number {
  const player = state.players[index];
  const paid = Math.max(0, Math.min(Math.round(amount), player.stack));
  if (paid === 0) return 0;
  player.stack -= paid;
  player.bet += paid;
  player.contributed += paid;
  if (player.stack === 0) player.allIn = true;
  return paid;
}

/** First player at/after `start` (wrapping) who may still act. */
function firstEligibleAfter(state: HoldemState, start: number, requireUnacted: boolean): number {
  const total = state.players.length;
  for (let step = 1; step <= total; step++) {
    const index = (start + step) % total;
    const player = state.players[index];
    if (player.folded || player.allIn) continue;
    if (requireUnacted && player.acted) continue;
    return index;
  }
  return -1;
}

/**
 * Move all committed chips into the pot (folded players included) and clear
 * the per-round bets. Recomputing from `contributed` avoids counting the
 * blinds twice — they are already in `pot` from `startHoldemHand`.
 */
function collectBets(state: HoldemState): number {
  for (const player of state.players) {
    player.bet = 0;
    player.acted = false;
  }
  const total = state.players.reduce((sum, player) => sum + player.contributed, 0);
  state.pot = total;
  return total;
}

function clearActedExcept(state: HoldemState, actorIndex: number): void {
  state.players.forEach((player, index) => {
    if (index !== actorIndex && !player.folded && !player.allIn) player.acted = false;
  });
}

function dealStreet(state: HoldemState, count: number, phase: PokerPhase): void {
  if (count > 0) state.deck.pop(); // standard burn card
  const cards: Card[] = [];
  for (let i = 0; i < count; i++) {
    const card = state.deck.pop();
    if (card) cards.push(card);
  }
  state.community.push(...cards);
  state.phase = phase;
  state.currentBet = 0;
  state.minRaise = state.blinds.bb;
  state.lastRaise = 0;
  state.actingIndex = firstEligibleAfter(state, state.dealerIndex, false);
  state.message = phase === 'flop' ? 'Flop dealt.' : phase === 'turn' ? 'Turn dealt.' : 'River dealt.';
  state.lastActor = undefined;
}

/** Create a new table. Call `startHoldemHand` to post blinds and deal. */
export function createHoldemGame(options: HoldemOptions): HoldemState {
  if (!options || !Array.isArray(options.players) || options.players.length < 2) {
    throw new Error('Texas Hold\'em needs at least two players');
  }
  const blinds = {
    sb: Math.max(0, Math.round(options.blinds?.sb ?? 5)),
    bb: Math.max(0, Math.round(options.blinds?.bb ?? 10)),
  };
  const rng = options.rng ?? Math.random;

  return {
    game: 'poker',
    phase: 'preflop',
    players: options.players.map((entry) => ({
      id: entry.id,
      name: entry.name,
      isBot: entry.isBot ?? false,
      stack: Math.max(0, Math.round(entry.stack ?? 1000)),
      hole: [],
      folded: false,
      allIn: false,
      bet: 0,
      contributed: 0,
      acted: false,
    })),
    community: [],
    deck: freshDeck(rng),
    currentBet: 0,
    minRaise: blinds.bb,
    lastRaise: 0,
    actingIndex: 0,
    dealerIndex: 0,
    handNumber: 0,
    blinds,
    pot: 0,
    winners: [],
    message: 'Table created. Start a hand to post the blinds.',
  };
}

/** Reset the hand, rotate the dealer, post blinds and deal two hole cards each. */
export function startHoldemHand(state: HoldemState): HoldemState {
  const next = cloneState(state);
  const total = next.players.length;
  const dealerIndex = next.handNumber === 0
    ? next.dealerIndex
    : (next.dealerIndex + 1) % total;

  next.players = next.players.map((player) => ({
    id: player.id,
    name: player.name,
    isBot: player.isBot,
    stack: Math.max(0, Math.round(player.stack)),
    hole: [],
    folded: false,
    allIn: false,
    bet: 0,
    contributed: 0,
    acted: false,
  }));
  next.community = [];
  next.deck = freshDeck(Math.random);
  next.phase = 'preflop';
  next.currentBet = 0;
  next.minRaise = next.blinds.bb;
  next.lastRaise = 0;
  next.dealerIndex = dealerIndex;
  next.handNumber += 1;
  next.pot = 0;
  next.winners = [];
  next.lastActor = undefined;
  next.message = `Hand #${next.handNumber} dealt.`;

  // Heads-up: the dealer posts the small blind and acts first pre-flop.
  const sbIndex = total === 2 ? dealerIndex : (dealerIndex + 1) % total;
  const bbIndex = total === 2 ? (dealerIndex + 1) % total : (dealerIndex + 2) % total;
  const sbPaid = commit(next, sbIndex, next.blinds.sb);
  const bbPaid = commit(next, bbIndex, next.blinds.bb);
  next.currentBet = Math.max(...next.players.map((player) => player.bet));
  next.lastRaise = next.blinds.bb;
  next.pot = next.players.reduce((sum, player) => sum + player.contributed, 0);

  // One card at a time, starting left of the dealer.
  for (let round = 0; round < 2; round++) {
    for (let step = 1; step <= total; step++) {
      const index = (dealerIndex + step) % total;
      const card = next.deck.pop();
      if (card) next.players[index].hole.push(card);
    }
  }

  next.actingIndex = firstEligibleAfter(next, bbIndex, false);
  next.message = `Hand #${next.handNumber}: ${next.players[sbIndex].name} posts ${sbPaid}, ${next.players[bbIndex].name} posts ${bbPaid}.`;
  return next;
}

export function legalPokerActions(state: HoldemState, playerId: string): PokerAction[] {
  if (!BETTING_PHASES.includes(state.phase)) return [];
  const index = state.players.findIndex((player) => player.id === playerId);
  if (index < 0 || state.actingIndex !== index) return [];
  const player = state.players[index];
  if (player.folded || player.allIn) return [];

  const actions: PokerAction[] = [{ type: 'fold' }];
  if (player.bet === state.currentBet) actions.push({ type: 'check' });
  else actions.push({ type: 'call' });

  const maxTotal = player.bet + player.stack;
  const minTarget = state.currentBet + state.minRaise;
  const raiseTarget = Math.min(minTarget, maxTotal);
  if (raiseTarget > state.currentBet && maxTotal > state.currentBet) {
    actions.push({ type: 'raise', amount: raiseTarget });
  }
  if (player.stack > 0) actions.push({ type: 'allin' });
  return actions;
}

export function nextHoldemActor(state: HoldemState): string | undefined {
  if (!BETTING_PHASES.includes(state.phase)) return undefined;
  const player = state.players[state.actingIndex];
  if (!player || player.folded || player.allIn) return undefined;
  return player.id;
}

function bettingRoundComplete(state: HoldemState): boolean {
  const live = state.players.filter((player) => !player.folded);
  if (live.length <= 1) return true;
  const canAct = live.filter((player) => !player.allIn);
  if (canAct.length === 0) return true;
  return canAct.every((player) => player.acted && player.bet === state.currentBet);
}

/** Award an uncontested pot to the single remaining player. */
function awardUncontestedPot(state: HoldemState): HoldemState {
  const winner = state.players.find((player) => !player.folded);
  if (!winner) {
    state.phase = 'finished';
    state.message = 'No players remaining.';
    return state;
  }
  const amount = state.pot;
  winner.stack += amount;
  winner.payout = amount;
  winner.result = 'Winner';
  state.winners = [winner.id];
  state.pot = 0;
  state.phase = 'finished';
  state.message = `${winner.name} wins ${amount} uncontested.`;
  state.actingIndex = -1;
  return state;
}

/** Deal any remaining streets without betting (all players all-in). */
function finishBoard(state: HoldemState): HoldemState {
  let current = state;
  if (current.community.length < 3) current = dealFlop(current);
  if (current.community.length < 4) current = dealTurn(current);
  if (current.community.length < 5) current = dealRiver(current);
  return current;
}

export function holdemAction(state: HoldemState, action: PokerAction & {playerId:string}): HoldemState {
  if (!BETTING_PHASES.includes(state.phase)) {
    throw new Error(`Cannot act during the ${state.phase} phase`);
  }
  if (!action || typeof action.type !== 'string') {
    throw new Error('An action with a type is required');
  }
  const index = state.players.findIndex((player) => player.id === action.playerId);
  if (index < 0) throw new Error(`Unknown player: ${action.playerId}`);
  if (state.actingIndex !== index) {
    const waiting = nextHoldemActor(state);
    throw new Error(`It is not ${action.playerId}'s turn; waiting for ${waiting ?? 'no one'}`);
  }

  const legal = legalPokerActions(state, action.playerId);
  if (!legal.some((option) => option.type === action.type)) {
    throw new Error(`Action '${action.type}' is not legal for ${action.playerId} in the ${state.phase} round`);
  }

  const next = cloneState(state);
  const player = next.players[index];

  switch (action.type) {
    case 'fold':
      player.folded = true;
      player.acted = true;
      next.message = `${player.name} folds.`;
      break;

    case 'check':
      player.acted = true;
      next.message = `${player.name} checks.`;
      break;

    case 'call': {
      const toCall = next.currentBet - player.bet;
      const paid = commit(next, index, toCall);
      player.acted = true;
      next.message = paid < toCall
        ? `${player.name} calls all-in for ${paid}.`
        : `${player.name} calls ${paid}.`;
      break;
    }

    case 'raise': {
      const target = Math.round(action.amount ?? Number.NaN);
      const maxTotal = player.bet + player.stack;
      const minTarget = next.currentBet + next.minRaise;
      if (!Number.isFinite(target)) throw new Error('A raise requires a numeric amount');
      if (target <= next.currentBet) {
        throw new Error(`Raise must exceed the current bet of ${next.currentBet}`);
      }
      if (target > maxTotal) {
        throw new Error(`Raise of ${target} exceeds ${player.name}'s stack (max ${maxTotal})`);
      }
      if (target < minTarget && target !== maxTotal) {
        throw new Error(`Raise must be at least ${minTarget} unless moving all-in`);
      }
      const paid = commit(next, index, target - player.bet);
      player.acted = true;
      next.lastRaise = target - next.currentBet;
      next.currentBet = target;
      next.minRaise = Math.max(1, next.lastRaise);
      clearActedExcept(next, index);
      next.message = player.allIn
        ? `${player.name} raises all-in to ${target} (${paid} more).`
        : `${player.name} raises to ${target}.`;
      break;
    }

    case 'allin': {
      const target = player.bet + player.stack;
      if (player.stack <= 0) throw new Error(`${player.name} has no chips left`);
      const paid = commit(next, index, player.stack);
      player.acted = true;
      if (target > next.currentBet) {
        next.lastRaise = target - next.currentBet;
        next.currentBet = target;
        next.minRaise = Math.max(1, next.lastRaise);
        clearActedExcept(next, index);
        next.message = `${player.name} moves all-in to ${target} (${paid} more).`;
      } else {
        next.message = `${player.name} moves all-in for ${paid}.`;
      }
      break;
    }
  }

  next.lastActor = action.playerId;

  if (!bettingRoundComplete(next)) {
    next.actingIndex = firstEligibleAfter(next, index, true);
    return next;
  }

  collectBets(next);
  const liveCount = next.players.filter((player) => !player.folded).length;
  if (liveCount === 1) return awardUncontestedPot(next);

  const canAct = next.players.filter((player) => !player.folded && !player.allIn).length;
  if (canAct <= 1) return holdemShowdown(finishBoard(next));

  switch (next.phase) {
    case 'preflop': return dealFlop(next);
    case 'flop': return dealTurn(next);
    case 'turn': return dealRiver(next);
    case 'river': return holdemShowdown(next);
    default: return next;
  }
}

export function dealFlop(state: HoldemState): HoldemState {
  if (state.phase !== 'preflop') {
    throw new Error(`Cannot deal the flop during the ${state.phase} phase`);
  }
  const next = cloneState(state);
  collectBets(next);
  dealStreet(next, 3, 'flop');
  return next;
}

export function dealTurn(state: HoldemState): HoldemState {
  if (state.phase !== 'flop') {
    throw new Error(`Cannot deal the turn during the ${state.phase} phase`);
  }
  const next = cloneState(state);
  collectBets(next);
  dealStreet(next, 1, 'turn');
  return next;
}

export function dealRiver(state: HoldemState): HoldemState {
  if (state.phase !== 'turn') {
    throw new Error(`Cannot deal the river during the ${state.phase} phase`);
  }
  const next = cloneState(state);
  collectBets(next);
  dealStreet(next, 1, 'river');
  return next;
}

interface LocalPot {
  amount: number;
  eligible: string[];
}

/** Main pot + side pots. Folded contributions stay in the pot but cannot win it. */
function buildPots(state: HoldemState): LocalPot[] {
  const levels = [...new Set(state.players.map((p) => p.contributed).filter((v) => v > 0))]
    .sort((a, b) => a - b);
  const pots: LocalPot[] = [];
  let previous = 0;
  for (const level of levels) {
    let amount = 0;
    for (const player of state.players) {
      amount += Math.min(player.contributed, level) - Math.min(player.contributed, previous);
    }
    const eligible = state.players
      .filter((player) => !player.folded && player.contributed >= level)
      .map((player) => player.id);
    const last = pots[pots.length - 1];
    if (amount > 0) {
      if (last && last.eligible.join() === eligible.join()) last.amount += amount;
      else pots.push({ amount, eligible });
    }
    previous = level;
  }
  return pots;
}

export function holdemShowdown(state: HoldemState): HoldemState {
  if (state.phase === 'finished') return state;
  const next = cloneState(state);
  collectBets(next);

  const shown = next.players.filter((player) => !player.folded);
  for (const player of shown) {
    const cards = [...player.hole, ...next.community];
    if (cards.length < 5) {
      throw new Error(`Showdown needs at least five cards for ${player.name}`);
    }
    player.bestHand = cloneEvaluation(evaluateHand(cards));
  }

  const payouts = new Map<string, number>();
  const winners = new Set<string>();
  for (const pot of buildPots(next)) {
    const eligible = pot.eligible
      .map((id) => next.players.find((player) => player.id === id))
      .filter((player): player is HoldemPlayer => !!player && !!player.bestHand);
    if (!eligible.length) continue;
    let best = eligible[0].bestHand!;
    for (const player of eligible.slice(1)) {
      if (comparePokerHands(player.bestHand!, best) > 0) best = player.bestHand!;
    }
    const tied = eligible.filter((player) => comparePokerHands(player.bestHand!, best) === 0);
    const share = Math.floor(pot.amount / tied.length);
    let remainder = pot.amount - share * tied.length;
    for (const player of tied) {
      const extra = remainder > 0 ? 1 : 0;
      remainder -= extra;
      payouts.set(player.id, (payouts.get(player.id) ?? 0) + share + extra);
      winners.add(player.id);
    }
  }

  for (const player of shown) {
    const payout = payouts.get(player.id) ?? 0;
    player.payout = payout;
    player.result = winners.has(player.id) ? 'Winner' : 'Loser';
    player.stack += payout;
  }

  next.winners = [...winners];
  next.pot = 0;
  next.phase = 'finished';
  next.actingIndex = -1;
  const names = next.players
    .filter((player) => winners.has(player.id))
    .map((player) => player.name);
  next.message = names.length
    ? `Showdown: ${names.join(', ')} win${names.length > 1 ? '' : 's'}.`
    : 'Showdown: no eligible winner.';
  return next;
}
