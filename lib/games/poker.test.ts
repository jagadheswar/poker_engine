import { describe, it, expect } from "vitest";
import { Card, cardFromString } from "@/lib/engine";
import {
  HoldemState,
  createHoldemGame,
  dealFlop,
  dealRiver,
  dealTurn,
  holdemAction,
  holdemShowdown,
  legalPokerActions,
  nextHoldemActor,
  startHoldemHand,
} from "./poker";

const c = cardFromString;

function threePlayers(): HoldemState {
  return createHoldemGame({
    players: [
      { id: "p0", name: "Alice" },
      { id: "p1", name: "Bob" },
      { id: "p2", name: "Carol" },
    ],
  });
}

/** Replace hole cards and set the remaining deck in draw (pop) order. */
function withCards(state: HoldemState, holes: Card[][], drawOrder: Card[] = []): HoldemState {
  return {
    ...state,
    players: state.players.map((player, index) => ({ ...player, hole: holes[index] ?? player.hole })),
    deck: [...drawOrder].reverse(),
  };
}

describe("createHoldemGame", () => {
  it("creates a serializable table with defaults", () => {
    const state = createHoldemGame({
      players: [
        { id: "p0", name: "Alice" },
        { id: "p1", name: "Bob", isBot: true },
      ],
    });
    expect(state.game).toBe("poker");
    expect(state.phase).toBe("preflop");
    expect(state.players).toHaveLength(2);
    expect(state.players[0].stack).toBe(1000);
    expect(state.players[1].isBot).toBe(true);
    expect(state.blinds).toEqual({ sb: 5, bb: 10 });
    expect(state.deck).toHaveLength(52);
    expect(state.dealerIndex).toBe(0);
    expect(state.handNumber).toBe(0);
    expect(state.pot).toBe(0);
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });

  it("uses custom blinds/stacks and a supplied rng deterministically", () => {
    const opts = {
      players: [{ id: "a", name: "A", stack: 300 }, { id: "b", name: "B", stack: 400 }],
      blinds: { sb: 2, bb: 4 },
      rng: () => 0.42,
    };
    const one = createHoldemGame(opts);
    const two = createHoldemGame(opts);
    expect(one.blinds).toEqual({ sb: 2, bb: 4 });
    expect(one.players.map((p) => p.stack)).toEqual([300, 400]);
    expect(one.deck).toEqual(two.deck);
  });

  it("rejects a single-player table", () => {
    expect(() => createHoldemGame({ players: [{ id: "solo", name: "Solo" }] })).toThrow(/at least two/i);
  });
});

describe("startHoldemHand", () => {
  it("posts blinds, deals two hole cards and sets the first actor", () => {
    const started = startHoldemHand(threePlayers());
    expect(started.handNumber).toBe(1);
    expect(started.phase).toBe("preflop");
    expect(started.players.every((p) => p.hole.length === 2)).toBe(true);
    expect(started.players[1].bet).toBe(5);
    expect(started.players[2].bet).toBe(10);
    expect(started.players[0].bet).toBe(0);
    expect(started.currentBet).toBe(10);
    expect(started.minRaise).toBe(10);
    expect(started.pot).toBe(15);
    expect(started.actingIndex).toBe(0);
    expect(nextHoldemActor(started)).toBe("p0");
    expect(started.players.every((p) => !p.acted)).toBe(true);
    const dealt = started.players.flatMap((p) => p.hole);
    expect(new Set(dealt.map((card) => card.label)).size).toBe(6);
    expect(started.deck).toHaveLength(46);
  });

  it("marks short-stacked blinds all-in and never mutates the input", () => {
    const original = createHoldemGame({
      players: [
        { id: "p0", name: "A" },
        { id: "p1", name: "B", stack: 3 },
        { id: "p2", name: "C", stack: 5 },
      ],
    });
    const started = startHoldemHand(original);
    expect(started.players[1].allIn).toBe(true);
    expect(started.players[1].stack).toBe(0);
    expect(started.players[1].bet).toBe(3);
    expect(started.players[2].allIn).toBe(true);
    expect(started.players[2].bet).toBe(5);
    expect(started.currentBet).toBe(5);
    expect(started.pot).toBe(8);
    expect(original.players[1].stack).toBe(3);
    expect(original.players[1].hole).toHaveLength(0);
  });

  it("gives the dealer the small blind heads-up", () => {
    const started = startHoldemHand(createHoldemGame({
      players: [{ id: "a", name: "A" }, { id: "b", name: "B" }],
    }));
    expect(started.players[0].bet).toBe(5);
    expect(started.players[1].bet).toBe(10);
    expect(started.actingIndex).toBe(0);
  });

  it("rotates the dealer and resets per-hand fields", () => {
    const first = startHoldemHand(threePlayers());
    const second = startHoldemHand(first);
    expect(second.dealerIndex).toBe(1);
    expect(second.handNumber).toBe(2);
    expect(second.players.every((p) => p.contributed === p.bet)).toBe(true);
    expect(second.players.every((p) => !p.folded && p.hole.length === 2)).toBe(true);
    expect(second.players[2].bet).toBe(5);
    expect(second.players[0].bet).toBe(10);
  });
});

