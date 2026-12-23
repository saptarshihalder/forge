// One order, several workshops. Who does which step, how long it takes, what it costs, and what
// to quote. Work moves in small lots, so every step runs at once after the first lot arrives and
// the slowest step sets the pace.

import { ASSUME, type Book, type Item } from './shop.ts';

export interface Maker {
  name: string;
  phone?: string;
  /** machines by capability index */
  machines: ReadonlyMap<number, number>;
  /** share of the week they could give this */
  free: number;
}
export interface JobStep {
  cap: number;
  minutes: number;
  /** machine hours for the whole order */
  hours: number;
  /** who does it, and how many pieces each */
  who: { maker: Maker; pieces: number }[];
  /** working days this step needs on its own */
  days: number;
}
export interface Job {
  steps: JobStep[];
  /** steps nobody on the list can do */
  missing: number[];
  /** the step that sets the pace */
  slowest?: number;
  /** working days: if things go to plan, and if they don't */
  days: [number, number];
  cost: { material: number; work: number; moving: number; spoiled: number; tooling: number; running: number };
  total: number;
  /** rupees a piece to quote, before GST */
  quote: number;
  /** what we think buyers usually pay for one */
  usual: number;
}

export const MARGIN = 0.12;
/** Rupees to move one lot from one workshop to the next, and days it takes. */
export const MOVE = { rs: 250, days: 1 };
const DAY = 8;
/** Days to get material in. */
const START = 4;

export function planJob(book: Book, it: Item, pieces: number, lot: number, makers: Maker[]): Job {
  const made = pieces * (1 + ASSUME.reject[1]), steps: JobStep[] = [];
  for (const { cap, minutes } of it.steps) {
    const able = makers.map((maker) => ({ maker, speed: ((maker.machines.get(cap) ?? 0) * maker.free * DAY * 60) / minutes })).filter((x) => x.speed > 0).sort((a, b) => b.speed - a.speed);
    const speed = able.reduce((a, x) => a + x.speed, 0);
    // Share by speed, in whole lots, fastest first.
    let left = pieces;
    const who = able.map(({ maker, speed: s }, i) => {
      const n = i === able.length - 1 ? left : Math.min(left, Math.round((pieces * s) / speed / lot) * lot);
      left -= n;
      return { maker, pieces: n };
    }).filter((x) => x.pieces > 0);
    if (left > 0 && who.length) who[0].pieces += left;
    steps.push({ cap, minutes, hours: (made * minutes) / 60, who, days: speed ? made / speed : 0 });
  }
  const missing = steps.filter((s) => !s.who.length).map((s) => s.cap), slowest = steps.reduce((a, s) => (s.days > a.days ? s : a), steps[0]);
  // A move happens wherever the next step is not in the same set of hands.
  const moves = steps.slice(1).filter((s, i) => !(s.who.length === 1 && steps[i].who.length === 1 && s.who[0].maker === steps[i].who[0].maker)).length + 1;
  const first = steps.reduce((a, s) => a + (s === slowest || !s.days ? 0 : (s.days * Math.min(lot, pieces)) / pieces), 0);
  const go = slowest.days + first + moves * MOVE.days, plan = Math.ceil(START + go), slow = Math.ceil(START * 1.5 + go * 1.6);
  const steel = it.kg * book.materials.get(it.material)!.rs + it.bought, work = steps.reduce((a, s) => a + ((pieces * s.minutes) / 60) * book.rates[s.cap]!.jobwork, 0);
  const cost = { material: steel * pieces, work, moving: Math.ceil(pieces / lot) * moves * MOVE.rs, spoiled: (steel * pieces + work) * ASSUME.reject[1], tooling: it.tooling, running: 0 };
  cost.running = (cost.material + cost.work + cost.moving) * 0.05;
  const total = Object.values(cost).reduce((a, b) => a + b, 0);
  return { steps, missing, slowest: slowest.days ? slowest.cap : undefined, days: [plan, slow], cost, total, quote: total / pieces / (1 - MARGIN), usual: it.price[1] };
}

/** Most pieces these workshops can finish in time, going by the careful estimate. */
export function within(book: Book, it: Item, days: number, lot: number, makers: Maker[], top: number): number {
  let lo = 0, hi = top;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (planJob(book, it, mid, lot, makers).days[1] <= days) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}
