"use client";

import { useEffect, useRef } from "react";
import clsx from "clsx";
import { motion } from "framer-motion";
import { CircleDollarSign, Club, Diamond, Heart, Layers, Play, RotateCcw, Scissors, Shield, Spade } from "lucide-react";
import { CardRow } from "@/components/PlayingCard";
import { useSound } from "@/components/SoundProvider";
import { handValue, type Card } from "@/lib/engine";
import type { BJState } from "@/lib/games/blackjack";

export interface TableAction {
  action: string;
  payload?: Record<string, unknown>;
}

interface Props {
  state: BJState;
  myId: string;
  onAction: (action: string, payload?: Record<string, unknown>) => void;
  betAmount: number;
  setBetAmount: (amount: number) => void;
}

function valueLabel(cards: readonly Card[]) {
  const value = handValue(cards);
  if (value.bust) return `${value.total} BUST`;
  if (value.blackjack) return "BLACKJACK";
  return `${value.total}${value.soft ? " soft" : ""}`;
}

export function BlackjackTable({ state, myId, onAction, betAmount, setBetAmount }: Props) {
  const me = state.players.find((player) => player.id === myId);
  const myTurn = state.phase === "player-turn" && state.players[state.currentPlayerIndex]?.id === myId;
  const revealDealer = state.phase === "settled" || state.phase === "dealer-turn";
  const { play } = useSound();
  const previousPhase = useRef(state.phase);

  useEffect(() => {
    if (previousPhase.current !== state.phase && state.phase === "settled" && me?.result) {
      play(me.result === "win" || me.result === "blackjack" ? "win" : "lose");
    }
    previousPhase.current = state.phase;
  }, [state.phase, me?.result, play]);

  function doAction(action: string, payload?: Record<string, unknown>) {
    const sound =
      action === "bet" || action === "double" ? "chip"
        : action === "hit" || action === "split" ? "card"
          : action === "start" || action === "new-round" ? "deal"
            : "click";
    play(sound);
    onAction(action, payload);
  }

  return (
    <div className="x-felt-table relative overflow-hidden rounded-[2rem] border border-white/10 p-5 sm:p-8">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-transparent via-gold-400/60 to-transparent" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="x-tag">Round {state.round}</span>
          <span className="text-sm font-medium text-gold-200">{state.phase.replace("-", " ")}</span>
        </div>
        <span className="max-w-sm text-center text-xs text-slate-300 sm:text-sm">{state.message}</span>
        <span className="x-tag">
          <Spade className="h-3 w-3" aria-hidden="true" />
          <Heart className="h-3 w-3 text-rose-300" aria-hidden="true" />
          <Diamond className="h-3 w-3 text-rose-300" aria-hidden="true" />
          <Club className="h-3 w-3" aria-hidden="true" />
          · {state.shoeDecks} decks
        </span>
      </div>

      {/* Dealer */}
      <div className="mt-7 flex flex-col items-center">
        <div className="flex items-center gap-3">
          <span className="x-label">Dealer</span>
          <span
            className={clsx(
              "rounded-full px-2 py-0.5 font-mono text-xs font-bold",
              revealDealer && handValue(state.dealer).bust ? "bg-rose-500/20 text-rose-200" : "bg-white/10 text-white",
            )}
          >
            {state.dealer.length ? (revealDealer ? valueLabel(state.dealer) : `${handValue([state.dealer[0]]).total} + ?`) : "—"}
          </span>
        </div>
        <div className="mt-3 min-h-[7rem]">
          {state.dealer.length > 0 ? (
            <CardRow cards={state.dealer} hiddenCount={revealDealer ? 0 : Math.max(0, state.dealer.length - 1)} size="md" />
          ) : (
            <span className="text-sm text-slate-500">Waiting for the round…</span>
          )}
        </div>
      </div>

      {/* Players */}
      <div className="mt-4 flex flex-wrap justify-center gap-4">
        {state.players.map((player, index) => {
          const active = state.phase === "player-turn" && state.currentPlayerIndex === index;
          return (
            <motion.div
              key={player.id}
              layout
              className={clsx(
                "min-w-[13rem] rounded-xl border p-4 transition-colors",
                active ? "border-gold-400/70 bg-gold-500/10 shadow-glow" : "border-white/10 bg-black/20",
                player.busted && "opacity-70",
              )}
            >
              <div className="flex items-center justify-between gap-3">
                <span className={clsx("truncate text-sm font-semibold", player.id === myId ? "text-gold-200" : "text-white")}>
                  {player.name}
                  {player.id === myId && <span className="ml-1 text-[10px] text-slate-400">(you)</span>}
                </span>
                <span className="rounded-md bg-white/5 px-2 py-0.5 font-mono text-[11px] text-emerald-200">{player.stack} chips</span>
              </div>
              <div className="mt-2 flex items-center gap-2 text-xs text-slate-400">
                <span className="text-gold-300">Bet {player.bet}</span>
                {player.doubled && <span className="rounded bg-white/10 px-1.5 py-0.5">doubled</span>}
                {player.result && (
                  <span
                    className={clsx(
                      "rounded px-1.5 py-0.5 font-semibold",
                      ["win", "blackjack"].includes(player.result) ? "bg-emerald-400/15 text-emerald-300" : "bg-rose-400/15 text-rose-300",
                    )}
                  >
                    {player.result}
                  </span>
                )}
              </div>
              <div className="mt-3 flex min-h-[3rem] items-center gap-2">
                {player.cards.length ? (
                  <>
                    <CardRow cards={player.cards} size="sm" overlap />
                    <span className="ml-2 font-mono text-xs font-bold text-white">{valueLabel(player.cards)}</span>
                  </>
                ) : (
                  <span className="text-xs text-slate-500">No cards yet</span>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Controls */}
      <div className="mt-7 flex flex-col items-center gap-4 border-t border-white/10 pt-6">
        {state.phase === "betting" && (
          <div className="flex w-full max-w-xl flex-col items-center gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <CircleDollarSign className="h-4 w-4 text-gold-300" /> Place your bet
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {[5, 10, 25, 100, 500].map((denom) => (
                <button
                  key={denom}
                  type="button"
                  onClick={() => setBetAmount(denom)}
                  aria-label={`Select ${denom} chip`}
                  aria-pressed={betAmount === denom}
                  className={clsx(
                    "h-10 w-10 rounded-full border text-xs font-bold transition-all hover:-translate-y-0.5",
                    betAmount === denom
                      ? "chip-dot border-white bg-gold-500 text-felt-950"
                      : "border-white/20 bg-white/5 text-slate-200 hover:border-gold-400/60",
                  )}
                  style={{ color: betAmount === denom ? undefined : denom === 500 ? "#a78bfa" : denom === 100 ? "#34d399" : "#f87171" }}
                >
                  {denom}
                </button>
              ))}
            </div>
            <button className="x-btn-primary" disabled={!me || betAmount > me.stack} onClick={() => doAction("bet", { amount: betAmount })}>
              Bet {betAmount}
            </button>
            <button className="x-btn-ghost" onClick={() => doAction("start")}>
              <Play className="h-4 w-4" /> Deal cards
            </button>
          </div>
        )}

        {myTurn && (
          <div className="flex flex-wrap justify-center gap-2">
            <button className="x-btn-primary" onClick={() => doAction("hit")}>Hit</button>
            <button className="x-btn-ghost" onClick={() => doAction("stand")}><Shield className="h-4 w-4" /> Stand</button>
            <button
              className="x-btn-ghost"
              disabled={!me || me.cards.length !== 2 || betAmount > me.stack}
              onClick={() => doAction("double")}
            >
              <Layers className="h-4 w-4" /> Double
            </button>
            <button
              className="x-btn-ghost"
              disabled={!me || me.cards.length !== 2 || me.cards[0]?.value !== me.cards[1]?.value}
              onClick={() => doAction("split")}
            >
              <Scissors className="h-4 w-4" /> Split
            </button>
          </div>
        )}

        {state.phase === "dealer-turn" && (
          <button className="x-btn-primary" onClick={() => doAction("dealer")}>
            Reveal dealer hand
          </button>
        )}

        {state.phase === "settled" && (
          <button className="x-btn-ghost" onClick={() => doAction("new-round")}>
            <RotateCcw className="h-4 w-4" /> Next round
          </button>
        )}
      </div>
    </div>
  );
}
