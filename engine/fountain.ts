// Reliability from unreliable workshops.
//
// A fountain code recovers a file from any large enough handful of packets, whichever arrive.
// Identical parts have the same property: an order for 1,000 is done when any 1,000 good ones
// exist. So hand out small lots on demand, never wait for a particular shop, and stop when the
// bucket is full.

import { quantile, rng, type Rng } from './num.ts';

export interface Shop {
  name: string;
  /** good-day output, pieces */
  rate: number;
  /** share of pieces rejected */
  scrap: number;
  /** mean days between stoppages, and typical days stopped */
  upDays: number;
  downDays: number;
  /** chance per day of walking away for good */
  quits: number;
}

export interface Order {
  pieces: number;
  lot: number;
  /** promised delivery, days */
  due: number;
}

export type Policy = 'single' | 'split' | 'fountain';

export interface Delivery {
  shop: number;
  start: number;
  end: number;
  good: number;
}

export interface Run {
  days: number;
  deliveries: Delivery[];
  /** periods when a shop was stopped */
  stops: { shop: number; start: number; end: number }[];
  /** good pieces made beyond the order */
  extra: number;
}

/** A plausible neighbourhood of small shops. */
export function neighbourhood(count: number, seed: number | string): Shop[] {
  const r = rng(seed);
  return Array.from({ length: count }, (_, i) => ({
    name: `Shop ${i + 1}`,
    rate: 12 * r.lognormal(0.45), scrap: 0.02 + 0.06 * r(), upDays: 9 + 12 * r(), downDays: 1.5 + 2 * r(), quits: 0.004 + 0.008 * r(),
  }));
}

/** One factory with the same total output. Better run, but still one address. */
export function factory(shops: Shop[]): Shop {
  return { name: 'One supplier', rate: shops.reduce((a, s) => a + s.rate, 0), scrap: 0.03, upDays: 25, downDays: 6, quits: 0.004 };
}

const NEVER = 400;

/** A shop's own calendar: turns days of work into real dates, with stoppages. */
class Calendar {
  readonly stops: { start: number; end: number }[] = [];
  private t = 0;
  private readonly s: Shop;
  private readonly r: Rng;
  private readonly gone: number;

  constructor(s: Shop, r: Rng, killed: number) {
    this.s = s;
    this.r = r;
    this.gone = Math.min(killed, r.exponential(1 / s.quits));
    this.next();
  }
  private next() {
    this.t += this.r.exponential(this.s.upDays);
    const start = Math.min(this.t, this.gone);
    const end = start >= this.gone ? NEVER : Math.min(NEVER, start + this.s.downDays * this.r.lognormal(0.9));
    this.stops.push({ start, end });
    this.t = end;
  }
  finish(from: number, work: number): number {
    let t = from, i = 0;
    for (;;) {
      if (t >= NEVER) return NEVER;
      while (i >= this.stops.length) this.next();
      const { start, end } = this.stops[i++];
      if (end <= t) continue;
      if (start > t) {
        if (t + work <= start) return t + work;
        work -= start - t;
      }
      t = end;
    }
  }
}

/** `killed[i]` is the day someone shuts shop i. */
export function simulate(shops: Shop[], order: Order, policy: Policy, seed: number | string, killed: number[] = []): Run {
  const team = policy === 'single' ? [factory(shops)] : shops;
  const cal = team.map((s, i) => new Calendar(s, rng(`${seed}/${i}`), killed[i] ?? NEVER));
  const deliveries: Delivery[] = [];
  // Every shop has its own luck, so stopping one does not change what happens to the others.
  const luck = team.map((_, i) => rng(`${seed}/lots/${i}`)), pace = team.map((s, i) => s.rate * luck[i].lognormal(0.1));
  const make = (i: number, from: number, pieces: number) => {
    const slow = luck[i].lognormal(0.15), bad = team[i].scrap * luck[i].lognormal(0.4);
    const end = cal[i].finish(from, (pieces / pace[i]) * slow);
    const d = { shop: i, start: from, end, good: end >= NEVER ? 0 : Math.round(pieces * (1 - bad)) };
    deliveries.push(d);
    return d;
  };
  const free = team.map(() => 0);
  let days = NEVER;

  if (policy === 'fountain' || policy === 'single') {
    // Whoever is free takes the next lot. Nothing is assigned in advance.
    let made = 0;
    for (let guard = 0; guard < 20000; guard++) {
      let i = 0;
      for (let j = 1; j < free.length; j++) if (free[j] < free[i]) i = j;
      if (free[i] >= NEVER || (made >= order.pieces && arrived(deliveries, order.pieces) <= free[i])) break;
      const d = make(i, free[i], order.lot);
      made += d.good;
      free[i] = d.end;
    }
    days = arrived(deliveries, order.pieces);
  } else {
    // Everyone gets a fixed share. The buyer chases: whatever is badly late is cancelled and split
    // again among the shops that delivered.
    let need = order.pieces, from = 0, alive = team.map((_, i) => i);
    while (need > 0 && alive.length) {
      const total = alive.reduce((a, i) => a + team[i].rate, 0), late = from + (1.5 * need) / total + 3;
      let short = 0;
      const kept: number[] = [];
      for (const i of alive) {
        let left = (need * team[i].rate) / total, t = from;
        while (left > 0) {
          const d = make(i, t, Math.min(order.lot, Math.ceil(left * 1.04)));
          if (d.end > late) {
            deliveries.pop();
            break;
          }
          t = d.end;
          left -= d.good;
        }
        if (left > 0) short += left;
        else kept.push(i);
      }
      need = short;
      from = late;
      alive = kept;
    }
    days = arrived(deliveries, order.pieces);
  }
  const stops = cal.flatMap((c, shop) => c.stops.filter((s) => s.start < days).map((s) => ({ shop, ...s })));
  const good = deliveries.filter((d) => d.end <= days).reduce((a, d) => a + d.good, 0);
  return { days, deliveries: deliveries.sort((a, b) => a.end - b.end), stops, extra: Math.max(0, good - order.pieces) };
}

/** The day the order fills up. */
function arrived(ds: Delivery[], pieces: number): number {
  let have = 0;
  for (const d of [...ds].sort((a, b) => a.end - b.end)) if ((have += d.good) >= pieces) return d.end;
  return NEVER;
}

export interface Odds {
  onTime: number;
  median: number;
  /** nine orders in ten are done by this day */
  p90: number;
  days: number[];
}

export function odds(shops: Shop[], order: Order, policy: Policy, runs = 400, killed: number[] = []): Odds {
  const days = Array.from({ length: runs }, (_, i) => simulate(shops, order, policy, `run ${i}`, killed).days).sort((a, b) => a - b);
  return { onTime: days.filter((d) => d <= order.due).length / runs, median: quantile(days, 0.5), p90: quantile(days, 0.9), days };
}
