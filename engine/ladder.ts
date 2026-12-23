// What should a district secure first, second, third?
//
// Value. A product pays only when every capability on its route is there, so its expected worth
// is its yearly worth times the product of the chances. Capabilities complement each other: the
// last missing machine is worth more than the first.
//
// Cost. Securing a capability means looking for it (cheap, and often enough), else borrowing it,
// else building it from tools the district already has, else buying it.
//
// Value is supermodular and cost is submodular, so for any price of money `rate` the best set
// maximises value - rate * cost exactly, in polynomial time. As the price falls the best sets
// only grow. That nesting is the ladder: each rung is the best use of its own budget, and
// climbing it never means scrapping something bought earlier. Proof in docs/PAPER.md.

import { minimise, type SetFunction } from './submodular.ts';
import { requirements, type Product } from './lang.ts';
import { worth, type Goal, type World } from './world.ts';

/** Rs lakh to find, visit and sign up one workshop that already has the capability. */
export const SEARCH = 0.05;

export type Verb = 'find' | 'borrow' | 'build' | 'buy';

export interface Problem {
  n: number;
  /** chance the capability is already in the district */
  q: Float64Array;
  /** cheapest outright price: buy or borrow */
  price: Float64Array;
  /** how much cheaper it is to build, given the tools */
  saving: Float64Array;
  needs: number[][];
  products: { id: string; worth: number; req: number[] }[];
  /** products that use each capability */
  usedBy: number[][];
  /** capabilities whose build recipe uses each capability */
  toolFor: number[][];
}

export function outright(cap: { buy: number; borrow?: number }): number {
  return Math.min(cap.buy, cap.borrow ?? Infinity);
}

/** `scale` multiplies prices; `weigh` overrides what each product is worth. */
export function setUp(
  world: World,
  q: Float64Array,
  opts: { goal?: Goal; products?: Product[]; weigh?: (p: Product, i: number) => number; scale?: (cap: number) => number } = {},
): Problem {
  const { goal = 'value', products = world.products, weigh, scale = () => 1 } = opts;
  const n = world.caps.length;
  const price = new Float64Array(n), saving = new Float64Array(n), needs: number[][] = [];
  for (const c of world.caps) {
    price[c.index] = outright(c) * scale(c.index);
    saving[c.index] = c.build === undefined ? 0 : Math.max(0, price[c.index] - c.build * scale(c.index));
    needs.push(saving[c.index] > 0 ? c.needs.map((id) => world.cap(id).index) : []);
  }
  const list = products.map((p, i) => ({
    id: p.id,
    worth: weigh ? weigh(p, i) : worth(world, p, goal),
    // Where a route allows alternatives, take the one that is cheapest to be sure of here.
    req: [...new Set(requirements(p).map((any) => any.map((id) => world.cap(id).index)
      .reduce((a, b) => ((1 - q[b]) * price[b] < (1 - q[a]) * price[a] ? b : a))))],
  }));
  const usedBy: number[][] = Array.from({ length: n }, () => []), toolFor: number[][] = Array.from({ length: n }, () => []);
  list.forEach((p, i) => p.req.forEach((k) => usedBy[k].push(i)));
  needs.forEach((js, k) => js.forEach((j) => toolFor[j].push(k)));
  return { n, q, price, saving, needs, products: list, usedBy, toolFor };
}

/** Expected worth of every product, given that the capabilities in `set` are secured. */
export function chances(P: Problem, set: Uint8Array): Float64Array {
  return Float64Array.from(P.products, (p) => p.req.reduce((a, k) => (set[k] ? a : a * P.q[k]), 1));
}

export function value(P: Problem, set: Uint8Array): number {
  const c = chances(P, set);
  return P.products.reduce((a, p, i) => a + p.worth * c[i], 0);
}

/** Chance that every tool needed to build k is on hand. */
const buildable = (P: Problem, set: Uint8Array, k: number) => P.needs[k].reduce((a, j) => (set[j] ? a : a * P.q[j]), 1);

export function cost(P: Problem, set: Uint8Array): number {
  let c = 0;
  for (let k = 0; k < P.n; k++) if (set[k]) c += costOf(P, set, k);
  return c;
}

export function costOf(P: Problem, set: Uint8Array, k: number): number {
  return SEARCH + (1 - P.q[k]) * (P.price[k] - P.saving[k] * buildable(P, set, k));
}

