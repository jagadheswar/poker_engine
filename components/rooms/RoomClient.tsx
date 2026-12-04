"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Check, Copy, Loader2, Radio, Users } from "lucide-react";
import type { Room } from "@/lib/rooms/types";
import { subscribeToRoom, type RoomChannel, type RoomChannelMessage } from "@/lib/supabase/channel";
import { useBotDriver } from "@/lib/hooks/useBotDriver";
import { GAMES } from "@/lib/games/meta";
import type { BJState } from "@/lib/games/blackjack";
import type { HoldemState } from "@/lib/games/poker";
import type { RummyState } from "@/lib/games/rummy";
import { BlackjackTable } from "@/components/games/BlackjackTable";
import { PokerTable } from "@/components/games/PokerTable";
import { RummyTable } from "@/components/games/RummyTable";

const playerKey = (code: string) => `shufflex:player:${code}`;

export function RoomClient({ code }: { code: string }) {
  const [room, setRoom] = useState<Room | null>(null);
  const [myId, setMyId] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [betAmount, setBetAmount] = useState(10);
  const [transport, setTransport] = useState<"supabase" | "local" | null>(null);
  const channelRef = useRef<RoomChannel | null>(null);
  const roomRef = useRef<Room | null>(null);

  const updateRoom = useCallback((next: Room) => {
    roomRef.current = next;
    setRoom(next);
  }, []);

  useEffect(() => {
    const stored = typeof window !== "undefined" ? window.localStorage.getItem(playerKey(code)) : null;
    if (stored) setMyId(stored);

    fetch(`/api/rooms/${code}`)
      .then((response) => response.json() as Promise<{ room?: Room; error?: string }>)
      .then((data) => {
        if (!data.room) throw new Error(data.error ?? "Room not found");
        updateRoom(data.room);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load room"))
      .finally(() => setLoading(false));

    const channel = subscribeToRoom(code, (message: RoomChannelMessage) => {
      if (message.kind === "state" && message.state !== undefined) {
        const current = roomRef.current;
        if (!current) return;
        if (message.version !== undefined && message.version < current.version) return;
        updateRoom({ ...current, state: message.state, version: message.version ?? current.version + 1 });
      }
      if (message.kind === "presence" && message.players) {
        const current = roomRef.current;
        if (current) updateRoom({ ...current, players: message.players });
      }
    });
    channelRef.current = channel;
    setTransport(channel.transport);
    return () => {
      void channel.unsubscribe();
      channelRef.current = null;
    };
  }, [code, updateRoom]);

  const dispatch = useCallback(
    async (action: string, payload: Record<string, unknown> = {}) => {
      const { playerId: rawPlayerId, ...rest } = payload;
      const playerId = typeof rawPlayerId === "string" ? rawPlayerId : myId;
      if (!playerId) return;
      try {
        const response = await fetch(`/api/rooms/${code}/move`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playerId, action, payload: rest }),
        });
        const data = (await response.json()) as { ok: boolean; error?: string; state?: unknown; version?: number };
        if (!response.ok || !data.ok) {
          setError(data.error ?? "That move was rejected.");
          return;
        }
        setError("");
        const current = roomRef.current;
        if (current) {
          updateRoom({ ...current, state: data.state ?? current.state, version: data.version ?? current.version + 1 });
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not send move");
      }
    },
    [code, myId, updateRoom],
  );

  const joined = Boolean(room && myId && room.players.some((player) => player.id === myId));
  const isHost = room?.hostId === myId;
  useBotDriver({
    game: (room?.game ?? "blackjack") as Room["game"],
    state: room?.state ?? null,
    dispatch: (action, payload) => void dispatch(action, payload),
    enabled: joined && isHost && Boolean(room?.state),
  });

  async function join() {
    if (!name.trim()) {
      setError("Enter a display name to join.");
      return;
    }
    setLoading(true);
    try {
      const id = `player-${Math.random().toString(36).slice(2, 10)}`;
      const response = await fetch(`/api/rooms/${code}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerId: id, name: name.trim() }),
      });
      const data = (await response.json()) as { room?: Room; error?: string };
      if (!response.ok || !data.room) throw new Error(data.error ?? "Could not join room");
      window.localStorage.setItem(playerKey(code), id);
      setMyId(id);
      updateRoom(data.room);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join room");
    } finally {
      setLoading(false);
    }
  }

  async function copyLink() {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  if (loading && !room) {
    return <div className="x-container py-16"><div className="h-96 animate-pulse rounded-3xl bg-white/5" /></div>;
  }
  if (!room) {
    return (
      <div className="x-container max-w-xl py-20 text-center">
        <h1 className="font-display text-3xl font-bold text-white">Room unavailable</h1>
        <p className="mt-3 text-sm text-rose-200">{error || "This room does not exist."}</p>
        <Link href="/" className="x-btn-ghost mt-8">Back home</Link>
      </div>
    );
  }

  const meta = GAMES[room.game];
  const state = room.state;

  return (
    <div className="x-container py-10">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href={`/game/${room.game}`} className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-gold-300">
            <ArrowLeft className="h-4 w-4" /> Game info
          </Link>
          <h1 className="mt-3 font-display text-3xl font-bold text-white">
            {meta?.name ?? room.game} <span className="text-slate-500">· Friends room</span>
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <div className="rounded-xl border border-gold-400/30 bg-felt-950/60 px-4 py-2 text-center">
            <p className="x-label">Room code</p>
            <p className="font-mono text-xl font-bold tracking-[0.2em] text-gold-300">{room.code}</p>
          </div>
          <button className="x-btn-ghost !px-3 !py-2" onClick={copyLink} aria-label="Copy invite link">
            {copied ? <Check className="h-4 w-4 text-emerald-300" /> : <Copy className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {room.players.map((player) => (
            <span
              key={player.id}
              className={`x-tag ${player.id === myId ? "!border-gold-400/50 !text-gold-200" : ""}`}
            >
              <Users className="h-3 w-3" /> {player.name}
              {player.isBot && <span className="text-[9px] text-slate-500">bot</span>}
              {player.id === room.hostId && <span className="text-[9px] text-emerald-300">host</span>}
            </span>
          ))}
        </div>
        <span className="x-tag">
          <Radio className="h-3 w-3 text-emerald-300" /> {transport === "supabase" ? "Supabase Realtime" : "Local room sync"}
        </span>
      </div>

      {error && (
        <p className="mb-4 rounded-lg border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</p>
      )}

      <AnimatePresence mode="wait">
        {!joined ? (
          <motion.div key="join" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="x-panel max-w-xl p-8">
            <h2 className="font-display text-2xl font-bold text-white">Join this table</h2>
            <p className="mt-2 text-sm text-slate-400">Pick a display name. No account needed.</p>
            <input className="x-input mt-5" placeholder="Your name" value={name} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => event.key === "Enter" && join()} />
            <button className="x-btn-primary mt-4 w-full" onClick={join} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Join room
            </button>
          </motion.div>
        ) : state === null || state === undefined ? (
          <motion.div key="setup" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="x-panel max-w-xl p-8">
            <h2 className="font-display text-2xl font-bold text-white">Table is ready</h2>
            <p className="mt-2 text-sm text-slate-400">
              {isHost ? "Set up the shoe/deck and deal the first hand when everyone has arrived." : "Waiting for the host to set up the table…"}
            </p>
            {isHost && (
              <button className="x-btn-primary mt-6" onClick={() => void dispatch("init")}>Set up table</button>
            )}
          </motion.div>
        ) : room.game === "blackjack" ? (
          <motion.div key="blackjack" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <BlackjackTable state={state as BJState} myId={myId} onAction={(a, p) => void dispatch(a, p)} betAmount={betAmount} setBetAmount={setBetAmount} />
          </motion.div>
        ) : room.game === "poker" ? (
          <motion.div key="poker" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <PokerTable state={state as HoldemState} myId={myId} onAction={(a, p) => void dispatch(a, p)} />
          </motion.div>
        ) : room.game === "rummy" ? (
          <motion.div key="rummy" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <RummyTable state={state as RummyState} myId={myId} onAction={(a, p) => void dispatch(a, p)} />
          </motion.div>
        ) : (
          <p key="soon" className="x-panel p-8 text-center text-slate-400">This game is coming soon.</p>
        )}
      </AnimatePresence>
    </div>
  );
}
