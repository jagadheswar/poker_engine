"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CircleHelp, X } from "lucide-react";

export function HelpModal() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        className="x-btn-ghost !h-9 !w-9 !p-0"
        onClick={() => setOpen(true)}
        aria-label="Open help"
        title="Help"
      >
        <CircleHelp className="h-4 w-4" aria-hidden="true" />
      </button>

      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label="ShuffleX help" onClick={() => setOpen(false)}>
          <div className="x-panel w-full max-w-lg p-6 sm:p-8" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="x-label">Quick help</p>
                <h2 className="mt-1 font-display text-2xl font-bold text-white">How ShuffleX works</h2>
              </div>
              <button type="button" className="x-btn-ghost !h-9 !w-9 !p-0" onClick={() => setOpen(false)} aria-label="Close help" title="Close">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <ul className="mt-6 space-y-3 text-sm leading-relaxed text-slate-300">
              <li><span className="font-semibold text-gold-300">1. Pick a game</span> — Blackjack, Texas Hold&apos;em or Indian Rummy.</li>
              <li><span className="font-semibold text-gold-300">2. Choose a mode</span> — play the bots locally, or create a room for friends.</li>
              <li><span className="font-semibold text-gold-300">3. Take a seat</span> — gold chips are used to bet; your stack starts at 1,000.</li>
              <li><span className="font-semibold text-gold-300">4. Act on your turn</span> — the glowing seat and action buttons show when it is you.</li>
            </ul>
            <p className="mt-6 text-xs text-slate-400">
              Step-by-step tutorials for each game are being added next. For now, the game pages list the core rules.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link href="/#games" className="x-btn-primary !px-4 !py-2 !text-xs" onClick={() => setOpen(false)}>Browse games</Link>
              <button type="button" className="x-btn-ghost !px-4 !py-2 !text-xs" onClick={() => setOpen(false)}>Got it</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
