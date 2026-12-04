"use client";

import Link from "next/link";
import clsx from "clsx";
import { Heart, Spade } from "lucide-react";

export function Brand({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <Link href="/" className={clsx("group inline-flex items-center gap-2.5", className)} aria-label="ShuffleX home">
      <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-gold-300 to-gold-600 text-felt-950 shadow-glow transition-transform group-hover:rotate-6">
        <Spade className="h-5 w-5 -rotate-6" strokeWidth={2.5} aria-hidden="true" />
        <Heart className="absolute -bottom-1 -right-1 h-3.5 w-3.5 rotate-12 fill-rose-500 text-rose-500 drop-shadow" aria-hidden="true" />
      </span>
      <span className="font-display text-xl font-bold tracking-tight text-white">
        Shuffle<span className="text-gold-400">X</span>
      </span>
      {!compact && <span className="hidden self-end pb-0.5 text-[10px] uppercase tracking-[0.2em] text-slate-500 sm:block">deck engine</span>}
    </Link>
  );
}