describe("legalPokerActions / nextHoldemActor", () => {
  it("offers fold/call/raise/allin facing the big blind", () => {
    const started = startHoldemHand(threePlayers());
    const legal = legalPokerActions(started, "p0");
    expect(legal.map((a) => a.type)).toEqual(["fold", "call", "raise", "allin"]);
    expect(legal.find((a) => a.type === "raise")?.amount).toBe(20);
    expect(legalPokerActions(started, "p1")).toEqual([]);
  });

  it("offers a big blind the check option when nobody raised", () => {
    let state = startHoldemHand(threePlayers());
    state = holdemAction(state, { type: "call", playerId: "p0" });
    state = holdemAction(state, { type: "call", playerId: "p1" });
    expect(state.actingIndex).toBe(2);
    expect(legalPokerActions(state, "p2").map((a) => a.type)).toEqual(["fold", "check", "raise", "allin"]);
  });

  it("offers check on later streets and nothing after the hand", () => {
    let state = startHoldemHand(threePlayers());
    state = holdemAction(state, { type: "call", playerId: "p0" });
    state = holdemAction(state, { type: "call", playerId: "p1" });
    state = holdemAction(state, { type: "check", playerId: "p2" });
    expect(state.phase).toBe("flop");
    expect(legalPokerActions(state, "p1").map((a) => a.type)).toEqual(["fold", "check", "raise", "allin"]);
    expect(nextHoldemActor(state)).toBe("p1");
    const finished = holdemShowdown({
      ...state,
      players: state.players.map((p) => ({ ...p, hole: [c("AS"), c("KD")] })),
      community: [c("QS"), c("JS"), c("10S"), c("2D"), c("7C")],
    });
    expect(legalPokerActions(finished, "p1")).toEqual([]);
    expect(nextHoldemActor(finished)).toBeUndefined();
  });
});

