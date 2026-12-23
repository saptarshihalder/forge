// One plan for the whole country.
//
// Left alone, every district would make the same few profitable things and flood the market. So
// each product gets a price for shelf space, which rises while too many districts want in and
// falls while there is room. Given prices, each district solves its own problem exactly; the
// prices are what make them specialise. The same prices give a proven upper limit on any plan.
//
// "The market" here is only what India imported last year. A line that would sell more than
// that is worth nothing extra, which keeps the totals honest.

import { believe } from './belief.ts';
import { best, chances, cost, setUp, type Problem } from './ladder.ts';
import { imports, worth, type World } from './world.ts';

export interface Market {
  hs: string[];
  /** yearly imports, Rs lakh */
  size: Float64Array;
  /** product index -> market index */
  of: number[];
  output: Float64Array;
  worth: Float64Array;
}

export function market(world: World): Market {
  const hs = [...new Set(world.products.map((p) => p.hs))];
  return {
    hs, size: Float64Array.from(hs, (h) => imports(world, h).world), of: world.products.map((p) => hs.indexOf(p.hs)),
    output: Float64Array.from(world.products, (p) => (p.units * p.price) / 1e5),
    worth: Float64Array.from(world.products, (p) => worth(world, p, 'value')),
  };
}

export const problems = (world: World): Problem[] => world.districts.map((d) => setUp(world, believe(world, d)));

/** What one district does when money costs `rate` and shelf space costs `price` (Rs of value per Rs of sales). */
export function respond(P: Problem, m: Market, rate: number, price: ArrayLike<number>) {
  const weight = (i: number) => Math.max(0, m.worth[i] - price[m.of[i]] * m.output[i]);
  const Q: Problem = { ...P, products: P.products.map((p, i) => ({ ...p, worth: weight(i) })) };
  const b = best(Q, rate), c = chances(P, b.set);
  return { set: b.set, cost: cost(P, b.set), net: -b.value, lines: c.map((x, i) => (weight(i) > 0 ? x : 0)), able: c };
}
export type Response = ReturnType<typeof respond>;

/** Sell the best-paying lines first until each market is full. Returns the lines actually run, per product. */
export function sell(m: Market, able: Float64Array): { lines: Float64Array; value: number; sales: number } {
  const left = m.size.slice(), lines = new Float64Array(able.length);
  const order = [...able.keys()].sort((a, b) => m.worth[b] / m.output[b] - m.worth[a] / m.output[a]);
  let value = 0, sales = 0;
  for (const p of order) {
    const s = Math.min(able[p] * m.output[p], left[m.of[p]]);
    left[m.of[p]] -= s;
    lines[p] = s / m.output[p];
    value += lines[p] * m.worth[p];
    sales += s;
  }
  return { lines, value, sales };
}

export interface NationalPoint {
  rate: number;
  cost: number;
  value: number;
  /** no plan costing this much can do better */
  ceiling: number;
  sales: number;
  lines: Float64Array;
  price: Float64Array;
  responses: Response[];
}

/**
 * Solve for one price of money. `ask` runs every district (in parallel if it likes). Prices move
 * by projected subgradient steps, starting from the last answer.
 */
export async function settle(
  m: Market, rate: number, start: Float64Array, ask: (rate: number, price: Float64Array) => Promise<Response[]>, steps = 40,
): Promise<NationalPoint> {
  const price = start.slice();
  let win: NationalPoint | undefined, bound = { dual: Infinity, price: start };
  const seen: NationalPoint[] = [];
  for (let t = 0; t < steps; t++) {
    const rs = await ask(rate, price);
    const wanted = new Float64Array(m.hs.length), able = new Float64Array(m.of.length);
    let dual = 0, spend = 0;
    for (const r of rs) {
      dual += r.net;
      spend += r.cost;
      r.lines.forEach((x, p) => (wanted[m.of[p]] += x * m.output[p]));
      r.able.forEach((x, p) => (able[p] += x));
    }
    m.size.forEach((s, h) => (dual += price[h] * s));
    if (dual < bound.dual) bound = { dual, price: price.slice() };
    const s = sell(m, able);
    seen.push({ rate, cost: spend, value: s.value, ceiling: 0, sales: s.sales, lines: s.lines, price: price.slice(), responses: rs });
    const eta = 0.35 / Math.sqrt(1 + t);
    wanted.forEach((w, h) => (price[h] = Math.min(0.6, Math.max(0, price[h] + eta * 0.3 * ((w - m.size[h]) / Math.max(w, m.size[h], 1))))));
  }
  for (const p of seen) {
    p.ceiling = Math.max(p.value, bound.dual + rate * p.cost);
    if (!win || p.value - rate * p.cost > win.value - rate * win.cost) win = p;
  }
  return { ...win!, price: bound.price };
}
