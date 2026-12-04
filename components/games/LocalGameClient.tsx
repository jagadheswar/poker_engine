"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RotateCcw } from "lucide-react";
import type { GameSlug } from "@/lib/rooms/types";
import type { BJState } from "@/lib/games/blackjack";
import type { HoldemState } from "@/lib/games/poker";
import type { RummyState } from "@/lib/games/rummy";
import { createBlackjackGame } from "@/lib/games/blackjack";
import { createHoldemGame } from "@/lib/games/poker";
import { createRummyGame } from "@/lib/games/rummy";
import { applyGameAction } from "@/lib/games/validate";
import { useBotDriver } from "@/lib/hooks/useBotDriver";
import { GAMES } from "@/lib/games/meta";
import { BlackjackTable } from "./BlackjackTable";
import { PokerTable } from "./PokerTable";
import { RummyTable } from "./RummyTable";

const MY_ID = "you";
const BOTS = [
  { id: "bot-nova", name: "Nova" },
  { id: "bot-river", name: "River" },
  { id: "bot-ace", name: "Ace" },
  { id: "bot-joker", name: "Joker" },
  { id: "bot-suit", name: "Suit" },
];

export function LocalGameClient({ slug }: { slug: string }) {
  const game = slug as GameSlug;
  const meta = GAMES[slug];
  const [state, setState] = useState<unknown>(null);
  const [error, setError] = useState("");
  const [betAmount, setBetAmount] = useState(10);
  const [roundKey, setRoundKey] = useState(0);
  const stateRef = useRef<unknown>(null);

  const initialise = useCallback(() => {
    const botCount = slug === "poker" ? 2 : slug === "blackjack" ? 2 : 2;
    const players = [
      { id: MY_ID, name: "You", isBot: false, stack: 1000 },
      ...BOTS.slice(0, botCount).map((bot) => ({ ...bot, isBot: true, stack: 1000 })),
    ];
    let next: unknown;
    if (slug === "blackjack") next = createBlackjackGame({ players, decks: 6 });
    else if (slug === "poker") next = createHoldemGame({ players, blinds: { sb: 5, bb: 10 } });
    else if (slug === "rummy") next = createRummyGame({ players: players.map(({ id, name, isBot }) => ({ id, name, isBot })) });
    else return;
    stateRef.current = next;
    setState(next);
    setError("");
    setRoundKey((key) => key + 1);
  }, [slug]);

  useEffect(() => {
    initialise();
  }, [initialise]);

  const dispatch = useCallback(
    (action: string, payload: Record<string, unknown> = {}) => {
      const current = stateRef.current;
      if (!current) return;
      const { playerId: rawPlayerId, ...rest } = payload;
      const playerId = typeof rawPlayerId === "string" ? rawPlayerId : MY_ID;
      try {
        const next = applyGameAction(game, current, playerId, action, rest);
        stateRef.current = next;
        setState(next);
        setError("");
      } catch (err) {
        setError(err instanceof Error ? err.message : "That move is not allowed.");
      }
    },
    [game],
  );

  useBotDriver({ game, state, dispatch, enabled: state !== null });

  return (
    <div className="x-container py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href={`/game/${slug}`} className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-gold-300">
            <ArrowLeft className="h-4 w-4" /> Change mode
          </Link>
          <h1 className="mt-3 font-display text-3xl font-bold text-white">
            {meta?.name ?? "Game"} <span className="text-slate-500">· Vs Computer</span>
          </h1>
          <p className="mt-1 text-sm text-slate-400">Bots use the same engine as you. No sign-up, no waiting.</p>
        </div>
        <button className="x-btn-ghost !px-4 !py-2 !text-xs" onClick={initialise}>
          <RotateCcw className="h-3.5 w-3.5" /> Restart table
        </button>
      </div>

      {error && (
        <p className="mb-4 rounded-lg border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {error}
        </p>
      )}

      {!state ? (
        <div className="x-felt-table h-96 animate-pulse rounded-[2rem]" />
      ) : slug === "blackjack" ? (
        <BlackjackTable
          key={roundKey}
          state={state as BJState}
          myId={MY_ID}
          onAction={dispatch}
          betAmount={betAmount}
          setBetAmount={setBetAmount}
        />
      ) : slug === "poker" ? (
        <PokerTable key={roundKey} state={state as HoldemState} myId={MY_ID} onAction={dispatch} />
      ) : slug === "rummy" ? (
        <RummyTable key={roundKey} state={state as RummyState} myId={MY_ID} onAction={dispatch} />
      ) : (
        <p className="x-panel p-8 text-center text-slate-400">This game is coming soon.</p>
      )}
    </div>
  );
}