describe("holdemAction transitions", () => {
  it("folds to a single player and awards the pot immediately", () => {
    const started = startHoldemHand(threePlayers());
    const afterFold = holdemAction(started, { type: "fold", playerId: "p0" });
    expect(afterFold.players[0].folded).toBe(true);
    expect(afterFold.actingIndex).toBe(1);
    const finished = holdemAction(afterFold, { type: "fold", playerId: "p1" });
    expect(finished.phase).toBe("finished");
    expect(finished.winners).toEqual(["p2"]);
    expect(finished.players[2].stack).toBe(1005);
    expect(finished.players[2].payout).toBe(15);
    expect(finished.pot).toBe(0);
    expect(started.players[0].folded).toBe(false);
  });

  it("advances preflop -> flop -> turn -> river -> showdown and collects the pot", () => {
    let state = startHoldemHand(threePlayers());
    const burnF = c("2C"), f1 = c("AS"), f2 = c("KS"), f3 = c("QS");
    const burnT = c("3C"), t = c("JS");
    const burnR = c("4C"), r = c("10S");
    state = withCards(state, [], [burnF, f1, f2, f3, burnT, t, burnR, r]);

    state = holdemAction(state, { type: "call", playerId: "p0" });
    state = holdemAction(state, { type: "call", playerId: "p1" });
    state = holdemAction(state, { type: "check", playerId: "p2" });
    expect(state.phase).toBe("flop");
    expect(state.community.map((card) => card.label)).toEqual([f1.label, f2.label, f3.label]);
    expect(state.community.some((card) => card.label === burnF.label)).toBe(false);
    expect(state.pot).toBe(30);
    expect(state.currentBet).toBe(0);
    expect(state.minRaise).toBe(10);
    expect(state.players.every((p) => p.bet === 0 && !p.acted)).toBe(true);

    for (const id of ["p1", "p2", "p0"]) state = holdemAction(state, { type: "check", playerId: id });
    expect(state.phase).toBe("turn");
    expect(state.community.map((card) => card.label)).toEqual([f1.label, f2.label, f3.label, t.label]);

    for (const id of ["p1", "p2", "p0"]) state = holdemAction(state, { type: "check", playerId: id });
    expect(state.phase).toBe("river");
    expect(state.community).toHaveLength(5);
    expect(state.community[4].label).toBe(r.label);

    for (const id of ["p1", "p2", "p0"]) state = holdemAction(state, { type: "check", playerId: id });
    expect(state.phase).toBe("finished");
    expect(state.winners.length).toBeGreaterThan(0);
    expect(state.players.every((p) => !!p.bestHand)).toBe(true);
    expect(state.pot).toBe(0);
  });

  it("handles raises, resets acted flags and enforces the minimum raise", () => {
    let state = startHoldemHand(threePlayers());
    state = withCards(state, []);
    state = holdemAction(state, { type: "raise", amount: 40, playerId: "p0" });
    expect(state.currentBet).toBe(40);
    expect(state.minRaise).toBe(30);
    expect(state.lastRaise).toBe(30);
    expect(state.players[0].bet).toBe(40);
    expect(state.players[0].stack).toBe(960);
    expect(state.players[1].acted).toBe(false);
    expect(state.actingIndex).toBe(1);

    expect(() => holdemAction(state, { type: "raise", amount: 45, playerId: "p1" })).toThrow(/at least 70/);
    expect(() => holdemAction(state, { type: "raise", amount: 5000, playerId: "p1" })).toThrow(/exceeds/);
    expect(() => holdemAction(state, { type: "raise", amount: 40, playerId: "p1" })).toThrow(/exceed the current bet/);

    state = holdemAction(state, { type: "call", playerId: "p1" });
    state = holdemAction(state, { type: "call", playerId: "p2" });
    expect(state.phase).toBe("flop");
    expect(state.pot).toBe(120);
  });

  it("accepts an all-in raise below the minimum when it is the player's whole stack", () => {
    let state = createHoldemGame({
      players: [
        { id: "p0", name: "A", stack: 15 },
        { id: "p1", name: "B" },
        { id: "p2", name: "C" },
      ],
    });
    state = startHoldemHand(state);
    expect(legalPokerActions(state, "p0").find((a) => a.type === "raise")?.amount).toBe(15);
    state = holdemAction(state, { type: "raise", amount: 15, playerId: "p0" });
    expect(state.players[0].allIn).toBe(true);
    expect(state.currentBet).toBe(15);
    expect(state.actingIndex).toBe(1);
  });

  it("supports the allin action and skips all-in players on later streets", () => {
    let state = startHoldemHand(createHoldemGame({
      players: [
        { id: "p0", name: "A", stack: 60 },
        { id: "p1", name: "B" },
        { id: "p2", name: "C" },
      ],
    }));
    state = holdemAction(state, { type: "allin", playerId: "p0" });
    expect(state.players[0].allIn).toBe(true);
    expect(state.players[0].stack).toBe(0);
    expect(state.currentBet).toBe(60);
    state = holdemAction(state, { type: "call", playerId: "p1" });
    state = holdemAction(state, { type: "call", playerId: "p2" });
    expect(state.phase).toBe("flop");
    expect(state.pot).toBe(180);
    expect(nextHoldemActor(state)).toBe("p1");
    expect(legalPokerActions(state, "p0")).toEqual([]);
  });

  it("runs out the board automatically when everyone is all-in", () => {
    let state = startHoldemHand(createHoldemGame({
      players: [
        { id: "p0", name: "A", stack: 40 },
        { id: "p1", name: "B", stack: 40 },
        { id: "p2", name: "C", stack: 40 },
      ],
    }));
    state = holdemAction(state, { type: "allin", playerId: "p0" });
    state = holdemAction(state, { type: "allin", playerId: "p1" });
    state = holdemAction(state, { type: "allin", playerId: "p2" });
    expect(state.phase).toBe("finished");
    expect(state.community).toHaveLength(5);
    expect(state.winners.length).toBeGreaterThan(0);
  });
});

