import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Bot, Check, Users } from "lucide-react";
import { GameIcon } from "@/components/GameIcon";
import { GAMES } from "@/lib/games/meta";

export function generateStaticParams() {
  return Object.keys(GAMES).map((slug) => ({ slug }));
}

export default async function GamePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const game = GAMES[slug];
  if (!game || !game.available) notFound();

  return (
    <div className="x-container py-12 sm:py-16">
      <Link href="/#games" className="inline-flex items-center gap-2 text-sm text-slate-400 transition-colors hover:text-gold-300">
        <ArrowLeft className="h-4 w-4" /> All games
      </Link>

      <div className={`mt-8 rounded-3xl border border-white/10 bg-gradient-to-br ${game.accent} x-panel p-8 sm:p-12`}>
        <div className="flex flex-wrap items-start gap-6">
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl border border-white/10 bg-felt-950/60 font-display text-3xl text-gold-300">
            <GameIcon icon={game.icon} className="h-8 w-8" />
          </span>
          <div>
            <p className="x-label">Choose your play mode</p>
            <h1 className="mt-2 font-display text-4xl font-bold text-white sm:text-5xl">{game.name}</h1>
            <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-300">{game.description}</p>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap gap-2">
          {game.rules.map((rule) => (
            <span key={rule} className="x-tag">
              <Check className="h-3 w-3 text-emerald-400" /> {rule}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-8 grid gap-5 md:grid-cols-2">
        <Link
          href={`/play/${slug}`}
          className={`group rounded-2xl border border-white/10 bg-white/[0.035] p-8 transition-all hover:-translate-y-1 hover:border-gold-400/50 hover:shadow-glow ${game.ring}`}
        >
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-emerald-400/10 text-emerald-300">
            <Bot className="h-6 w-6" />
          </span>
          <h2 className="mt-6 font-display text-2xl font-bold text-white">Vs Computer</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-400">
            Sit down with strategy-driven bots. Instant start, no setup, no waiting. Perfect for learning the rules.
          </p>
          <ul className="mt-5 space-y-2 text-xs text-slate-400">
            <li>· Bots use hand strength and pot odds</li>
            <li>· Adjustable seating, {game.minPlayers}–{game.maxPlayers} players</li>
            <li>· Runs entirely on the shared engine</li>
          </ul>
          <span className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-gold-300">
            Start a local table <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </span>
        </Link>

        <Link
          href={`/room/new?game=${slug}`}
          className={`group rounded-2xl border border-white/10 bg-white/[0.035] p-8 transition-all hover:-translate-y-1 hover:border-sky-400/50 ${game.ring}`}
        >
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-sky-400/10 text-sky-300">
            <Users className="h-6 w-6" />
          </span>
          <h2 className="mt-6 font-display text-2xl font-bold text-white">Vs Friends</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-400">
            Create a room, get a six-character code and a shareable link. Friends join on the same Vercel URL — no
            account needed.
          </p>
          <ul className="mt-5 space-y-2 text-xs text-slate-400">
            <li>· Supabase Realtime broadcast sync</li>
            <li>· Bots can fill empty seats</li>
            <li>· Every move validated by the API</li>
          </ul>
          <span className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-sky-300">
            Create a room <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </span>
        </Link>
      </div>

      <p className="mt-8 text-center text-xs text-slate-500">
        ShuffleX · one deck engine, every card game · built for a college mini project
      </p>
    </div>
  );
}