/** rate * cost - value, with marginals computed along a chain in time proportional to the links touched. */
export function objective(P: Problem, rate: number): SetFunction {
  const term = new Float64Array(P.products.length), tools = new Float64Array(P.n), inside = new Uint8Array(P.n);
  return {
    n: P.n,
    chain(base, order, out) {
      let v = 0, c = 0;
      inside.set(base);
      P.products.forEach((p, i) => {
        let t = p.worth;
        for (const k of p.req) if (!inside[k]) t *= P.q[k];
        term[i] = t;
        v += t;
      });
      for (let k = 0; k < P.n; k++) {
        if (P.saving[k] > 0) tools[k] = buildable(P, inside, k);
        if (inside[k]) c += SEARCH + (1 - P.q[k]) * (P.price[k] - P.saving[k] * tools[k]);
      }
      const start = rate * c - v;
      for (let i = 0; i < order.length; i++) {
        const k = order[i], q = P.q[k];
        let dv = 0, dc = SEARCH + (1 - q) * (P.price[k] - P.saving[k] * (P.saving[k] > 0 ? tools[k] : 0));
        for (const p of P.usedBy[k]) {
          const t = term[p] / q;
          dv += t - term[p];
          term[p] = t;
        }
        for (const m of P.toolFor[k]) {
          const t = tools[m] / q;
          if (inside[m]) dc -= (1 - P.q[m]) * P.saving[m] * (t - tools[m]);
          tools[m] = t;
        }
        inside[k] = 1;
        out[i] = rate * dc - dv;
      }
      return start;
    },
  };
}

/** The best set at one price of money. */
export function best(P: Problem, rate: number, low?: Uint8Array, high?: Uint8Array) {
  const m = minimise(objective(P, rate), low, high);
  return { ...m, cost: cost(P, m.set), worth: value(P, m.set) };
}

export interface Rung {
  /** worth gained a year per rupee, on the step up to this rung */
  rate: number;
  set: Uint8Array;
  added: number[];
  cost: number;
  value: number;
}

export interface Ladder {
  rungs: Rung[];
  /** largest certificate gap met on the way, in units of value */
  gap: number;
  solves: number;
}

/**
 * Every rung, by divide and conquer: draw the line between two known rungs, ask whether any set
 * lies above it, and recurse. Nesting means each question only concerns the capabilities that
 * separate the two rungs.
 */
export function ladder(P: Problem): Ladder {
  const at = (set: Uint8Array) => ({ set, cost: cost(P, set), value: value(P, set) });
  type Point = ReturnType<typeof at>;
  let gap = 0, solves = 0;
  const rungs: Point[] = [];
  const bottom = at(new Uint8Array(P.n));
  const full = new Uint8Array(P.n);
  P.usedBy.forEach((u, k) => (full[k] = u.length ? 1 : 0));
  // Capabilities no product asks for can still be worth having as tools; `best` at a tiny rate decides.
  const top = at(best(P, 1e-7, full).set);

  const climb = (a: Point, b: Point) => {
    if (b.cost - a.cost < 1e-9) return;
    const rate = (b.value - a.value) / (b.cost - a.cost);
    const m = minimise(objective(P, rate), a.set, b.set);
    solves++;
    gap = Math.max(gap, m.gap);
    const line = rate * a.cost - a.value, tol = 1e-8 * (1 + Math.abs(line));
    const same = (s: Uint8Array) => s.every((v, i) => v === m.set[i]);
    if (m.value >= line - tol || same(a.set) || same(b.set)) {
      rungs.push(b);
      return;
    }
    const mid = at(m.set);
    climb(a, mid);
    climb(mid, b);
  };
  climb(bottom, top);

  let prev = bottom;
  const out: Rung[] = [{ rate: Infinity, set: bottom.set, added: [], cost: 0, value: bottom.value }];
  for (const r of rungs) {
    const added: number[] = [];
    r.set.forEach((v, k) => v && !prev.set[k] && added.push(k));
    out.push({ rate: (r.value - prev.value) / (r.cost - prev.cost), set: r.set, added, cost: r.cost, value: r.value });
    prev = r;
  }
  return { rungs: out, gap, solves };
}

/** No plan of this cost can be worth more than this. */
export function ceiling(L: Ladder, budget: number): number {
  for (let i = 1; i < L.rungs.length; i++) {
    const a = L.rungs[i - 1], b = L.rungs[i];
    if (budget < b.cost) return a.value + Math.max(0, budget - a.cost) * b.rate;
  }
  return L.rungs[L.rungs.length - 1].value;
}

export interface Plan {
  set: Uint8Array;
  cost: number;
  value: number;
  /** proven upper limit for this budget */
  ceiling: number;
  /** index of the last whole rung inside the plan */
  rung: number;
}

/** Running totals for a set that only grows, so each question costs a few links instead of a full recount. */
class Tally {
  readonly P: Problem;
  readonly set: Uint8Array;
  /** worth of each product as things stand */
  readonly term: Float64Array;
  /** chance the tools to build each capability are on hand */
  readonly tools: Float64Array;
  cost: number;
  value = 0;

