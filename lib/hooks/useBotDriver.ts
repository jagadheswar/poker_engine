"use client";

import { useEffect } from "react";
import type { GameSlug } from "@/lib/rooms/types";
import type { BJState } from "@/lib/games/blackjack";
import type { HoldemState } from "@/lib/games/poker";
import type { RummyState } from "@/lib/games/rummy";
import { chooseBlackjackAction, chooseBlackjackBet } from "@/lib/bots/blackjack";
import { choosePokerAction } from "@/lib/bots/poker";
import { chooseRummyAction } from "@/lib/bots/rummy";

type Dispatch = (action: string, payload?: Record<string, unknown>) => void;

interface Options {
  game: GameSlug;
  state: unknown;
  dispatch: Dispatch;
  enabled?: boolean;
  delay?: number;
}

/** Drives bot seats automatically for both local tables and multiplayer rooms. */
export function useBotDriver({ game, state, dispatch, enabled = true, delay = 700 }: Options) {
  useEffect(() => {
    if (!enabled || !state) return;

    const timer = setTimeout(() => {
      try {
        if (game === "blackjack") {
          const bj = state as BJState;
          if (bj.phase === "betting") {
            const pending = bj.players.filter((p) => p.isBot && p.bet === 0);
            if (pending.length) {
              const bot = pending[0];
              dispatch("bet", { playerId: bot.id, amount: chooseBlackjackBet(bj, bot.id) });
            }
            return;
          }
          if (bj.phase === "player-turn") {
            const current = bj.players[bj.currentPlayerIndex];
            if (current?.isBot) {
              dispatch(chooseBlackjackAction(bj, current.id), { playerId: current.id });
            }
            return;
          }
          if (bj.phase === "dealer-turn") dispatch("dealer", {});
          return;
        }

        if (game === "poker") {
          const poker = state as HoldemState;
          if (poker.handNumber === 0) return;
          const actor = poker.players[poker.actingIndex];
          if (actor?.isBot) {
            const choice = choosePokerAction(poker, actor.id);
            dispatch(choice.type, { playerId: actor.id, amount: choice.amount });
          }
          return;
        }

        if (game === "rummy") {
          const rummy = state as RummyState;
          const current = rummy.players[rummy.currentPlayerIndex];
          // Wait until the host has dealt the 13-card hands.
          if (rummy.players.some((player) => player.cards.length === 0)) return;
          if (!current?.isBot || ["finished", "declared"].includes(rummy.phase)) return;
          const choice = chooseRummyAction(rummy, current.id);
          dispatch(choice.action, {
            playerId: current.id,
            card: choice.card,
            cards: choice.cards,
          });
        }
      } catch {
        // An illegal bot move is ignored; the next state change re-evaluates.
      }
    }, delay);

    return () => clearTimeout(timer);
  }, [game, state, dispatch, enabled, delay]);
}
