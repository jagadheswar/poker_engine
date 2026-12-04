/** Chip denominations used across all ShuffleX games. */
export const CHIP_DENOMINATIONS = [5, 10, 25, 100, 500] as const;

export interface ChipBreakdown {
  denomination: number;
  count: number;
}

/** A chip stack with exact denomination breakdown. */
export class ChipStack {
  private readonly chips = new Map<number, number>();

  constructor(chips: Partial<Record<number, number>> = {}) {
    for (const denom of CHIP_DENOMINATIONS) {
      const count = chips[denom] ?? 0;
      if (count > 0) this.chips.set(denom, count);
    }
  }

  static fromAmount(amount: number): ChipStack {
    const stack = new ChipStack();
    stack.add(amount);
    return stack;
  }

  get total(): number {
    let total = 0;
    for (const [denom, count] of this.chips) total += denom * count;
    return total;
  }

  add(amount: number): this {
    let remaining = Math.round(amount);
    for (const denom of [...CHIP_DENOMINATIONS].reverse()) {
      const count = Math.floor(remaining / denom);
      if (count > 0) {
        this.chips.set(denom, (this.chips.get(denom) ?? 0) + count);
        remaining -= count * denom;
      }
    }
    return this;
  }

  /** Remove chips from the stack; returns false if the stack cannot cover the amount. */
  remove(amount: number): boolean {
    if (amount < 0 || amount > this.total) return false;
    // Work on a copy so a failed removal never partially drains the stack.
    const working = new Map(this.chips);
    let remaining = Math.round(amount);
    for (const denom of [...CHIP_DENOMINATIONS].reverse()) {
      const take = Math.min(Math.floor(remaining / denom), working.get(denom) ?? 0);
      if (take > 0) {
        working.set(denom, working.get(denom)! - take);
        remaining -= take * denom;
      }
    }
    if (remaining !== 0) return false;
    for (const [denom, count] of working) {
      if (count === 0) this.chips.delete(denom);
      else this.chips.set(denom, count);
    }
    return true;
  }

  canCover(amount: number): boolean {
    return amount <= this.total;
  }

  breakdown(): ChipBreakdown[] {
    return CHIP_DENOMINATIONS.map((denomination) => ({
      denomination,
      count: this.chips.get(denomination) ?? 0,
    }));
  }

  clone(): ChipStack {
    return new ChipStack(Object.fromEntries(this.chips));
  }
}

export interface SeatState {
  id: string;
  stack: number;
  /** Chips committed during the current betting round. */
  bet: number;
  /** Chips committed during the whole hand (used for side pots). */
  contributed: number;
  folded: boolean;
  allIn: boolean;
}

export interface SidePot {
  level: number;
  amount: number;
  eligible: string[];
}

/**
 * Table bank: tracks stacks, bets, folds, all-ins, the pot and side pots.
 * All amounts are whole chips; methods return the amount actually moved.
 */
export class Bank {
  private readonly seats = new Map<string, SeatState>();

  constructor(players: readonly { id: string; stack: number }[] = []) {
    for (const player of players) this.addPlayer(player.id, player.stack);
  }

  addPlayer(id: string, stack: number): this {
    this.seats.set(id, { id, stack: Math.max(0, Math.round(stack)), bet: 0, contributed: 0, folded: false, allIn: false });
    return this;
  }

  removePlayer(id: string): this {
    this.seats.delete(id);
    return this;
  }

  getSeat(id: string): SeatState {
    const seat = this.seats.get(id);
    if (!seat) throw new Error(`Unknown player: ${id}`);
    return seat;
  }

  has(id: string): boolean {
    return this.seats.has(id);
  }

  getStack(id: string): number {
    return this.getSeat(id).stack;
  }

  getBet(id: string): number {
    return this.getSeat(id).bet;
  }

  getPot(): number {
    let pot = 0;
    for (const seat of this.seats.values()) pot += seat.bet;
    return pot;
  }

  /** Total committed across the whole hand. */
  getCommitted(): number {
    let total = 0;
    for (const seat of this.seats.values()) total += seat.contributed;
    return total;
  }

  /** Commit up to `amount` chips from a player's stack into the current bet. */
  placeBet(id: string, amount: number): number {
    const seat = this.getSeat(id);
    if (seat.folded || amount <= 0) return 0;
    const actual = Math.min(Math.round(amount), seat.stack);
    seat.stack -= actual;
    seat.bet += actual;
    seat.contributed += actual;
    if (seat.stack === 0) seat.allIn = true;
    return actual;
  }

  /** Raise so that this player's total round bet equals `target`. */
  raiseTo(id: string, target: number): number {
    const seat = this.getSeat(id);
    if (seat.folded) return 0;
    return this.placeBet(id, Math.max(0, target - seat.bet));
  }

  /** Match the highest bet at the table. */
  call(id: string): number {
    return this.raiseTo(id, this.currentBet());
  }

  fold(id: string): this {
    const seat = this.getSeat(id);
    seat.folded = true;
    return this;
  }

  goAllIn(id: string): number {
    const seat = this.getSeat(id);
    return this.placeBet(id, seat.stack);
  }

  currentBet(): number {
    let highest = 0;
    for (const seat of this.seats.values()) if (!seat.folded) highest = Math.max(highest, seat.bet);
    return highest;
  }

  /** Award chips to a player (e.g. pot payout). */
  award(id: string, amount: number): number {
    const seat = this.getSeat(id);
    const payout = Math.max(0, Math.round(amount));
    seat.stack += payout;
    return payout;
  }

  /** Distribute a list of absolute amounts. */
  settle(payouts: readonly { id: string; amount: number }[]): this {
    for (const payout of payouts) this.award(payout.id, payout.amount);
    return this;
  }

  /**
   * Split all committed chips into a main pot and side pots.
   * Folded players' chips stay in the pot but they are never eligible to win.
   */
  buildPots(): SidePot[] {
    const seats = [...this.seats.values()];
    const live = seats.filter((seat) => !seat.folded);
    if (!live.length) return [];

    const levels = [...new Set(seats.map((seat) => seat.contributed).filter((v) => v > 0))].sort((a, b) => a - b);
    const pots: SidePot[] = [];
    let previous = 0;

    for (const level of levels) {
      let amount = 0;
      for (const seat of seats) {
        amount += Math.min(seat.contributed, level) - Math.min(seat.contributed, previous);
      }
      const eligible = live.filter((seat) => seat.contributed >= level).map((seat) => seat.id);
      const last = pots[pots.length - 1];
      if (amount <= 0) {
        previous = level;
        continue;
      }
      if (last && last.level === previous && last.eligible.join() === eligible.join()) {
        last.amount += amount;
      } else {
        pots.push({ level, amount, eligible });
      }
      previous = level;
    }
    return pots;
  }

  /** Clear per-round bets after a betting round is collected. */
  resetRound(): this {
    for (const seat of this.seats.values()) seat.bet = 0;
    return this;
  }

  /** Reset everything for a new hand while keeping stacks. */
  resetHand(): this {
    for (const seat of this.seats.values()) {
      seat.bet = 0;
      seat.contributed = 0;
      seat.folded = false;
      seat.allIn = false;
    }
    return this;
  }

  allIds(): string[] {
    return [...this.seats.keys()];
  }

  activeIds(): string[] {
    return [...this.seats.values()].filter((seat) => !seat.folded).map((seat) => seat.id);
  }
}