  constructor(P: Problem, set: Uint8Array) {
    this.P = P;
    this.set = set.slice();
    this.term = Float64Array.from(P.products, (p) => p.req.reduce((a, k) => (set[k] ? a : a * P.q[k]), p.worth));
    this.tools = Float64Array.from({ length: P.n }, (_, k) => (P.saving[k] > 0 ? buildable(P, set, k) : 0));
    this.cost = cost(P, set);
    this.term.forEach((t) => (this.value += t));
  }
  copy(from: Tally): this {
    this.set.set(from.set);
    this.term.set(from.term);
    this.tools.set(from.tools);
    [this.cost, this.value] = [from.cost, from.value];
    return this;
  }
  /** What adding k would do to value and cost. */
  gain(k: number): [number, number] {
    const { P, term, tools, set } = this, up = 1 / P.q[k] - 1;
    let dv = 0, dc = SEARCH + (1 - P.q[k]) * (P.price[k] - P.saving[k] * tools[k]);
    for (const p of P.usedBy[k]) dv += term[p] * up;
    for (const m of P.toolFor[k]) if (set[m]) dc -= (1 - P.q[m]) * P.saving[m] * tools[m] * up;
    return [dv, dc];
  }
  add(k: number) {
    const [dv, dc] = this.gain(k), { P, term, tools } = this;
    this.value += dv;
    this.cost += dc;
    for (const p of P.usedBy[k]) term[p] /= P.q[k];
    for (const m of P.toolFor[k]) tools[m] /= P.q[k];
    this.set[k] = 1;
  }
}

const rules = new WeakMap<Problem, Curve[]>();

/**
 * Best plan we can find for a budget. On a rung it is optimal. Between rungs the problem is as
 * hard as a knapsack, so this tries many starts and keeps the best; `ceiling` says how far from
 * perfect the answer could possibly be. The rules of thumb are among the starts, so it never
 * does worse than they would. `seeds` are extra starts, such as the plan for a smaller budget.
 */
export function plan(P: Problem, L: Ladder, budget: number, opts: { starts?: number; seeds?: Uint8Array[] } = {}): Plan {
  let r = 0;
  while (r + 1 < L.rungs.length && L.rungs[r + 1].cost <= budget + 1e-9) r++;
  const start = L.rungs[r];
  let win = { set: start.set, cost: start.cost, value: start.value };
  if (r + 1 < L.rungs.length) {
    const next = L.rungs[r + 1], starts = new Map<string, Tally>(), sure = new Set<Tally>();
    const consider = (s: Uint8Array, always = false) => {
      const id = s.join(''), t = starts.get(id) ?? new Tally(P, s);
      if (t.cost > budget + 1e-9) return;
      starts.set(id, t);
      if (always) sure.add(t);
    };
    for (const s of [start.set, shed(P, next, start.set, budget), shed(P, next, new Uint8Array(P.n), budget), ...(opts.seeds ?? [])]) consider(s, true);
    for (const p of P.products) {
      // A product is worth chasing only as a whole. Much of a route is often nearly certain
      // already, so also try leaving the likely parts to chance.
      const s = start.set.slice(), lean = start.set.slice();
      for (const k of p.req) {
        s[k] = 1;
        if (P.q[k] < 0.8) lean[k] = 1;
      }
      consider(s);
      consider(lean);
    }
    if (!rules.has(P)) rules.set(P, (['greedy', 'popular', 'cheapest'] as const).map((x) => ruleOfThumb(P, x)));
    for (const c of rules.get(P)!) {
      const s = new Uint8Array(P.n);
      c.order.slice(0, c.cost.findLastIndex((x) => x <= budget + 1e-9)).forEach((k) => (s[k] = 1));
      consider(s, true);
    }
    // Spend what is left on the most promising starts.
    const promise = (t: Tally) => t.value + next.rate * (budget - t.cost);
    const ranked = [...starts.values()].filter((t) => !sure.has(t)).sort((a, b) => promise(b) - promise(a));
    const keep = (t: Tally) => {
      fill(P, t, budget);
      if (t.value <= win.value * (1 + 1e-12)) return false;
      win = { set: t.set, cost: t.cost, value: t.value };
      return true;
    };
    for (const t of [...sure, ...ranked.slice(0, opts.starts ?? 24)]) keep(t);
    // Then see whether giving any one thing up buys something better.
    for (let better = true, turns = 0; better && turns < 4; turns++) {
      better = false;
      const from = win.set;
      for (let k = 0; k < P.n; k++) {
        if (!from[k]) continue;
        const s = from.slice();
        s[k] = 0;
        better = keep(new Tally(P, s)) || better;
      }
    }
  }
  return { ...win, ceiling: Math.max(ceiling(L, budget), win.value), rung: r };
}

