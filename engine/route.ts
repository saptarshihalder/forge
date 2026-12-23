// The linker. When a district cannot do every operation itself, send parts to a district that
// can and bring them back. For a given set of partners the cheapest path of each part is a
// shortest path through (operation, place), so it is exact; partner sets are enumerated.

import { km } from './num.ts';
import type { Product, Step } from './lang.ts';
import type { World } from './world.ts';

export interface Stop {
  cap: number;
  /** district index, or COURIER for a service bought by post, or NOBODY */
  at: number;
  chance: number;
  /** only a sample or a file travels, not the lot */
  light: boolean;
}

export const COURIER = -2;
export const NOBODY = -1;

export interface PartRoute {
  name: string;
  /** kg per finished unit */
  mass: number;
  stops: Stop[];
  km: number;
  /** Rs per finished unit */
  freight: number;
}

export interface RoutePlan {
  home: number;
  partners: number[];
  parts: PartRoute[];
  /** operations nobody on the map can do with enough confidence */
  missing: number[];
  /** Rs per finished unit: trucks and couriers, then coordination */
  freight: number;
  overhead: number;
  /** chance that every capability we rely on is really there */
  chance: number;
  lot: number;
}

export interface RouteOptions {
  /** how sure we must be that a place has a capability before relying on it */
  sure?: number;
  maxPartners?: number;
  /** Rs per partner per lot: calls, inspection, e-way bills */
  overhead?: number;
  /** Rs per lot, per nat of doubt, for visits and delays when a capability has to be confirmed */
  doubt?: number;
  /** capabilities secured at home, for "what if we bought this" */
  secured?: Uint8Array;
}

const LIGHT = new Set(['code', 'pcb', 'tool', 'pattern', 'gauge', 'ndt', 'cert']);
const LIGHT_SHARE = 0.05;
const ROAD = 1.3;
/** Rs per kg for a part-load truck over this many straight-line km. */
export const freightRate = (d: number) => (d < 1 ? 0 : 1.5 + 0.005 * d * ROAD);

