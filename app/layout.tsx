import type { Metadata } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { SoundProvider } from "@/components/SoundProvider";

export const metadata: Metadata = {
  title: "ShuffleX — One deck engine. Every card game.",
  description:
    "ShuffleX is a multi-game card engine and playable table for Blackjack, Texas Hold'em, Indian Rummy and more. One deck engine. Every card game.",
  applicationName: "ShuffleX",
  keywords: ["ShuffleX", "blackjack", "poker", "rummy", "card engine", "multiplayer"],
  openGraph: {
    title: "ShuffleX — One deck engine. Every card game.",
    description: "Play Blackjack, Poker and Rummy on one battle-tested deck engine.",
    type: "website",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <SoundProvider>
          <div className="flex min-h-screen flex-col">
            <SiteHeader />
            <main className="flex-1">{children}</main>
            <SiteFooter />
          </div>
        </SoundProvider>
      </body>
    </html>
  );
}
