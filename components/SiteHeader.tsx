"use client";

import Link from "next/link";
import { Activity, Volume2, VolumeX } from "lucide-react";
import { Brand } from "./Brand";
import { HelpModal } from "./HelpModal";
import { useSound } from "./SoundProvider";

const nav = [
  { href: "/#games", label: "Games" },
  { href: "/#engine", label: "Engine" },
  { href: "/#multiplayer", label: "Multiplayer" },
];

export function SiteHeader() {
  const { muted, toggle } = useSound();

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-felt-950/80 backdrop-blur-xl">
      <div className="x-container flex h-16 items-center justify-between">
        <Brand />
        <nav className="hidden items-center gap-7 md:flex" aria-label="Main navigation">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} className="text-sm text-slate-300 transition-colors hover:text-gold-300">
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <span className="hidden rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-[11px] font-semibold text-emerald-300 sm:inline-flex">
            <Activity className="mr-1 h-3 w-3" aria-hidden="true" /> engine online
          </span>
          <button
            type="button"
            className="x-btn-ghost !h-9 !w-9 !p-0"
            onClick={toggle}
            aria-label={muted ? "Turn sound on" : "Turn sound off"}
            aria-pressed={!muted}
            title={muted ? "Sound off" : "Sound on"}
          >
            {muted ? <VolumeX className="h-4 w-4" aria-hidden="true" /> : <Volume2 className="h-4 w-4" aria-hidden="true" />}
          </button>
          <HelpModal />
          <Link href="/game/blackjack" className="x-btn-primary !px-4 !py-2" aria-label="Play Blackjack now">
            Play now
          </Link>
        </div>
      </div>
    </header>
  );
}
