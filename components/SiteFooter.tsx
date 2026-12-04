import { Brand } from "./Brand";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-white/10 bg-felt-950/60">
      <div className="x-container flex flex-col gap-6 py-10 md:flex-row md:items-center md:justify-between">
        <div>
          <Brand compact />
          <p className="mt-3 max-w-md text-sm text-slate-400">
            One deck engine. Every card game. Built for a college mini project and deployed on Vercel.
          </p>
        </div>
        <div className="text-xs text-slate-500">
          <p>ShuffleX · Next.js · Supabase Realtime · Framer Motion</p>
          <p className="mt-1">For entertainment only — no real money is involved.</p>
        </div>
      </div>
    </footer>
  );
}
