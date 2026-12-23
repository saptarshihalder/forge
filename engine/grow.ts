// Machines that pay for machines. Start with what a workshop earns today, put part of it aside,
// and spend it on the next thing: a machine, working money, or a second product. Which order gets
// to the best place soonest?
//
// Each set of additions is a point. Going from one point to the next takes its cost divided by
// what the workshop is earning at the time. So the fastest way up is a shortest path, and
// Dijkstra finds it exactly for the additions considered.

import { mix, type Book, type Choice, type Item, type Workshop } from './shop.ts';
import type { World } from './world.ts';

/** Share of profit put back in. */
export const SAVED = 0.6;
/** Rupees of working money added in one go. */
export const STOCK = [50_000, 100_000, 200_000, 400_000];
const LINES = 3;
/** Months to find buyers and settle in before the next step, and the smallest rise worth the trouble. */
const SETTLE = 2, RISE = 1.08;

export type Add = { cap: number; built: boolean } | { stock: number } | { line: Item };
export interface Stage {
  /** months from now */
  at: number;
  add?: Add;
  cost: number;
  items: Item[];
  /** likely profit a month from here */
  profit: number;
}

export function grow(world: World, book: Book, w: Workshop, near: ArrayLike<number>, first: Choice, months = 36): Stage[] {
  const machines = new Map(w.machines), spare = w.cash - first.setUp;
  for (const c of first.buys) machines.set(c, Math.max(1, machines.get(c) ?? 0));
  const has = new Set([...machines].filter(([, n]) => n > 0).map(([c]) => c));
  const best = (extra: number[], stock: number, lines: number, start?: Item) =>
    mix(world, book, { ...w, cash: spare + stock, machines: new Map([...machines, ...extra.map((c): [number, number] => [c, 1])]) }, near, lines, start);
  const price = (c: number, have: ReadonlySet<number>) => {
    const cap = world.caps[c], buy = book.rates[c]?.small ?? cap.buy * 1e5, able = cap.build !== undefined && cap.needs.every((id) => have.has(world.cap(id).index));
    return able && cap.build! * 1e5 < buy ? { cost: cap.build! * 1e5, built: true } : { cost: buy, built: false };
  };
  const rich = STOCK.reduce((a, b) => a + b, 0), base = best([], rich, LINES).profit;
  const wanted = [...new Set(book.items.flatMap((i) => i.steps.map((s) => s.cap)))]
    .filter((c) => !has.has(c) && price(c, has).cost <= 700_000)
    .map((c) => ({ c, gain: (best([c], rich, LINES).profit - base) / price(c, has).cost })).sort((a, b) => b.gain - a.gain).slice(0, 5).map((x) => x.c);

  interface Node extends Stage {
    id: string;
    owned: number;
    stock: number;
    lines: number;
    from?: Node;
  }
  const memo = new Map<string, { items: Item[]; profit: number }>();
  const start: Node = { id: '0/0/1', owned: 0, stock: 0, lines: 1, at: 0, cost: first.setUp, items: [first.item], profit: first.now.profit };
  const done = new Map<string, Node>(), open = new Map<string, Node>([[start.id, start]]);
  while (open.size) {
    const n = [...open.values()].reduce((a, b) => (b.at < a.at ? b : a));
    open.delete(n.id);
    done.set(n.id, n);
    const have = new Set([...has, ...wanted.filter((_, i) => n.owned & (1 << i))]);
    const go = (owned: number, stock: number, lines: number, cost: number, add: Add | undefined) => {
      const id = `${owned}/${stock}/${lines}`;
      if (done.has(id)) return;
      if (!memo.has(id)) memo.set(id, best(wanted.filter((_, i) => owned & (1 << i)), STOCK.slice(0, stock).reduce((a, b) => a + b, 0), lines));
      const to = memo.get(id)!, fresh = to.items.filter((x) => !n.items.includes(x)), total = cost + fresh.reduce((a, x) => a + x.tooling, 0);
      const at = n.at + Math.max(SETTLE, total / (SAVED * n.profit));
      if (to.profit < n.profit * RISE || at > months || (open.get(id)?.at ?? Infinity) <= at) return;
      open.set(id, { id, owned, stock, lines, at, from: n, add: add ?? { line: fresh[0] ?? to.items[lines - 1] }, cost: total, ...to });
    };
    if (n.profit <= 0) continue;
    wanted.forEach((c, i) => {
      if (n.owned & (1 << i)) return;
      const p = price(c, have);
      go(n.owned | (1 << i), n.stock, n.lines, p.cost, { cap: c, built: p.built });
    });
    if (n.stock < STOCK.length) go(n.owned, n.stock + 1, n.lines, STOCK[n.stock], { stock: STOCK[n.stock] });
    if (n.lines < LINES) go(n.owned, n.stock, n.lines + 1, 0, undefined);
  }
  // The best place reachable in time; ties go to the sooner.
  const end = [...done.values()].reduce((a, b) => (b.profit > a.profit + 1 || (Math.abs(b.profit - a.profit) <= 1 && b.at < a.at) ? b : a));
  const path: Stage[] = [];
  for (let n: Node | undefined = end; n; n = n.from) path.unshift({ at: n.at, add: n.add, cost: n.cost, items: n.items, profit: n.profit });
  return path;
}
