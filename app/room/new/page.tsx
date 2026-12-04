import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { NewRoomForm } from "@/components/NewRoomForm";
import { GAMES } from "@/lib/games/meta";

export default async function NewRoomPage({ searchParams }: { searchParams: Promise<{ game?: string }> }) {
  const { game } = await searchParams;
  const meta = GAMES[game ?? ""] ?? GAMES.blackjack;

  return (
    <div className="x-container max-w-3xl py-12 sm:py-16">
      <Link href={`/game/${meta.slug}`} className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-gold-300">
        <ArrowLeft className="h-4 w-4" /> Back to {meta.name}
      </Link>
      <div className="mt-8">
        <p className="x-label">Vs friends</p>
        <h1 className="mt-2 font-display text-4xl font-bold text-white">Create a room</h1>
        <p className="mt-3 text-sm text-slate-400">
          We&apos;ll generate a short code and a link. Share it with friends — they join straight into your {meta.name} table.
        </p>
      </div>
      <Suspense fallback={<div className="mt-8 h-80 animate-pulse rounded-2xl bg-white/5" />}>
        <NewRoomForm game={meta.slug} maxPlayers={meta.maxPlayers} />
      </Suspense>
    </div>
  );
}
