import Link from "next/link";
import { ArrowRight, Boxes, Cpu, Layers3, Radio, ShieldCheck, Sparkles } from "lucide-react";
import { GameIcon } from "@/components/GameIcon";
import { PlayingCard } from "@/components/PlayingCard";
import { cardFromString } from "@/lib/engine";

const games = [
  {
    slug: "blackjack",
    name: "Blackjack",
    icon: "♠",
    blurb: "Hit, stand, double and split against a dealer who stands on 17. Six-deck shoe, 3:2 naturals.",
    tags: ["Basic strategy bot", "Multi-deck shoe"],
    accent: "from-emerald-500/20 to-transparent",
    available: true,
    players: "1–4",
  },
  {
    slug: "poker",
    name: "Texas Hold'em",
    icon: "♥",
    blurb: "Blinds, betting rounds, flop to river, side pots and a showdown powered by a 7-card evaluator.",
    tags: ["Pot odds bot", "Side pots"],
    accent: "from-rose-500/20 to-transparent",
    available: true,
    players: "2–6",
  },
  {
    slug: "rummy",
    name: "Indian Rummy",
    icon: "♦",
    blurb: "13 cards, draw and discard, pure and impure sequences, sets, joker wilds and a verified declaration.",
    tags: ["Joker rules", "Meld validator"],
    accent: "from-amber-500/20 to-transparent",
    available: true,
    players: "2–4",
  },
  {
    slug: "gin",
    name: "Gin Rummy",
    icon: "♣",
    blurb: "Ten-card hand, knock, lay off and bonus scoring — built on the same meld primitives.",
    tags: ["Coming soon"],
    accent: "from-sky-500/10 to-transparent",
    available: false,
    players: "2",
  },
  {
    slug: "teenpatti",
    name: "Teen Patti",
    icon: "🂡",
    blurb: "Three-card showdown with trails, pure sequences, colours and pairs from one shared evaluator.",
    tags: ["Coming soon"],
    accent: "from-violet-500/10 to-transparent",
    available: false,
    players: "3–6",
  },
];

const features = [
  {
    icon: Layers3,
    title: "Pure TypeScript core",
    body: "Cards, decks, shoes, hands and evaluators live in /lib/engine — no React, fully unit-tested with Vitest.",
  },
  {
    icon: Boxes,
    title: "One evaluator, many games",
    body: "Poker ranks, Blackjack totals and Rummy melds share the same Card and Hand primitives. No duplicated rules.",
  },
  {
    icon: Radio,
    title: "Rooms without accounts",
    body: "Create a six-character code, share the link, and friends join on the same Vercel URL via Supabase Realtime.",
  },
  {
    icon: ShieldCheck,
    title: "Server-validated moves",
    body: "Every action runs through an API route before it is broadcast, so clients can only send legal moves.",
  },
];

