import assert from 'node:assert/strict';
import test from 'node:test';
import { believe } from '../engine/belief.ts';
import * as L from '../engine/ladder.ts';
import { rng } from '../engine/num.ts';
import { minimise } from '../engine/submodular.ts';
import { close, everySet, smallProblem, world } from './helpers.ts';

const SEEDS = Array.from({ length: 60 }, (_, i) => i);
const subset = (a: Uint8Array, b: Uint8Array) => a.every((v, i) => v <= b[i]);

test('value is supermodular and cost is submodular', () => {
  for (const seed of SEEDS) {
    const P = smallProblem(seed), r = rng(`pairs ${seed}`);
    for (let i = 0; i < 60; i++) {
      const a = Uint8Array.from({ length: P.n }, () => +(r() < 0.5)), b = Uint8Array.from({ length: P.n }, () => +(r() < 0.5));
      const or = a.map((v, k) => v | b[k]), and = a.map((v, k) => v & b[k]);
      assert.ok(L.value(P, or) + L.value(P, and) >= L.value(P, a) + L.value(P, b) - 1e-9);
      assert.ok(L.cost(P, or) + L.cost(P, and) <= L.cost(P, a) + L.cost(P, b) + 1e-9);
    }
  }
});

test('marginals along a chain agree with evaluating each set directly', () => {
  for (const seed of SEEDS) {
    const P = smallProblem(seed), r = rng(`chain ${seed}`), rate = 0.2 + 10 * r();
    const base = Uint8Array.from({ length: P.n }, () => +(r() < 0.3));
    const order = Array.from({ length: P.n }, (_, k) => k).filter((k) => !base[k]).sort(() => r() - 0.5);
    const out = new Float64Array(P.n), f = (s: Uint8Array) => rate * L.cost(P, s) - L.value(P, s);
    let sum = L.objective(P, rate).chain(base, order, out);
    const s = base.slice();
    assert.ok(close(sum, f(s)));
    order.forEach((k, i) => {
      s[k] = 1;
      assert.ok(close((sum += out[i]), f(s)));
    });
  }
});

test('the optimiser matches brute force, and picks the largest set when several tie', () => {
  for (const seed of SEEDS) {
    const P = smallProblem(seed), all = everySet(P), r = rng(`rate ${seed}`);
    for (let i = 0; i < 8; i++) {
      const rate = Math.exp(4 * r() - 1), m = minimise(L.objective(P, rate));
      const least = Math.min(...all.map((s) => rate * s.cost - s.value));
      assert.ok(close(m.value, least), `seed ${seed}: ${m.value} vs ${least}`);
      assert.ok(m.gap <= 1e-5, `certificate gap ${m.gap}`);
      for (const s of all) if (close(rate * s.cost - s.value, least, 1e-12)) assert.ok(subset(s.set, m.set));
    }
  }
});

test('ladder theorem: rungs are nested, and each is the best possible use of its own budget', () => {
  for (const seed of SEEDS) {
    const P = smallProblem(seed), all = everySet(P), lad = L.ladder(P);
    for (let i = 1; i < lad.rungs.length; i++) {
      const a = lad.rungs[i - 1], b = lad.rungs[i];
      assert.ok(subset(a.set, b.set), 'nested');
      assert.ok(b.rate <= a.rate + 1e-6, 'each step pays less than the one before');
      const top = Math.max(...all.filter((s) => s.cost <= b.cost + 1e-9).map((s) => s.value));
      assert.ok(close(b.value, top), `seed ${seed} rung ${i}: ${b.value} vs ${top}`);
    }
  }
});

test('the ceiling holds for every budget, and plans never overspend', () => {
  const loss: number[] = [];
  for (const seed of SEEDS) {
    const P = smallProblem(seed), all = everySet(P), lad = L.ladder(P), max = lad.rungs.at(-1)!.cost;
    for (let i = 0; i <= 12; i++) {
      const budget = (max * i) / 12, plan = L.plan(P, lad, budget);
      const top = Math.max(...all.filter((s) => s.cost <= budget + 1e-9).map((s) => s.value));
      assert.ok(plan.cost <= budget + 1e-6);
      assert.ok(plan.value <= top + 1e-6 && top <= plan.ceiling + 1e-6);
      loss.push(1 - plan.value / top);
    }
  }
  // Between rungs plans are heuristic. They should still be close to the true best.
  const mean = loss.reduce((a, b) => a + b, 0) / loss.length, worst = Math.max(...loss);
  assert.ok(mean < 0.01 && worst < 0.3, `mean loss ${(100 * mean).toFixed(2)}%, worst ${(100 * worst).toFixed(1)}%`);
});

test('rules of thumb never beat the ceiling', () => {
  for (const id of ['howrah', 'bhopal', 'ludhiana']) {
    const P = L.setUp(world, believe(world, world.district(id))), lad = L.ladder(P);
    for (const rule of ['greedy', 'popular', 'cheapest'] as const) {
      const c = L.ruleOfThumb(P, rule);
      c.cost.forEach((x, i) => assert.ok(c.value[i] <= L.ceiling(lad, x) + 1e-4, `${id} ${rule}`));
    }
  }
});

test('finding out is never worth less than nothing', () => {
  for (const seed of SEEDS.slice(0, 20)) {
    const P = smallProblem(seed), all = everySet(P), rate = 3;
    const net = (q: Float64Array) => Math.max(...all.map((s) => L.value({ ...P, q }, s.set) - rate * L.cost({ ...P, q }, s.set)));
    for (const { k, gain } of L.worthChecking(P, rate)) {
      const yes = P.q.slice(), no = P.q.slice();
      (yes[k] = 1), (no[k] = 1e-6);
      const exact = P.q[k] * net(yes) + (1 - P.q[k]) * net(no) - net(P.q);
      assert.ok(gain >= 0 && Math.abs(gain - exact) < 1e-3, `${gain} vs ${exact}`);
    }
  }
});

test('every real district gets a full ladder with a proof', () => {
  for (const d of world.districts.filter((_, i) => i % 6 === 0)) {
    const lad = L.ladder(L.setUp(world, believe(world, d)));
    assert.ok(lad.gap < 1e-2, `${d.id}: gap ${lad.gap}`);
    for (let i = 1; i < lad.rungs.length; i++) assert.ok(subset(lad.rungs[i - 1].set, lad.rungs[i].set));
  }
});

test('a plan never does worse than a rule of thumb, and its totals are right', () => {
  for (const d of world.districts.filter((_, i) => i % 6 === 0)) {
    const P = L.setUp(world, believe(world, d)), ladder = L.ladder(P);
    const rules = (['greedy', 'popular', 'cheapest'] as const).map((r) => L.ruleOfThumb(P, r));
    for (const budget of [3, 30, 250]) {
      const p = L.plan(P, ladder, budget);
      assert.ok(close(p.cost, L.cost(P, p.set)) && close(p.value, L.value(P, p.set)), d.id);
      assert.ok(p.cost <= budget + 1e-6 && p.value <= p.ceiling + 1e-6, d.id);
      for (const c of rules) assert.ok(L.reached(c, budget) <= p.value * (1 + 1e-9), `${d.id} at ${budget}`);
    }
  }
});