describe("deal helpers and showdown", () => {
  it("burns one card before each street and resets round state", () => {
    let state = startHoldemHand(threePlayers());
    state = withCards(state, [], [c("2C"), c("AS"), c("KS"), c("QS"), c("3C"), c("JS"), c("4C"), c("10S")]);
    state = dealFlop(state);
    expect(state.phase).toBe("flop");
    expect(state.community.map((card) => card.label)).toEqual(["A♠", "K♠", "Q♠"]);
    expect(state.deck).toHaveLength(4);
    state = dealTurn(state);
    expect(state.community[3].label).toBe("J♠");
    state = dealRiver(state);
    expect(state.community[4].label).toBe("10♠");
    expect(state.deck).toHaveLength(0);
    expect(state.currentBet).toBe(0);
    expect(state.actingIndex).toBe(1);
    expect(() => dealTurn(startHoldemHand(threePlayers()))).toThrow(/Cannot deal the turn/);
    expect(() => dealRiver(state)).toThrow(/Cannot deal the river/);
  });

  it("picks the best five-of-seven hand and pays the winner", () => {
    let state = startHoldemHand(threePlayers());
    state = {
      ...state,
      phase: "river",
      pot: 300,
      players: state.players.map((player, index) => ({
        ...player,
        contributed: 100,
        bet: 0,
        hole: index === 0 ? [c("AS"), c("KS")] : index === 1 ? [c("AH"), c("KH")] : [c("AD"), c("KD")],
      })),
      community: [c("QS"), c("JS"), c("10S"), c("2D"), c("7C")],
    };
    const done = holdemShowdown(state);
    expect(done.phase).toBe("finished");
    expect(done.winners).toEqual(["p0"]);
    expect(done.players[0].bestHand?.category).toBe("Royal Flush");
    expect(done.players[0].payout).toBe(300);
    expect(done.players[0].stack).toBe(1300);
    expect(done.players[1].payout).toBe(0);
    expect(done.players[1].result).toBe("Loser");
    expect(done.pot).toBe(0);
    expect(state.players[0].stack).toBe(1000);
    expect(holdemShowdown(done)).toBe(done);
  });

  it("splits main and side pots using contributions, excluding folded players", () => {
    let state = startHoldemHand(createHoldemGame({
      players: [
        { id: "p0", name: "A", stack: 50 },
        { id: "p1", name: "B", stack: 200 },
        { id: "p2", name: "C", stack: 200 },
      ],
    }));
    state = withCards(
      state,
      [[c("AD"), c("AC")], [c("KD"), c("KC")], [c("QD"), c("QC")]],
      [],
    );
    state = holdemAction(state, { type: "raise", amount: 50, playerId: "p0" });
    state = holdemAction(state, { type: "call", playerId: "p1" });
    state = holdemAction(state, { type: "call", playerId: "p2" });
    expect(state.phase).toBe("flop");
    state = {
      ...state,
      community: [c("9S"), c("9H"), c("4D")],
      deck: [c("8S"), c("3D"), c("2C"), c("3H")], // pops: 3H burn, 2C turn, 3D burn, 8S river
    };
    state = holdemAction(state, { type: "allin", playerId: "p1" });
    state = holdemAction(state, { type: "call", playerId: "p2" });

    expect(state.phase).toBe("finished");
    expect(state.community.map((card) => card.label)).toEqual(["9♠", "9♥", "4♦", "2♣", "8♠"]);
    expect(state.winners).toEqual(["p0", "p1"]);
    expect(state.players[0].payout).toBe(150);
    expect(state.players[1].payout).toBe(300);
    expect(state.players[2].payout).toBe(0);
    expect(state.players.map((p) => p.stack)).toEqual([150, 300, 0]);
    expect(state.pot).toBe(0);
  });

  it("keeps folded contributions in the pot but never awards them to the folders", () => {
    let state = startHoldemHand(threePlayers());
    state = {
      ...state,
      phase: "river",
      pot: 250,
      players: state.players.map((player, index) => ({
        ...player,
        folded: index === 0,
        contributed: index === 2 ? 50 : 100,
        bet: 0,
        hole: index === 0 ? [c("AS"), c("AD")] : index === 1 ? [c("KS"), c("KD")] : [c("QS"), c("QD")],
      })),
      community: [c("9S"), c("9H"), c("4D"), c("2C"), c("8S")],
    };
    const done = holdemShowdown(state);
    expect(done.winners).toEqual(["p1"]);
    expect(done.players[1].payout).toBe(250);
    expect(done.players[0].payout).toBeUndefined();
    expect(done.players[0].bestHand).toBeUndefined();
    expect(done.players[2].payout).toBe(0);
  });

  it("splits an equal pot on an exact tie", () => {
    let state = startHoldemHand(createHoldemGame({
      players: [{ id: "p0", name: "A" }, { id: "p1", name: "B" }],
    }));
    state = {
      ...state,
      phase: "river",
      pot: 200,
      players: state.players.map((player, index) => ({
        ...player,
        contributed: 100,
        bet: 0,
        hole: index === 0 ? [c("AD"), c("2C")] : [c("AH"), c("3C")],
      })),
      community: [c("KS"), c("QS"), c("JD"), c("9C"), c("5H")],
    };
    const done = holdemShowdown(state);
    expect(done.winners).toEqual(["p0", "p1"]);
    expect(done.players[0].payout).toBe(100);
    expect(done.players[1].payout).toBe(100);
  });
});

describe("holdemAction validation", () => {
  it("throws when it is not the player's turn or the player is unknown", () => {
    const state = startHoldemHand(threePlayers());
    expect(() => holdemAction(state, { type: "check", playerId: "p1" })).toThrow(/not p1's turn|waiting for/i);
    expect(() => holdemAction(state, { type: "call", playerId: "ghost" })).toThrow(/Unknown player/);
    expect(() => holdemAction(state, { type: "check", playerId: "p0" })).toThrow(/not legal/);
    const bbOption = holdemAction(holdemAction(state, { type: "call", playerId: "p0" }), { type: "call", playerId: "p1" });
    expect(() => holdemAction(bbOption, { type: "call", playerId: "p2" })).toThrow(/not legal/);
  });

  it("throws when acting after the hand is finished", () => {
    let state = startHoldemHand(createHoldemGame({
      players: [{ id: "p0", name: "A" }, { id: "p1", name: "B" }],
    }));
    state = holdemAction(state, { type: "fold", playerId: "p0" });
    expect(state.phase).toBe("finished");
    expect(() => holdemAction(state, { type: "check", playerId: "p1" })).toThrow(/finished/);
  });
});
