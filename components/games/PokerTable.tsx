"use client";

import { useState } from "react";
import clsx from "clsx";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, Hand, RotateCcw, Zap } from "lucide-react";
import { CardRow } from "@/components/PlayingCard";
import type { HoldemState } from "@/lib/games/poker";

interface Props {
  state: HoldemState;
  myId: string;
  onAction: (action: string, payload?: Record<string, unknown>) => void;
}

const streetCount: Record<string, number> = { preflop: 0, flop: 3, turn: 4, river: 5, showdown: 5, finished: 5 };

export function PokerTable({ state, myId, onAction }: Props) {
  const [raiseAmount, setRaiseAmount] = useState(0);
  const me = state.players.find((player) => player.id === myId);
  const myTurn = state.players[state.actingIndex]?.id === myId && !["showdown", "finished"].includes(state.phase);
  const toCall = Math.max(0, state.currentBet - (me?.bet ?? 0));
  const minRaise = state.currentBet + state.minRaise;
  const amount = raiseAmount || minRaise;
  const community = state.community.slice(0, streetCount[state.phase] ?? 0);
  const showHole = ["showdown", "finished"].includes(state.phase);

  function act(action: string, payload?: Record<string, unknown>) {
    onAction(action, payload);
    setRaiseAmount(0);
  }

  return (
    <div className="x-felt-table relative overflow-hidden rounded-[2.5rem] border border-white/10 p-5 sm:p-8">
      <div className="pointer-events-none absolute inset-3 rounded-[2rem] border border-gold-400/10" />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="x-tag">Hand #{state.handNumber}</span>
          <span className="text-sm font-semibold capitalize text-gold-200">{state.phase}</span>
        </div>
        <div className="rounded-full border border-gold-400/30 bg-felt-950/70 px-4 py-1.5 text-sm">
          <span className="text-slate-400">Pot </span>
          <span className="font-mono font-bold text-gold-300">{state.pot}</span>
        </div>
        <span className="x-tag">Blinds {state.blinds.sb}/{state.blinds.bb}</span>
      </div>

      {/* Community */}
      <div className="mt-6 flex min-h-[9rem] flex-col items-center justify-center">
        <div className="flex min-h-[6.5rem] items-center gap-2 rounded-2xl border border-white/5 bg-black/15 px-4 py-3">
          {community.length ? (
            <CardRow cards={community} size="md" key={state.phase} />
          ) : (
            <span className="px-6 text-sm text-slate-500">Flop comes after the first betting round</span>
          )}
        </div>
        <AnimatePresence mode="wait">
          {state.winners.length > 0 && (
            <motion.p
              key={state.winners.join()}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mt-3 text-center text-sm font-semibold text-gold-200"
            >
              {state.message}
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      {/* Opponents */}
      <div className="mt-3 flex flex-wrap justify-center gap-3">
        {state.players.filter((p) => p.id !== myId).map((player, i) => (
          <div
            key={player.id}
            className={clsx(
              "w-36 rounded-xl border p-3 text-center transition-colors sm:w-40",
              state.actingIndex === state.players.indexOf(player) && myTurn === false ? "border-gold-400/60 bg-gold-500/10" : "border-white/10 bg-black/20",
              player.folded && "opacity-40",
            )}
          >
            <div className="truncate text-xs font-semibold text-white">{player.name}{player.isBot && <span className="ml-1 text-[9px] text-slate-500">BOT</span>}</div>
            <div className="mt-1 font-mono text-[11px] text-emerald-200">{player.stack} chips</div>
            <div className="mt-2 flex justify-center gap-1">
              {player.hole.length ? (
                <CardRow cards={player.hole.slice(0, 2)} size="xs" hiddenCount={showHole ? 0 : 2} />
              ) : (
                <span className="text-[10px] text-slate-500">dealing…</span>
              )}
            </div>
            <div className="mt-2 flex justify-center gap-2 text-[10px]">
              {player.bet > 0 && <span className="rounded bg-gold-500/15 px-1.5 py-0.5 text-gold-200">bet {player.bet}</span>}
              {player.folded && <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-200">folded</span>}
              {player.allIn && <span className="rounded bg-violet-500/15 px-1.5 py-0.5 text-violet-200">all-in</span>}
              {player.result && <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-200">{player.result}</span>}
            </div>
            {i === 0 && player.bestHand && (
              <div className="mt-1 truncate text-[9px] text-slate-400">{player.bestHand.label}</div>
            )}
          </div>
        ))}
      </div>

      {/* My seat */}
      <div className="mt-5 flex flex-wrap items-end justify-center gap-5 rounded-2xl border border-white/10 bg-black/25 p-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-gold-200">{me?.name ?? "You"}</span>
            <span className="x-tag !py-0.5 !text-[10px]">you</span>
          </div>
          <div className="mt-1 font-mono text-xs text-emerald-200">Stack {me?.stack ?? 0}</div>
          <div className="mt-3 flex gap-1">
            {me?.hole.length ? <CardRow cards={me.hole.slice(0, 2)} size="sm" /> : <span className="text-xs text-slate-500">Waiting…</span>}
          </div>
        </div>

        <div className="min-w-[19rem]">
          {myTurn ? (
            <div className="flex flex-wrap gap-2">
              <button className="x-btn-danger !px-4 !py-2.5 !text-xs" onClick={() => act("fold")}>Fold</button>
              <button className="x-btn-ghost !px-4 !py-2.5 !text-xs" onClick={() => act("check")} disabled={toCall > 0}>
                Check
              </button>
              <button className="x-btn-ghost !px-4 !py-2.5 !text-xs" onClick={() => act("call")} disabled={toCall === 0}>
                Call {toCall > 0 ? toCall : ""}
              </button>
              <button className="x-btn-ghost !px-4 !py-2.5 !text-xs" onClick={() => act("allin")}>
                <Zap className="h-3.5 w-3.5" /> All-in
              </button>
              <div className="flex w-full items-center gap-2">
                <input
                  type="number"
                  className="x-input !w-28 !py-2 text-xs"
                  min={minRaise}
                  max={me?.stack ?? 0}
                  value={amount}
                  onChange={(event) => setRaiseAmount(Number(event.target.value))}
                  aria-label="Raise to amount"
                />
                <button
                  className="x-btn-primary !px-4 !py-2.5 !text-xs"
                  disabled={amount < minRaise || amount > (me?.stack ?? 0)}
                  onClick={() => act("raise", { amount })}
                >
                  <ArrowUpRight className="h-3.5 w-3.5" /> Raise to {amount}
                </button>
              </div>
            </div>
          ) : (
            <p className="flex items-center gap-2 text-sm text-slate-400">
              <Hand className="h-4 w-4" />
              {state.phase === "finished" ? "Hand complete." : state.players[state.actingIndex]?.name + " is thinking…"}
            </p>
          )}
          {state.phase === "finished" && (
            <button className="x-btn-ghost mt-3 !px-4 !py-2 !text-xs" onClick={() => act("new-hand")}>
              <RotateCcw className="h-3.5 w-3.5" /> Next hand
            </button>
          )}
          {state.phase === "preflop" && state.handNumber === 0 && (
            <button className="x-btn-primary mt-3 !px-4 !py-2 !text-xs" onClick={() => act("start")}>
              Deal the first hand
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