export function route(world: World, product: Product, home: number, beliefs: Float64Array[], opts: RouteOptions = {}): RoutePlan {
  const { sure = 0.6, maxPartners = 3, overhead = 3000, doubt = 20000, secured } = opts;
  const { districts } = world, lot = Math.max(1, Math.round(product.units / 12));
  /** Rs per lot for a service hired by post, its yearly price spread over twelve lots */
  const courier = (k: number) => (world.caps[k].borrow === undefined ? Infinity : (world.caps[k].borrow! * 1e5) / 12);
  const has = (at: number, k: number) => (at === home && secured?.[k] ? 1 : beliefs[at][k]);
  const idx = (s: Step) => s.any.map((id) => world.cap(id).index);

  const total = product.parts.reduce((a, p) => a + p.mass * p.qty, 0);
  const jobs = [
    ...product.parts.map((p) => ({ name: p.name, mass: p.mass * p.qty, steps: p.route.map(idx) })),
    { name: 'finished product', mass: total, steps: [...product.ship.filter((s) => s.any[0] === 'fit'), ...product.tests, ...product.ship.filter((s) => s.any[0] !== 'fit')].map(idx) },
  ].filter((j) => j.steps.length);

  // Operations home cannot be relied on for, and who could do them.
  const gaps: number[][] = [], gapKey = new Set<string>();
  for (const j of jobs) for (const any of j.steps) {
    const key = any.join();
    const local = any.some((k) => has(home, k) >= sure || courier(k) < Infinity);
    if (!gapKey.has(key) && !local) gapKey.add(key), gaps.push(any);
  }
  const dist = districts.map((d) => km(d, districts[home]));
  const near = districts.map((_, i) => i).filter((i) => i !== home).sort((a, b) => dist[a] - dist[b]);
  const covers = (i: number, any: number[]) => any.some((k) => beliefs[i][k] >= sure);
  const open: number[][] = [], missing: number[] = [];
  for (const g of gaps) {
    if (near.some((i) => covers(i, g))) open.push(g);
    else missing.push(g[0]);
  }
  const pool = [...new Set(open.flatMap((g) => near.filter((i) => covers(i, g)).slice(0, 6)))];
  const mask = new Map(pool.map((i) => [i, open.reduce((m, g, b) => (covers(i, g) ? m | (1 << b) : m), 0)]));
  const all = (1 << open.length) - 1;

  let bestPlan: { cost: number; partners: number[]; parts: PartRoute[] } | undefined;
  const consider = (partners: number[]) => {
    let cost = partners.length * overhead;
    const parts: PartRoute[] = [];
    for (const j of jobs) {
      const r = shortest(j, [home, ...partners]);
      cost += r.cost;
      if (bestPlan && cost >= bestPlan.cost) return;
      parts.push(r.part);
    }
    bestPlan = { cost, partners, parts };
  };

  const shortest = (job: (typeof jobs)[number], places: number[]) => {
    const n = places.length, load = job.mass * lot;
    const leg = (a: number, b: number) => (a === b ? 0 : freightRate(km(districts[places[a]], districts[places[b]])) * load);
    type Cell = { cost: number; stops: Stop[] };
    let row: (Cell | undefined)[] = places.map((_, i) => (i === 0 ? { cost: 0, stops: [] } : undefined));
    for (const any of job.steps) {
      const next: (Cell | undefined)[] = new Array(n).fill(undefined);
      const put = (i: number, cost: number, from: Cell, stop: Stop) => {
        if (!next[i] || cost < next[i]!.cost - 1e-9) next[i] = { cost, stops: [...from.stops, stop] };
      };
      row.forEach((from, a) => {
        if (!from) return;
        for (let b = 0; b < n; b++) for (const k of any) {
          const chance = has(places[b], k), light = LIGHT.has(world.caps[k].id);
          if (chance < sure) continue;
          const risk = -Math.log(chance) * doubt, stop = { cap: k, at: places[b], chance, light };
          if (light) put(a, from.cost + risk + 2 * LIGHT_SHARE * leg(a, b), from, stop);
          else put(b, from.cost + risk + leg(a, b), from, stop);
        }
        for (const k of any) if (courier(k) < Infinity) put(a, from.cost + courier(k), from, { cap: k, at: COURIER, chance: 1, light: true });
        // Nobody can do it: keep going so the rest of the route is still planned.
        if (!any.some((k) => courier(k) < Infinity || places.some((p) => has(p, k) >= sure)))
          put(a, from.cost, from, { cap: any[0], at: NOBODY, chance: 0, light: true });
      });
      row = next;
    }
    let end = 0, cost = Infinity;
    row.forEach((c, i) => c && c.cost + leg(i, 0) < cost && ((cost = c.cost + leg(i, 0)), (end = i)));
    const stops = row[end]!.stops;
    let at = 0, far = 0, freight = 0;
    for (const s of stops) {
      if (s.at < 0) continue;
      const b = places.indexOf(s.at), d = km(districts[places[at]], districts[s.at]) * ROAD;
      if (s.light) (far += 2 * d), (freight += 2 * LIGHT_SHARE * leg(at, b));
      else (far += d), (freight += leg(at, b)), (at = b);
    }
    far += km(districts[places[at]], districts[places[0]]) * ROAD;
    freight += leg(at, 0);
    return { cost, part: { name: job.name, mass: job.mass, stops, km: far, freight: freight / lot } };
  };

  const enumerate = (from: number, chosen: number[], got: number) => {
    if (got === all) consider(chosen);
    if (chosen.length === maxPartners) return;
    for (let i = from; i < pool.length; i++) {
      const m = mask.get(pool[i])!;
      if ((m | got) !== got) enumerate(i + 1, [...chosen, pool[i]], got | m);
    }
  };
  enumerate(0, [], 0);
  if (!bestPlan) {
    // Too scattered for a few partners: cover greedily, nearest first.
    const chosen: number[] = [];
    let got = 0;
    while (got !== all) {
      const pick = pool.filter((i) => !chosen.includes(i)).sort((a, b) =>
        bits(mask.get(b)! & ~got) - bits(mask.get(a)! & ~got) || dist[a] - dist[b])[0];
      chosen.push(pick);
      got |= mask.get(pick)!;
    }
    consider(chosen);
  }
  const { partners, parts } = bestPlan!;
  const relied = new Map<string, number>();
  for (const p of parts) for (const s of p.stops) if (s.at >= 0) relied.set(`${s.cap}@${s.at}`, s.chance);
  return {
    home, partners: partners.filter((d) => parts.some((p) => p.stops.some((s) => s.at === d))), parts, missing, lot,
    freight: parts.reduce((a, p) => a + p.freight, 0) + parts.flatMap((p) => p.stops).reduce((a, s) => a + (s.at === COURIER ? courier(s.cap) / lot : 0), 0),
    overhead: (partners.length * overhead) / lot,
    chance: missing.length ? 0 : [...relied.values()].reduce((a, b) => a * b, 1),
  };
}

/**
 * Which outsourced step is worth bringing home? For each one, the running cost it would save
 * against the price of setting it up here, given the tools already in the district.
 */
export function inline(world: World, product: Product, home: number, beliefs: Float64Array[], plan: RoutePlan, opts: RouteOptions = {}) {
  const away = new Set(plan.parts.flatMap((p) => p.stops.filter((s) => s.at !== home && s.at !== COURIER).map((s) => s.cap)));
  const running = (r: RoutePlan) => r.freight + r.overhead, q = beliefs[home], out: { cap: number; saves: number; setUp: number; built: boolean; days: number }[] = [];
  for (const k of away) {
    const secured = opts.secured?.slice() ?? new Uint8Array(world.caps.length), c = world.caps[k];
    secured[k] = 1;
    const saves = running(plan) - running(route(world, product, home, beliefs, { ...opts, secured }));
    const built = c.build !== undefined && c.needs.every((id) => q[world.cap(id).index] >= 0.6 || opts.secured?.[world.cap(id).index]);
    const setUp = built ? c.build! : c.buy;
    if (saves > 0.01) out.push({ cap: k, saves, setUp, built, days: (setUp * 1e5 * 365) / (saves * product.units) });
  }
  return out.sort((a, b) => a.days - b.days);
}

const bits = (x: number) => {
  let n = 0;
  for (; x; x &= x - 1) n++;
  return n;
};
