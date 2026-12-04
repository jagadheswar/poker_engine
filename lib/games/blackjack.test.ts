import { describe, expect, it } from "vitest";
import { Card, cardFromString } from "@/lib/engine";
import {
  BJState,
  blackjackDouble,
  blackjackHit,
  blackjackLegalActions,
  blackjackSplit,
  blackjackStand,
  createBlackjackGame,
  nextBlackjackPlayer,
  placeBet,
  playDealer,
  settleBlackjack,
  startBlackjackRound,
} from "./blackjack";

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Cards in draw order; the first card drawn is the last element of the shoe. */
function deckOf(drawOrder: string[]): Card[] {
  return drawOrder.map(cardFromString).reverse();
}

/** A one-player hand already on the table, with `draw` as the next cards. */
function hand(
  cards: string[],
  dealer: string[],
  draw: string[] = [],
  extras: Partial<BJState> = {}
): BJState {
  const base = createBlackjackGame({
    players: [{ id: "p", name: "Player" }],
    bet: 10,
    rng: seeded(3),
  });
  return {
    ...base,
    phase: "player-turn",
    players: [
      {
        ...base.players[0],
        cards: cards.map(cardFromString),
        stack: 100,
        bet: 10,
      },
    ],
    dealer: dealer.map(cardFromString),
    deck: deckOf(draw),
    currentPlayerIndex: 0,
    ...extras,
  };
}

function twoPlayers(): BJState {
  const base = createBlackjackGame({
    players: [
      { id: "a", name: "Alice" },
      { id: "b", name: "Bob", isBot: true },
    ],
    bet: 10,
    rng: seeded(11),
  });
  return {
    ...base,
    phase: "player-turn",
    players: base.players.map((p) => ({
      ...p,
      cards: [cardFromString("10S"), cardFromString("7H")],
      stack: 100,
    })),
    dealer: [cardFromString("9S"), cardFromString("6H")],
    deck: deckOf(["2D", "3D"]),
    currentPlayerIndex: 0,
  };
}

describe("createBlackjackGame", () => {
  it("creates a betting-phase game with committed default bets", () => {
    const state = createBlackjackGame({
      players: [
        { id: "a", name: "Alice" },
        { id: "b", name: "Bot", isBot: true, stack: 500 },
      ],
      bet: 25,
      decks: 2,
      rng: seeded(1),
    });

    expect(state.game).toBe("blackjack");
    expect(state.phase).toBe("betting");
    expect(state.round).toBe(0);
    expect(state.shoeDecks).toBe(2);
    expect(state.deck).toHaveLength(104);
    expect(state.players).toHaveLength(2);
    expect(state.players[0].bet).toBe(25);
    expect(state.players[0].stack).toBe(975);
    expect(state.players[1].isBot).toBe(true);
    expect(state.players[1].stack).toBe(475);
    expect(state.players[0].cards).toEqual([]);
    expect(state.dealer).toEqual([]);
    expect(state.message).toContain("bet");
  });

  it("defaults to a single deck, a 10-chip bet and a 1000-chip stack", () => {
    const state = createBlackjackGame({ players: [{ id: "a", name: "A" }] });
    expect(state.deck).toHaveLength(52);
    expect(state.players[0].bet).toBe(10);
    expect(state.players[0].stack).toBe(990);
  });

  it("is deterministic with a seeded rng and stays JSON-serializable", () => {
    const a = createBlackjackGame({
      players: [{ id: "a", name: "A" }],
      rng: seeded(42),
    });
    const b = createBlackjackGame({
      players: [{ id: "a", name: "A" }],
      rng: seeded(42),
    });
    const c = createBlackjackGame({
      players: [{ id: "a", name: "A" }],
      rng: seeded(7),
    });
    expect(a.deck.map((card) => card.label)).toEqual(b.deck.map((card) => card.label));
    expect(a.deck.map((card) => card.label)).not.toEqual(c.deck.map((card) => card.label));

    const roundTrip = JSON.parse(JSON.stringify(a)) as BJState;
    expect(roundTrip.deck).toHaveLength(52);
    expect(roundTrip.players[0].bet).toBe(10);
  });
});

