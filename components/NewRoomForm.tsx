"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, Users } from "lucide-react";

export function NewRoomForm({ game, maxPlayers }: { game: string; maxPlayers: number }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [bots, setBots] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function create() {
    if (!name.trim()) {
      setError("Enter a display name first.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          game,
          mode: "friends",
          host: { id: `player-${Math.random().toString(36).slice(2, 10)}`, name: name.trim() },
          botCount: bots,
        }),
      });
      const data = (await response.json()) as { room?: { code: string }; error?: string };
      if (!response.ok || !data.room) throw new Error(data.error ?? "Could not create the room.");
      router.push(`/room/${data.room.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setLoading(false);
    }
  }

  return (
    <div className="x-panel mt-8 p-6 sm:p-8">
      <label className="x-label" htmlFor="player-name">Your display name</label>
      <input
        id="player-name"
        className="x-input mt-2"
        placeholder="e.g. Ravi"
        maxLength={18}
        value={name}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => event.key === "Enter" && create()}
      />

      <div className="mt-7">
        <div className="flex items-center justify-between">
          <span className="x-label">Bot opponents</span>
          <span className="text-sm font-semibold text-gold-300">{bots}</span>
        </div>
        <input
          type="range"
          min={0}
          max={Math.max(0, maxPlayers - 1)}
          value={bots}
          onChange={(event) => setBots(Number(event.target.value))}
          className="mt-3 w-full accent-gold-500"
        />
        <p className="mt-2 flex items-center gap-2 text-xs text-slate-500">
          <Users className="h-3.5 w-3.5" /> Empty seats can be filled with bots later too.
        </p>
      </div>

      {error && <p className="mt-6 rounded-lg border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</p>}

      <button className="x-btn-primary mt-7 w-full" onClick={create} disabled={loading}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
        {loading ? "Creating room…" : "Create room"}
      </button>
      <p className="mt-4 text-center text-xs text-slate-500">
        No login, no password — just a shareable code.
      </p>
    </div>
  );
}