/** Drop whatever loses least per rupee until the set fits the budget. */
function shed(P: Problem, from: { set: Uint8Array; cost: number }, keep: Uint8Array, budget: number): Uint8Array {
  const s = from.set.slice();
  for (let c = from.cost; c > budget; c = cost(P, s)) {
    const v0 = value(P, s);
    let pick = -1, score = Infinity;
    for (let k = 0; k < P.n; k++) {
      if (!s[k] || keep[k]) continue;
      s[k] = 0;
      const loss = (v0 - value(P, s)) / Math.max(1e-9, c - cost(P, s));
      s[k] = 1;
      if (loss < score) (score = loss), (pick = k);
    }
    if (pick < 0) return keep.slice();
    s[pick] = 0;
  }
  return s;
}

/** Keep adding the best value per rupee that still fits: single capabilities, or whole products. */
function fill(P: Problem, t: Tally, budget: number): void {
  const trial = new Tally(P, t.set);
  for (;;) {
    let pick: number[] | undefined, score = 0;
    for (let k = 0; k < P.n; k++) {
      if (t.set[k]) continue;
      const [dv, dc] = t.gain(k), g = dv / Math.max(1e-6, dc);
      if (g > score && t.cost + dc <= budget + 1e-9) (score = g), (pick = [k]);
    }
    for (const p of P.products) {
      const missing = p.req.filter((k) => !t.set[k]);
      if (missing.length < 2) continue;
      trial.copy(t);
      for (const k of missing) trial.add(k);
      const g = (trial.value - t.value) / Math.max(1e-6, trial.cost - t.cost);
      if (g > score && trial.cost <= budget + 1e-9) (score = g), (pick = missing);
    }
    if (!pick) return;
    for (const k of pick) t.add(k);
  }
}

export interface Curve {
  order: number[];
  cost: number[];
  value: number[];
}

/** The rules of thumb people use instead, for comparison. */
export function ruleOfThumb(P: Problem, rule: 'greedy' | 'popular' | 'cheapest'): Curve {
  const set = new Uint8Array(P.n), used = P.usedBy.map((u) => u.length);
  const out: Curve = { order: [], cost: [0], value: [value(P, set)] };
  for (;;) {
    let pick = -1, score = -Infinity;
    const c0 = cost(P, set), v0 = value(P, set);
    for (let k = 0; k < P.n; k++) {
      if (set[k] || !used[k]) continue;
      let s: number;
      if (rule === 'popular') s = used[k] - P.price[k] * 1e-6;
      else if (rule === 'cheapest') s = -costOf(P, set, k);
      else {
        set[k] = 1;
        s = (value(P, set) - v0) / Math.max(1e-6, cost(P, set) - c0);
        set[k] = 0;
      }
      if (s > score) (score = s), (pick = k);
    }
    if (pick < 0) return out;
    set[pick] = 1;
    out.order.push(pick);
    out.cost.push(cost(P, set));
    out.value.push(value(P, set));
  }
}

/** Value a curve reaches with this budget. */
export function reached(c: Curve, budget: number): number {
  let v = c.value[0];
  c.cost.forEach((x, i) => x <= budget + 1e-9 && (v = Math.max(v, c.value[i])));
  return v;
}

/** How each capability in a plan would most likely be secured, and what it should cost. */
export function how(world: World, P: Problem, set: Uint8Array, k: number): { verb: Verb; cost: number; ifMissing: number } {
  const cap = world.caps[k], tools = P.saving[k] > 0 ? buildable(P, set, k) : 0;
  const ifMissing = P.price[k] - P.saving[k] * tools;
  const verb: Verb = P.q[k] >= 0.75 ? 'find' : tools >= 0.5 ? 'build' : cap.borrow !== undefined && cap.borrow <= cap.buy ? 'borrow' : 'buy';
  return { verb, cost: costOf(P, set, k), ifMissing };
}

/**
 * Which capability should a field team check first? The value of finding out: how much better the
 * best plan gets, on average, once we know for certain whether it is there. Never negative.
 */
export function worthChecking(P: Problem, rate: number): { k: number; gain: number }[] {
  const net = (q: Float64Array) => -minimise(objective({ ...P, q }, rate)).value;
  const now = net(P.q), out: { k: number; gain: number }[] = [];
  for (let k = 0; k < P.n; k++) {
    if (!P.usedBy[k].length && !P.toolFor[k].length) continue;
    const yes = P.q.slice(), no = P.q.slice();
    yes[k] = 1;
    no[k] = 1e-6;
    const q = P.q[k];
    out.push({ k, gain: Math.max(0, q * net(yes) + (1 - q) * net(no) - now) });
  }
  return out.sort((a, b) => b.gain - a.gain);
}