export default function HomePage() {
  const showCards = [cardFromString("AS"), cardFromString("KH"), cardFromString("10D")];

  return (
    <>
      {/* Hero */}
      <section className="x-container relative overflow-hidden pb-16 pt-16 sm:pt-24">
        <div className="pointer-events-none absolute -left-32 top-10 h-72 w-72 rounded-full bg-felt-600/20 blur-3xl" />
        <div className="pointer-events-none absolute -right-24 top-0 h-80 w-80 rounded-full bg-gold-500/10 blur-3xl" />
        <div className="relative grid items-center gap-14 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="animate-fade-up">
            <span className="x-tag">
              <Sparkles className="h-3.5 w-3.5 text-gold-400" /> v1.0 · college mini project
            </span>
            <h1 className="mt-6 font-display text-5xl font-bold leading-[1.05] tracking-tight text-white sm:text-6xl lg:text-7xl">
              One deck engine.
              <br />
              <span className="bg-gradient-to-r from-gold-300 via-gold-500 to-emerald-300 bg-clip-text text-transparent">
                Every card game.
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-300">
              <span className="font-semibold text-white">ShuffleX</span> is a single, tested card engine wrapped in a
              playable table. Shuffle a shoe, evaluate a hand, bet a pot — then take a seat at Blackjack, Hold&apos;em or
              Indian Rummy.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/game/blackjack" className="x-btn-primary">
                Play Blackjack <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="#engine" className="x-btn-ghost">
                Explore the engine
              </Link>
            </div>
            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-400">
              <span>◆ Next.js + TypeScript</span>
              <span>◆ Tailwind + Framer Motion</span>
              <span>◆ Supabase Realtime</span>
              <span>◆ Vitest</span>
            </div>
          </div>

          <div className="relative hidden h-[420px] lg:block" aria-hidden="true">
            <div className="absolute inset-0 rounded-[3rem] border border-white/5 bg-gradient-to-br from-felt-800/40 to-felt-950/60" />
            <div className="absolute left-1/2 top-1/2 h-64 w-64 -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-gold-400/20" />
            {showCards.map((card, i) => (
              <div
                key={card.label}
                className="absolute left-1/2 top-1/2"
                style={{ transform: `translate(-50%, -50%) translateX(${(i - 1) * 78}px) rotate(${(i - 1) * 12}deg)`, zIndex: i + 1 }}
              >
                <PlayingCard card={card} size="lg" staticCard />
              </div>
            ))}
            <div className="absolute bottom-8 left-1/2 -translate-x-1/2 rounded-full border border-white/10 bg-felt-950/80 px-4 py-2 font-mono text-xs text-gold-300">
              52 cards · 1 engine · ∞ games
            </div>
          </div>
        </div>
      </section>

      {/* Games */}
      <section id="games" className="x-container scroll-mt-24 py-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="x-label">Pick a table</p>
            <h2 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">Choose your game</h2>
          </div>
          <p className="max-w-md text-sm text-slate-400">
            Start with a bot, or create a room and invite friends. Every game uses the very same deck engine.
          </p>
        </div>

        <div className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {games.map((game) => (
            <Link
              key={game.slug}
              href={game.available ? `/game/${game.slug}` : "#"}
              className={`group relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br ${game.accent} x-panel p-6 transition-all hover:-translate-y-1 hover:border-gold-400/40 hover:shadow-glow ${game.available ? "" : "pointer-events-none opacity-60"}`}
            >
              <div className="flex items-start justify-between">
                <span className="grid h-12 w-12 place-items-center rounded-xl border border-white/10 bg-felt-950/50 text-2xl text-gold-300">
                  <GameIcon icon={game.icon} className="h-6 w-6" />
                </span>
                <span className="x-tag !px-2 !py-0.5 !text-[10px]">{game.players} players</span>
              </div>
              <h3 className="mt-5 font-display text-xl font-bold text-white group-hover:text-gold-200">{game.name}</h3>
              <p className="mt-2 min-h-[3.5rem] text-sm leading-relaxed text-slate-400">{game.blurb}</p>
              <div className="mt-5 flex flex-wrap gap-2">
                {game.tags.map((tag) => (
                  <span key={tag} className="rounded-md bg-white/5 px-2 py-1 text-[10px] font-medium text-slate-300">
                    {tag}
                  </span>
                ))}
              </div>
              <div className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-gold-300">
                {game.available ? "Choose play mode" : "Coming soon"} <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Engine */}
      <section id="engine" className="x-container scroll-mt-24 py-14">
        <div className="x-panel overflow-hidden p-8 sm:p-12">
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <p className="x-label">Under the hood</p>
              <h2 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">Built as an engine first.</h2>
              <p className="mt-4 text-sm leading-relaxed text-slate-400">
                The game rules never touch React. That means the same evaluator powers the UI, the bots and the
                server-side move validator — and every rule has a unit test behind it.
              </p>
              <div className="mt-6 rounded-xl border border-white/10 bg-felt-950/60 p-4 font-mono text-xs leading-6 text-slate-300">
                <span className="text-emerald-400">lib/engine/</span>
                <br />├── deck.ts <span className="text-slate-500"># Fisher–Yates, shoe</span>
                <br />├── poker.ts <span className="text-slate-500"># 10 ranks, best 5 of 7</span>
                <br />├── blackjack.ts <span className="text-slate-500"># soft/hard totals</span>
                <br />├── rummy.ts <span className="text-slate-500"># sets, runs, jokers</span>
                <br />└── bank.ts <span className="text-slate-500"># pots, side pots, payouts</span>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {features.map(({ icon: Icon, title, body }) => (
                <div key={title} className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
                  <Icon className="h-5 w-5 text-gold-400" />
                  <h3 className="mt-4 text-sm font-semibold text-white">{title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Multiplayer */}
      <section id="multiplayer" className="x-container scroll-mt-24 py-14">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div className="x-panel relative min-h-[280px] overflow-hidden p-8">
            <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-gold-500/10 blur-2xl" />
            <p className="x-label">Vs friends</p>
            <h3 className="mt-3 font-display text-2xl font-bold text-white">A code is all you need.</h3>
            <p className="mt-3 max-w-md text-sm text-slate-400">
              Create a room, get a short code and a link on the same Vercel domain. Friends join, bots fill empty seats,
              and every move is validated on the server before Supabase broadcasts it.
            </p>
            <div className="mt-6 space-y-2">
              {["Create room → 6-character code", "Share link → friends join instantly", "Realtime sync → no login required"].map((line) => (
                <div key={line} className="flex items-center gap-3 text-sm text-slate-300">
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-emerald-400/15 text-xs text-emerald-300">✓</span>
                  {line}
                </div>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
              <Cpu className="h-6 w-6 text-emerald-300" />
              <h4 className="mt-4 font-semibold text-white">Vs computer</h4>
              <p className="mt-2 text-sm text-slate-400">Basic strategy for Blackjack, hand strength and pot odds for poker, meld-aware Rummy bots.</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
              <Radio className="h-6 w-6 text-sky-300" />
              <h4 className="mt-4 font-semibold text-white">Realtime rooms</h4>
              <p className="mt-2 text-sm text-slate-400">Supabase Realtime Broadcast keeps every seat in sync. No persistent WebSocket server needed on Vercel.</p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