describe("placeBet", () => {
  it("sets the wager and moves the difference to/from the stack", () => {
    const state = createBlackjackGame({
      players: [{ id: "a", name: "A", stack: 200 }],
      bet: 10,
    });
    const next = placeBet(state, "a", 50);
    expect(next.players[0].bet).toBe(50);
    expect(next.players[0].stack).toBe(150);
    expect(state.players[0].bet).toBe(10); // input untouched
    expect(state.players[0].stack).toBe(190);

    const smaller = placeBet(next, "a", 20);
    expect(smaller.players[0].bet).toBe(20);
    expect(smaller.players[0].stack).toBe(180);
  });

  it("rejects invalid amounts, unknown players and insufficient stacks", () => {
    const state = createBlackjackGame({ players: [{ id: "a", name: "A" }] });
    expect(() => placeBet(state, "a", 0)).toThrow(/Invalid bet amount/);
    expect(() => placeBet(state, "a", -5)).toThrow(/Invalid bet amount/);
    expect(() => placeBet(state, "a", NaN)).toThrow(/Invalid bet amount/);
    expect(() => placeBet(state, "a", Infinity)).toThrow(/Invalid bet amount/);
    expect(() => placeBet(state, "a", 5000)).toThrow(/Insufficient stack/);
    expect(() => placeBet(state, "ghost", 10)).toThrow(/not in this blackjack game/);
  });

  it("cannot bet once the hand is in progress", () => {
    const state = startBlackjackRound(
      createBlackjackGame({ players: [{ id: "a", name: "A" }], bet: 10 })
    );
    expect(() => placeBet(state, "a", 20)).toThrow(/phase/);
  });
});

describe("startBlackjackRound", () => {
  it("deals two cards to every seat and to the dealer", () => {
    const game = createBlackjackGame({
      players: [{ id: "p", name: "Player" }],
      bet: 10,
      rng: seeded(7),
    });
    const shoe = [...game.deck];
    const dealt = startBlackjackRound(game);

    expect(dealt.phase).toBe("player-turn");
    expect(dealt.round).toBe(1);
    expect(dealt.players[0].cards).toEqual([shoe[51], shoe[49]]);
    expect(dealt.dealer).toEqual([shoe[50], shoe[48]]);
    expect(dealt.deck).toHaveLength(48);
    expect(dealt.currentPlayerIndex).toBe(0);
    expect(dealt.message).toContain("Round 1");
    expect(game.phase).toBe("betting"); // pure
    expect(game.deck).toHaveLength(52);
  });

  it("rebuilds and reshuffles when fewer than 52 cards remain", () => {
    const game = createBlackjackGame({
      players: [{ id: "p", name: "Player" }],
      bet: 10,
      decks: 2,
      rng: seeded(5),
    });
    const short = { ...game, deck: deckOf(["AS", "KH", "QD", "JC", "10S"]) };
    const dealt = startBlackjackRound(short);
    expect(dealt.deck).toHaveLength(104 - 4);
    expect(dealt.players[0].cards).toHaveLength(2);
    expect(dealt.dealer).toHaveLength(2);
  });

  it("skips natural blackjacks and goes straight to the dealer", () => {
    const game = createBlackjackGame({
      players: [{ id: "p", name: "Player" }],
      bet: 10,
      rng: seeded(3),
    });
    const filler = Array.from({ length: 48 }, () => cardFromString("2D"));
    const natural = { ...game, deck: [...filler, ...deckOf(["AS", "QS", "KH", "7H"])] };
    const dealt = startBlackjackRound(natural);
    expect(dealt.players[0].cards.map((card) => card.rank)).toEqual(["A", "K"]);
    expect(dealt.players[0].stood).toBe(true);
    expect(dealt.phase).toBe("dealer-turn");
    expect(nextBlackjackPlayer(dealt)).toBeUndefined();
  });

  it("starts a fresh round after settlement without carrying over split seats", () => {
    const split = blackjackSplit(hand(["8S", "8H"], ["10S", "6H"]), "p");
    const settled = settleBlackjack({
      ...split,
      phase: "dealer-turn",
      dealer: [cardFromString("10S"), cardFromString("7H")],
    });
    const next = startBlackjackRound(settled);
    expect(next.players).toHaveLength(1);
    expect(next.players[0].bet).toBe(10);
    // Both split hands' remaining chips are merged back into the original seat.
    expect(next.players[0].stack).toBe(45 + 45 - 10);
    expect(next.round).toBe(1);
    expect(next.dealer).toHaveLength(2);
  });

  it("rejects dealing during an active hand", () => {
    expect(() => startBlackjackRound(hand(["10S", "7H"], ["9S", "6H"]))).toThrow(
      /Cannot start a round/
    );
  });
});

