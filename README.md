# ShuffleX

**One deck engine. Every card game.**

ShuffleX is a multi-game card website built for a college mini project. A pure-TypeScript deck/card engine sits underneath a polished Next.js table: play Blackjack, Texas Hold'em and Indian Rummy against strategy bots, or open a room and play with friends through Supabase Realtime. No login, no wallet, no real money — just cards.

**Deploy target:** Vercel · **Project name:** `shufflex`

---

## Table of contents

1. [Quick start](#quick-start)
2. [Tech stack](#tech-stack)
3. [What is included](#what-is-included)
4. [Project structure](#project-structure)
5. [The engine](#the-engine)
6. [Games](#games)
7. [Play modes](#play-modes)
8. [Supabase setup](#supabase-setup)
9. [Deploy to Vercel](#deploy-to-vercel)
10. [Testing](#testing)
11. [Design notes & limitations](#design-notes--limitations)

---

## Quick start

```bash
git clone <your-repo-url> shufflex
cd shufflex
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), pick a game, then choose **Vs Computer** or **Vs Friends**.

No environment variables are required to play locally or against bots. Without Supabase credentials, friend rooms fall back to a same-browser `BroadcastChannel` transport so you can test two tabs immediately.

---

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 15 (App Router) + TypeScript (strict) |
| Styling | Tailwind CSS |
| Animation | Framer Motion (deals, hovers, seat transitions) |
| Realtime | Supabase Realtime Broadcast (`room:<code>` / `room_event`) |
| Tests | Vitest (pure engine + game state machines + bots) |
| Hosting | Vercel (project `shufflex`) |

---

## What is included

- A **pure engine** (`lib/engine`) with 52-card decks, jokers, Fisher–Yates shuffling, multi-deck shoes, hands, all ten poker ranks with best-5-of-7 evaluation and tie-breaking, soft/hard Blackjack totals, Rummy meld/declaration validation, and chip/pot/side-pot handling.
- Three complete games with bots: **Blackjack**, **Texas Hold'em Poker**, **Indian Rummy**.
- Two more games scaffolded in the UI (Gin Rummy, Teen Patti) with a Teen Patti evaluator already in the engine.
- **Vs Friends** rooms: short six-character codes, shareable links on the same domain, no accounts.
- **Server-authoritative moves**: the API replays each action through the same engine before saving or broadcasting state. Clients only send an action; they never send game state.
- **198 unit tests** covering the engine, games and bots.

---

## Project structure

```text
app/
  page.tsx                     Home / game picker
  game/[slug]/page.tsx         Play-mode chooser
  play/[slug]/page.tsx         Local "Vs Computer" table
  room/new/page.tsx             Room creation
  room/[code]/page.tsx          Shared friend room
  api/rooms/...                 Create, join, fetch and validate moves
components/
  PlayingCard.tsx               Animated card + card row
  games/                        Blackjack, Poker and Rummy tables
  rooms/RoomClient.tsx          Realtime room shell
lib/
  engine/                       Pure TypeScript (no UI imports)
    types.ts deck.ts hand.ts poker.ts blackjack.ts rummy.ts bank.ts
  games/                        Pure state machines + move dispatcher
    blackjack.ts poker.ts rummy.ts validate.ts transitions.ts meta.ts
  bots/                         Basic strategy, pot odds, meld heuristics
  rooms/                        Room types, codes, server store
  supabase/                     Browser/server clients + channel transport
  hooks/useBotDriver.ts         Drives bot seats in both modes
supabase/schema.sql             Run this in the Supabase SQL editor
```

---

## The engine

Everything in `lib/engine` is framework-free, side-effect-free apart from an injectable RNG, and covered by unit tests.

```ts
import { Deck, Shoe, Hand, evaluateHand, handValue, validateMeld } from "@/lib/engine";

const shoe = new Shoe({ decks: 6 }); // or: new Shoe(6)
shoe.shuffle();
const hand = new Hand(shoe.deal(7));

evaluateHand(hand.getCards()).label; // "Full House", "Flush", …
handValue(shoe.deal(3)).total;       // soft/hard-aware Blackjack total
validateMeld(hand.getCards());       // pure-sequence / impure-sequence / set
```

Highlights:

- `Deck` / `Shoe`: `shuffle()` (Fisher–Yates), `deal(n)`, `draw()`, `reset()`, `discard()`, `recycleDiscards()`. Optional two jokers, injectable `rng` for deterministic tests.
- `Hand`: add/remove/sort by rank or suit, clone, iterate.
- `HandEvaluator` (`poker.ts`): `evaluateFive`, `evaluateHand` (best five of five to seven), `comparePokerHands` with full kicker tie-breaking, plus `evaluateThreeCard` for Teen Patti.
- `blackjack.ts`: `handValue` (Ace = 1 or 11), `dealerShouldHit` (stands on all 17s), `blackjackPayout` (3:2 naturals, 2:1 wins, pushes return stake).
- `rummy.ts`: `validateMeld`, `isPureSequence`, `canDeclare` (two sequences, one pure, every card covered), `findDeclaration` hint search, joker wilds.
- `bank.ts`: `ChipStack` with 5/10/25/100/500 denominations, `Bank` with `bet/raiseTo/call/fold/goAllIn`, main and side pots, payouts.

---

## Games

### Blackjack
Hit, stand, double and split. The dealer draws to 16 and stands on every 17, including soft 17. A six-deck shoe is reshuffled when it runs low. Naturals pay 3:2; the bot uses published basic strategy (hard/soft totals, pair splitting, doubling rules).

### Texas Hold'em
Small and big blinds, pre-flop → flop → turn → river, check/bet/raise/call/fold/all-in, side pots, and a best-five-of-seven showdown. Bots estimate hand strength and compare it with pot odds, then size raises accordingly.

### Indian Rummy
Thirteen cards per player. Draw from the deck or discard pile, discard, form sets and sequences, and declare. A selected rank is wild; a declaration is valid only if every card is covered by melds, there are at least two sequences, and at least one is pure (joker-free).

### Coming soon
Gin Rummy and Teen Patti are listed on the home screen. The 3-card Teen Patti evaluator already exists in `lib/engine/poker.ts`.

---

## Play modes

**Vs Computer** — instant local tables with basic-strategy, pot-odds and meld-aware bots. Everything runs through the same engine functions used by the server.

**Vs Friends** — choose *Create Room*, pick a name and how many bots to include, then share the six-character code or the page link. Friends join with a display name; bots can fill empty seats. The host sets up the table and bot turns are driven by the host's client.

Each player sees only their own hole cards in the UI: opponent hands are rendered face-down until showdown. The server stores the full state, but only legal actions are accepted from a client.

---

## Supabase setup

1. Create a Supabase project.
2. Run [`supabase/schema.sql`](supabase/schema.sql) in the SQL editor. It creates the `rooms` table, permissive RLS policies for this account-free mini project, and registers the table with Realtime.
3. Copy `.env.example` to `.env.local` and fill in:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
SUPABASE_SERVICE_ROLE_KEY=<service role key>   # optional but recommended
```

4. In **Realtime → Configuration**, make sure Broadcast is enabled (it is by default on new projects).

With these variables set, room state is persisted in Supabase and movers are broadcast to every seat over `room:<code>` / `room_event`. Without them, rooms use the local `BroadcastChannel` fallback — useful for development and demos, but **not** cross-device.

> For a production deployment you would tighten the RLS policies and move bot-turn driving to a scheduled server task. See [Design notes](#design-notes--limitations).

---

## Deploy to Vercel

The Vercel project is named **`shufflex`**.

```bash
# First deploy
npm i -g vercel
vercel --name shufflex

# Later deploys
vercel --prod
```

Or import the repository in the Vercel dashboard and set **Project Name** to `shufflex`. Add the three Supabase environment variables under *Project → Settings → Environment Variables* and redeploy. The Next.js App Router API routes run as serverless functions, so no persistent WebSocket server is needed — Supabase Realtime handles multiplayer.

---

## Testing

```bash
npm test            # all 198 Vitest tests, one shot
npm run test:watch  # watch mode
npm run typecheck   # strict tsc --noEmit
npm run build       # production build
```

Tests live next to the code (`*.test.ts`). They cover deck mechanics, every poker hand rank and kicker tie-break, best-5-of-7 selection, Blackjack soft/hard totals and payouts, Rummy meld/declaration rules, chip stacks and side pots, complete game state-machine flows, bot decisions and server-side move validation.

---

## Design notes & limitations

- The engine never imports React or Next.js. Game state machines are plain JSON, which is why the exact same code can run in a browser, in an API route, and in tests.
- Rooms have no authentication. Room codes are capability links: anyone with the code can join. This is intentional for a mini project.
- `lib/rooms/server.ts` falls back to an in-memory store when Supabase is not configured; that store is per-instance and resets on redeploy. Use Supabase for real multiplayer.
- Bot turns in friend rooms are driven by the host tab to keep the project serverless. If the host leaves mid-hand, the remaining players can still act; a cron-driven bot host would be the production-grade upgrade.
- No real money, no account system, and no persistent user profiles — chips are per-table.
