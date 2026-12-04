import { Suspense } from "react";
import { notFound } from "next/navigation";
import { LocalGameClient } from "@/components/games/LocalGameClient";
import { GAMES } from "@/lib/games/meta";

export function generateStaticParams() {
  return Object.keys(GAMES).map((slug) => ({ slug }));
}

export default async function PlayPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!GAMES[slug]?.available) notFound();

  return (
    <Suspense fallback={<div className="x-container h-96 animate-pulse rounded-3xl bg-white/5" />}>
      <LocalGameClient slug={slug} />
    </Suspense>
  );
}
