// Dumps what the TypeScript engine believes and decides, for verify.py to recompute from scratch.
//   node research/export.ts > /tmp/engine.json

import { believe } from '../engine/belief.ts';
import { clear, type Debt } from '../engine/clearing.ts';
import { judge, unit, type Reading } from '../engine/coupon.ts';
import * as L from '../engine/ladder.ts';
import { loadWorld } from '../engine/load.ts';
import { rng } from '../engine/num.ts';
import type { Goal } from '../engine/world.ts';

const world = loadWorld();
const ids = ['howrah', 'hooghly', 'bhopal', 'raisen', 'indore', 'ludhiana', 'coimbatore', 'nagaur', 'kamrup', 'jamnagar'];

const debts = (seed: number, firms: number, bills: number): Debt[] => {
  const r = rng(`export ${seed}`), out: Debt[] = [];
  while (out.length < bills) {
    const a = Math.floor(firms * r() ** 1.7), b = Math.floor(firms * r() ** 1.2);
    if (a !== b) out.push({ from: `F${a}`, to: `F${b}`, amount: Math.round(20000 * r.lognormal(1.1)) });
  }
  return out;
};

const readings = (seed: number, spread: number, bias: number): Reading[] => {
  const r = rng(`coupon ${seed}`);
  return [36, 25, 16, 10, 12, 36, 25, 16, 10, 12, 36, 25, 16, 10, 12].map((size) => ({
    size, gauge: 'micrometer', got: size + ((bias + spread * r.normal()) * unit(size) + 4 * r.normal()) / 1000,
  }));
};

console.log(JSON.stringify({
  beliefs: Object.fromEntries(world.districts.map((d) => [d.id, [...believe(world, d)]])),
  ladders: ids.flatMap((id) => (['value', 'jobs', 'imports'] as Goal[]).map((goal) => {
    const P = L.setUp(world, believe(world, world.district(id)), { goal }), lad = L.ladder(P);
    return { id, goal, gap: lad.gap, rungs: lad.rungs.map((r) => ({ cost: r.cost, value: r.value, rate: Number.isFinite(r.rate) ? r.rate : null, set: [...r.set.keys()].filter((k) => r.set[k]).map((k) => world.caps[k].id) })) };
  })),
  clearing: [1, 2, 3, 4, 5, 6].map((s) => {
    const ds = debts(s, 30 * s, 110 * s), c = clear(ds);
    return { debts: ds, before: c.before, after: c.after };
  }),
  coupons: [[1, 3, 0], [2, 8, 4], [3, 20, -6]].map(([s, spread, bias]) => {
    const rs = readings(s, spread, bias);
    return { readings: rs, verdict: judge(rs) };
  }),
}));