describe("player actions", () => {
  it("hits without ending the turn when the hand stays under 21", () => {
    const state = hand(["10S", "6H"], ["9S", "6H"], ["2D"]);
    const next = blackjackHit(state, "p");
    expect(next.players[0].cards).toHaveLength(3);
    expect(next.players[0].cards[2].label).toBe("2♦");
    expect(next.players[0].busted).toBe(false);
    expect(next.phase).toBe("player-turn");
    expect(next.currentPlayerIndex).toBe(0);
    expect(next.deck).toHaveLength(0);
    expect(state.players[0].cards).toHaveLength(2);
    expect(state.deck).toHaveLength(1);
  });

  it("marks a bust and advances the turn", () => {
    const next = blackjackHit(hand(["10S", "6H"], ["9S", "6H"], ["KD"]), "p");
    expect(next.players[0].busted).toBe(true);
    expect(next.players[0].stood).toBe(true);
    expect(next.phase).toBe("dealer-turn");
    expect(next.message).toMatch(/bust/i);
  });

  it("stands one player at a time and then hands over to the dealer", () => {
    const state = twoPlayers();
    const afterA = blackjackStand(state, "a");
    expect(afterA.players[0].stood).toBe(true);
    expect(afterA.currentPlayerIndex).toBe(1);
    expect(afterA.phase).toBe("player-turn");
    expect(nextBlackjackPlayer(afterA)).toBe("b");

    const afterB = blackjackStand(afterA, "b");
    expect(afterB.phase).toBe("dealer-turn");
    expect(nextBlackjackPlayer(afterB)).toBeUndefined();
    expect(state.players[0].stood).toBe(false);
  });

  it("doubles the wager, takes one card and ends the hand", () => {
    const next = blackjackDouble(hand(["5S", "6H"], ["9S", "6H"], ["9D"]), "p");
    expect(next.players[0].bet).toBe(20);
    expect(next.players[0].stack).toBe(90);
    expect(next.players[0].doubled).toBe(true);
    expect(next.players[0].cards).toHaveLength(3);
    expect(next.players[0].stood).toBe(true);
    expect(next.phase).toBe("dealer-turn");
  });

  it("splits a pair into two independently played hands", () => {
    const state = hand(["8S", "8H"], ["10S", "6H"], ["3D", "4C"]);
    const split = blackjackSplit(state, "p");
    expect(split.players).toHaveLength(2);
    expect(split.players.map((p) => p.id)).toEqual(["p", "p#2"]);
    expect(split.players[0].cards).toEqual([cardFromString("8S")]);
    expect(split.players[1].cards).toEqual([cardFromString("8H")]);
    expect(split.players[1].splitFrom).toBe("p");
    expect(split.players[0].bet).toBe(10);
    expect(split.players[1].bet).toBe(10);
    expect(split.players[0].stack).toBe(45);
    expect(split.players[1].stack).toBe(45);
    expect(state.players).toHaveLength(1);

    const actFirst = blackjackStand(split, "p");
    expect(actFirst.currentPlayerIndex).toBe(1);
    expect(actFirst.phase).toBe("player-turn");
    const hitSecond = blackjackHit(actFirst, "p#2");
    expect(hitSecond.players[1].cards).toHaveLength(2);
    const actedSecond = blackjackDouble(hitSecond, "p#2");
    expect(actedSecond.players[1].bet).toBe(20);
    expect(actedSecond.phase).toBe("dealer-turn");
  });

  it("throws descriptive errors for wrong turn, wrong phase and illegal hands", () => {
    const state = twoPlayers();
    expect(() => blackjackHit(state, "b")).toThrow(/not "b"'s turn/);
    expect(() => blackjackStand(state, "ghost")).toThrow(/not in this blackjack game/);
    expect(() => blackjackSplit(state, "a")).toThrow(/pair of equal cards/);
    const stood = blackjackStand(state, "a");
    expect(() => blackjackDouble(stood, "a")).toThrow(/not "a"'s turn/);

    const three = blackjackHit(hand(["10S", "6H"], ["9S", "6H"], ["2D"]), "p");
    expect(() => blackjackDouble(three, "p")).toThrow(/exactly two cards/);
    expect(() => blackjackSplit(three, "p")).toThrow(/pair of equal cards/);

    const poorBase = hand(["8S", "8H"], ["9S", "6H"]);
    const poor: BJState = {
      ...poorBase,
      players: [{ ...poorBase.players[0], stack: 0 }],
    };
    expect(() => blackjackDouble(poor, "p")).toThrow(/chips in reserve/);
    expect(() => blackjackSplit(poor, "p")).toThrow(/chips to match/);

    expect(() => blackjackHit(settleBlackjack(state), "a")).toThrow(/phase/);
  });
});

describe("dealer and settlement", () => {
  it("draws below 17 and stands on totals of 17 or more", () => {
    const needsCard = {
      ...hand(["10S", "8H"], ["10S", "6H"], ["5D"]),
      phase: "dealer-turn" as const,
    };
    const done = playDealer(needsCard);
    expect(done.dealer).toHaveLength(3);
    expect(done.dealer[2].label).toBe("5♦");
    expect(done.phase).toBe("settled");
    expect(done.players[0].result).toBe("loss");

    const soft17 = {
      ...hand(["10S", "8H"], ["AS", "6H"], ["KD"]),
      phase: "dealer-turn" as const,
    };
    const stood = playDealer(soft17);
    expect(stood.dealer).toHaveLength(2);
    expect(stood.players[0].result).toBe("win");
  });

  it("pays wins, losses, pushes and blackjack at the correct odds", () => {
    const win = settleBlackjack({
      ...hand(["10S", "9H"], ["10S", "8H"]),
      phase: "dealer-turn",
    });
    expect(win.players[0].result).toBe("win");
    expect(win.players[0].payout).toBe(20);
    expect(win.players[0].stack).toBe(120);
    expect(win.players[0].bet).toBe(0);

    const loss = settleBlackjack({
      ...hand(["10S", "8H"], ["10S", "9H"]),
      phase: "dealer-turn",
    });
    expect(loss.players[0].result).toBe("loss");
    expect(loss.players[0].payout).toBe(0);
    expect(loss.players[0].stack).toBe(100);

    const push = settleBlackjack({
      ...hand(["10S", "8H"], ["9S", "9H"]),
      phase: "dealer-turn",
    });
    expect(push.players[0].result).toBe("push");
    expect(push.players[0].payout).toBe(10);
    expect(push.players[0].stack).toBe(110);

    const blackjack = settleBlackjack({
      ...hand(["AS", "KH"], ["10S", "9H"]),
      phase: "dealer-turn",
    });
    expect(blackjack.players[0].result).toBe("blackjack");
    expect(blackjack.players[0].payout).toBe(25);
    expect(blackjack.players[0].stack).toBe(125);
  });

  it("handles busts, dealer blackjack and dealer bust", () => {
    const bust = settleBlackjack({
      ...hand(["10S", "6H", "KD"], ["9S", "8H"]),
      phase: "dealer-turn",
    });
    expect(bust.players[0].result).toBe("bust");
    expect(bust.players[0].payout).toBe(0);

    const dealerBJ = settleBlackjack({
      ...hand(["10S", "9H"], ["AS", "KH"]),
      phase: "dealer-turn",
    });
    expect(dealerBJ.players[0].result).toBe("loss");
    expect(dealerBJ.players[0].payout).toBe(0);

    const bothBJ = settleBlackjack({
      ...hand(["AS", "QH"], ["AS", "KH"]),
      phase: "dealer-turn",
    });
    expect(bothBJ.players[0].result).toBe("push");
    expect(bothBJ.players[0].payout).toBe(10);

    const dealerBust = settleBlackjack({
      ...hand(["10S", "9H"], ["10S", "6H", "KD"]),
      phase: "dealer-turn",
    });
    expect(dealerBust.players[0].result).toBe("win");
    expect(dealerBust.players[0].payout).toBe(20);
  });

  it("settles split hands separately and is idempotent once settled", () => {
    const split = blackjackSplit(hand(["10S", "10H"], ["9S", "9H"]), "p");
    const withCards: BJState = {
      ...split,
      phase: "dealer-turn",
      players: [
        { ...split.players[0], cards: [cardFromString("10S"), cardFromString("9H")] },
        { ...split.players[1], cards: [cardFromString("10H"), cardFromString("7H")] },
      ],
    };
    const settled = settleBlackjack(withCards);
    expect(settled.players.map((p) => p.result)).toEqual(["win", "loss"]);
    expect(settled.players.map((p) => p.payout)).toEqual([20, 0]);
    expect(settled.players[0].stack).toBe(65);
    expect(settleBlackjack(settled).players[0].payout).toBe(20);
    expect(() => playDealer(hand(["10S", "7H"], ["9S", "6H"]))).toThrow(
      /Cannot play dealer/
    );
  });
});

describe("blackjackLegalActions", () => {
  it("offers hit/stand/double and split only when applicable", () => {
    expect(blackjackLegalActions(hand(["5S", "6H"], ["9S", "6H"]), "p")).toEqual([
      "hit",
      "stand",
      "double",
    ]);
    expect(blackjackLegalActions(hand(["8S", "8H"], ["9S", "6H"]), "p")).toEqual([
      "hit",
      "stand",
      "double",
      "split",
    ]);
    expect(
      blackjackLegalActions(hand(["10S", "6H", "2D"], ["9S", "6H"]), "p")
    ).toEqual(["hit", "stand"]);
    expect(blackjackLegalActions(twoPlayers(), "b")).toEqual([]);
    expect(
      blackjackLegalActions(
        settleBlackjack({ ...hand(["5S", "6H"], ["9S", "6H"]), phase: "dealer-turn" }),
        "p"
      )
    ).toEqual([]);
  });

  it("blocks splitting a split hand a second time", () => {
    const split = blackjackSplit(hand(["8S", "8H"], ["9S", "6H"]), "p");
    const withPairAgain: BJState = {
      ...split,
      players: [
        { ...split.players[0], cards: [cardFromString("8D"), cardFromString("8C")] },
        split.players[1],
      ],
    };
    expect(blackjackLegalActions(withPairAgain, "p")).toEqual(["hit", "stand", "double"]);
  });
});
