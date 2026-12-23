// node research/compare.ts
// The planner against the rules of thumb, in all districts, and three ways to place an order.

import { believe } from '../engine/belief.ts';
import { neighbourhood, odds } from '../engine/fountain.ts';
import { cost, ladder, plan, reached, ruleOfThumb, setUp, value } from '../engine/ladder.ts';
import { loadWorld } from '../engine/load.ts';
import { quantile } from '../engine/num.ts';

const world = loadWorld(), BUDGETS = [5, 15, 50, 150], RULES = ['greedy', 'popular', 'cheapest'] as const;
const all = world.districts.map((d) => {
  const P = setUp(world, believe(world, d)), L = ladder(P);
  return { P, L, rules: RULES.map((r) => ruleOfThumb(P, r)) };
});
console.log('Value gained above doing nothing, as a share of the planner\'s gain. Median (worst) over 124 districts.');
console.log('Rs lakh   planner / proven limit   best per rupee    most requested    cheapest first');
for (const b of BUDGETS) {
  const rows = all.map(({ P, L, rules }) => {
    const p = plan(P, L, b), base = L.rungs[0].value;
    return [p.value / p.ceiling, ...rules.map((c) => (reached(c, b) - base) / (p.value - base))];
  });
  const cell = (i: number) => {
    const x = rows.map((r) => r[i]).sort((m, n) => m - n);
    return `${(100 * quantile(x, 0.5)).toFixed(0)}% (${(100 * x[0]).toFixed(0)}%)`;
  };
  console.log(`${String(b).padEnd(10)}${cell(0).padEnd(25)}${cell(1).padEnd(18)}${cell(2).padEnd(18)}${cell(3)}`);
}

// How close is the plan to perfect? Cut each district down to a few products, few enough to try every set.
const share: number[] = [];
for (const [i, d] of world.districts.entries()) {
  const products = world.products.filter((_, j) => (j * 7 + i) % 20 === 0), P = setUp(world, believe(world, d), { products });
  const live = [...P.q.keys()].filter((k) => (P.usedBy[k].length || P.toolFor[k].some((m) => P.usedBy[m].length)) && P.q[k] < 0.97).slice(0, 14);
  // What is not in play is taken as certain, so the trial covers every choice there is.
  const q = P.q.map((x, k) => (live.includes(k) ? x : 1)), T = setUp(world, q, { products }), L = ladder(T), budget = 0.35 * L.rungs[L.rungs.length - 1].cost;
  let best = 0;
  for (let mask = 0; mask < 1 << live.length; mask++) {
    const set = new Uint8Array(T.n);
    live.forEach((k, b) => (set[k] = (mask >> b) & 1));
    if (cost(T, set) <= budget) best = Math.max(best, value(T, set));
  }
  const base = L.rungs[0].value;
  if (best > base) share.push((plan(T, L, budget).value - base) / (best - base));
}
share.sort((a, b) => a - b);
console.log(`\nSmall versions solved by trying every set: ${share.length} districts. The plan finds the true best in ${share.filter((x) => x > 1 - 1e-6).length}; at worst it gains ${(100 * share[0]).toFixed(0)}% as much, on average ${(100 * share.reduce((a, b) => a + b, 0) / share.length).toFixed(1)}%.`);

const shops = neighbourhood(24, 'howrah');
console.log('\nAn order for 6,000 pieces from 24 small shops. Delivered on time, 500 runs each.');
console.log('Days    one supplier   fixed shares   small lots on demand');
for (const due of [22, 25, 30, 35, 45]) {
  const f = (p: 'single' | 'split' | 'fountain') => `${(100 * odds(shops, { pieces: 6000, lot: 40, due }, p, 500).onTime).toFixed(1)}%`;
  console.log(`${String(due).padEnd(8)}${f('single').padEnd(15)}${f('split').padEnd(15)}${f('fountain')}`);
}
