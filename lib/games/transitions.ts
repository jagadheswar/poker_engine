/** Helpers for starting a subsequent round/hand from a finished game state. */

import { Card, Deck } from "@/lib/engine";
import { BJState, createBlackjackGame } from "./blackjack";
import { HoldemState, startHoldemHand } from "./poker";
import { RummyState } from "./rummy";

export function newBlackjackRound(state: BJState): BJState {
  const fresh = createBlackjackGame({
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      isBot: p.isBot,
      stack: p.stack + p.bet,
    })),
    decks: state.shoeDecks,
  });
  return {
    ...fresh,
    players: fresh.players.map((p) => ({ ...p, stack: p.stack + p.bet, bet: 0 })),
    round: state.round + 1,
    message: "New shoe. Place your bets.",
  };
}

export function newPokerHand(state: HoldemState): HoldemState {
  return startHoldemHand(state);
}

export function newRummyRound(state: RummyState): RummyState {
  const deck = new Deck();
  deck.shuffle();
  const cards = [...deck.getCards()];
  const wildCard = cards.pop() as Card;
  return {
    ...state,
    phase: "draw",
    players: state.players.map((p) => ({
      ...p,
      cards: [],
      melds: [],
      drawnCard: undefined,
      declared: false,
      dropped: false,
    })),
    deck: cards,
    discardPile: [],
    currentPlayerIndex: 0,
    wildCard,
    winnerId: undefined,
    round: state.round + 1,
    message: "New round. Draw to start your turn.",
    lastAction: "new-round",
  };
}
