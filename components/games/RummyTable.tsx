"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { Layers3, Play, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import { CardRow, PlayingCard } from "@/components/PlayingCard";
import type { Card } from "@/lib/engine";
import { cardKey } from "@/lib/engine";
import type { RummyState } from "@/lib/games/rummy";

interface Props {
  state: RummyState;
  myId: string;
  onAction: (action: string, payload?: Record<string, unknown>) => void;
}

export function RummyTable({ state, myId, onAction }: Props) {
  const [selected, setSelected] = useState<string[]>([]);
  const me = state.players.find((player) => player.id === myId);
  const myTurn = state.currentPlayerIndex === state.players.findIndex((p) => p.id === myId);
  const discardTop = state.discardPile[state.discardPile.length - 1];
  const otherPlayers = state.players.filter((p) => p.id !== myId);

  const hand = useMemo(() => [...(me?.cards ?? [])].sort((a, b) => b.value - a.value || a.suit.localeCompare(b.suit)), [me?.cards]);

  function toggle(card: Card) {
    const key = cardKey(card);
    setSelected((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }

  function selectedCards(): Card[] {
    return hand.filter((card) => selected.includes(cardKey(card)));
  }

  function send(action: string, payload?: Record<string, unknown>) {
    onAction(action, payload);
    setSelected([]);
  }

  return (
    <div className="x-felt-table relative overflow-hidden rounded-[2.5rem] border border-white/10 p-5 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="x-tag">Round {state.round}</span>
          <span className="text-sm font-semibold text-amber-200">{state.message}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="x-label">Wild joker</span>
          <span className="rounded-md border border-amber-400/40 bg-amber-400/10 px-2 py-1 text-xs font-bold text-amber-200">
            {state.wildCard.label} · all {state.wildCard.rank}s
          </span>
        </div>
      </div>

      {/* Opponents */}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {otherPlayers.map((player) => (
          <div key={player.id} className="w-40 rounded-xl border border-white/10 bg-black/20 p-3">
            <div className="flex items-center justify-between">
              <span className="truncate text-xs font-semibold text-white">{player.name}{player.isBot && <span className="ml-1 text-[9px] text-slate-500">BOT</span>}</span>
              <span className="font-mono text-[10px] text-slate-400">{player.cards.length}c</span>
            </div>
            <div className="mt-2 flex -space-x-4">
              {player.cards.slice(0, 5).map((card, i) => (
                <PlayingCard key={i} card={card} size="xs" hidden staticCard className="!w-8" />
              ))}
            </div>
            <div className="mt-2 space-y-1">
              {player.melds.map((meld, i) => (
                <div key={i} className="truncate rounded bg-emerald-400/10 px-1.5 py-0.5 text-[10px] text-emerald-200">
                  {meld.map((c) => c.label).join(" ")}
                </div>
              ))}
              {player.declared && <div className="text-[10px] font-bold text-gold-300">Declared!</div>}
            </div>
          </div>
        ))}
      </div>

      {/* Piles */}
      <div className="mt-6 flex items-center justify-center gap-8">
        <button
          className="flex flex-col items-center gap-2 disabled:opacity-40"
          disabled={!myTurn || state.phase !== "draw"}
          onClick={() => send("draw-deck")}
        >
          <span className="grid h-24 w-[4.25rem] place-items-center rounded-lg border-[3px] border-white bg-blue-800 shadow-card">
            <Sparkles className="h-6 w-6 text-white/70" aria-hidden="true" />
          </span>
          <span className="x-label">Draw · {state.deck.length}</span>
        </button>
        <button
          className="flex flex-col items-center gap-2 disabled:opacity-40"
          disabled={!myTurn || state.phase !== "draw" || !discardTop}
          onClick={() => send("draw-discard")}
        >
          {discardTop ? <PlayingCard card={discardTop} size="md" staticCard highlight /> : <div className="h-24 w-[4.25rem] rounded-lg border border-dashed border-white/20" />}
          <span className="x-label">Pick up</span>
        </button>
      </div>

      {/* My hand */}
      <div className="mt-6 rounded-2xl border border-white/10 bg-black/25 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-gold-200">Your hand {me?.drawnCard && <span className="ml-1 text-xs text-amber-300">+ drawn {me.drawnCard.label}</span>}</p>
            <p className="mt-1 text-[11px] text-slate-500">Click cards to select them for a meld or discard.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="x-btn-ghost !px-3 !py-2 !text-xs" onClick={() => send("sort")}>
              <Layers3 className="h-3.5 w-3.5" /> Sort
            </button>
            <button
              className="x-btn-ghost !px-3 !py-2 !text-xs"
              disabled={!myTurn || state.phase !== "discard" || selected.length === 0}
              onClick={() => send("discard", { card: selectedCards()[0] })}
            >
              <Trash2 className="h-3.5 w-3.5" /> Discard
            </button>
            <button
              className="x-btn-ghost !px-3 !py-2 !text-xs"
              disabled={!myTurn || state.phase !== "discard" || selected.length < 3}
              onClick={() => send("meld", { cards: selectedCards() })}
            >
              Meld {selected.length ? `(${selected.length})` : ""}
            </button>
            <button
              className="x-btn-primary !px-3 !py-2 !text-xs"
              disabled={!myTurn || state.phase !== "discard"}
              onClick={() => send("declare")}
            >
              Declare
            </button>
          </div>
        </div>

        <div className="scrollbar-thin mt-4 flex min-h-[7rem] flex-wrap gap-1.5 overflow-x-auto pb-2">
          {hand.map((card) => (
            <PlayingCard
              key={cardKey(card)}
              card={card}
              size="sm"
              staticCard
              clickable={myTurn}
              disabled={!myTurn}
              highlight={selected.includes(cardKey(card))}
              onClick={() => toggle(card)}
            />
          ))}
        </div>

        {me && me.melds.length > 0 && (
          <div className="mt-4 space-y-2 border-t border-white/10 pt-4">
            <p className="x-label">Your melds</p>
            {me.melds.map((meld, i) => (
              <div key={i} className="flex gap-1">
                <CardRow cards={meld} size="xs" staticCard />
              </div>
            ))}
          </div>
        )}
      </div>

      {state.phase === "finished" && (
        <div className="mt-5 flex flex-col items-center gap-3">
          <p className="text-sm font-semibold text-gold-200">{state.message}</p>
          <button className="x-btn-ghost !px-4 !py-2 !text-xs" onClick={() => send("new-round")}>
            <RotateCcw className="h-3.5 w-3.5" /> Play again
          </button>
        </div>
      )}
      {state.phase === "draw" && state.players.every((p) => p.cards.length === 0) && (
        <button className="x-btn-primary mt-5" onClick={() => send("start")}>
          <Play className="h-4 w-4" /> Deal 13 cards
        </button>
      )}
    </div>
  );
}
