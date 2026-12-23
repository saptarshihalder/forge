import assert from 'node:assert/strict';
import test from 'node:test';
import { believe } from '../engine/belief.ts';
import { chainOf, ifCertain, journeys, outOf100, stageOf, STAGES, walk } from '../engine/chain.ts';
import { rng } from '../engine/num.ts';
import { close, world } from './helpers.ts';

const all = chainOf(world, world.products);
const sum = (xs: Float64Array) => xs.reduce((a, b) => a + b, 0);

test('every state leads somewhere: the odds out of each step add to one', () => {
  for (const c of [all, ...world.products.map((p) => chainOf(world, [p]))]) {
    assert.ok(close(sum(c.start), 1));
    for (let i = 0; i < c.n; i++) {
      const out = c.end[i] + sum(c.next.slice(i * c.n, (i + 1) * c.n));
      assert.ok(out === 0 || close(out, 1), world.caps[i].id);
    }
  }
});

test('when every step can be done, every part arrives and visits match the routes', () => {
  const w = walk(all, new Float64Array(all.n).fill(1)), count = new Float64Array(all.n);
  assert.ok(close(w.finish, 1));
  for (const p of world.products) for (const j of journeys(p)) for (const s of j)
    for (const id of s.any) count[world.cap(id).index] += 1 / (world.products.length * p.parts.length * s.any.length);
  w.visits.forEach((v, i) => assert.ok(close(v, count[i]), world.caps[i].id));
});

test('parts either arrive or stop somewhere, in every district', () => {
  for (const d of world.districts) {
    const q = believe(world, d), w = walk(all, q);
    assert.ok(close(w.finish + sum(w.stuck), 1), d.id);
    assert.ok(w.finish > 0 && w.finish < 1);
  }
});

test('the solve agrees with sending parts out one at a time', () => {
  const q = believe(world, world.district('howrah')), w = walk(all, q), r = rng('walkers'), N = 60000, stuck = new Float64Array(all.n);
  const draw = (at: (i: number) => number) => {
    let u = r();
    for (let i = 0; i < all.n; i++) if ((u -= at(i)) < 0) return i;
    return -1;
  };
  let done = 0;
  for (let k = 0; k < N; k++) {
    let i = draw((j) => all.start[j]);
    for (;;) {
      if (r() > q[i]) { stuck[i]++; break; }
      const j = draw((m) => all.next[i * all.n + m]);
      if (j < 0) { done++; break; }
      i = j;
    }
  }
  assert.ok(Math.abs(done / N - w.finish) < 0.008, `${done / N} against ${w.finish}`);
  stuck.forEach((s, i) => assert.ok(Math.abs(s / N - w.stuck[i]) < 0.006, world.caps[i].id));
});

test('making a step certain never hurts', () => {
  const q = believe(world, world.district('bhopal')), now = walk(all, q).finish;
  ifCertain(all, q).forEach((f) => assert.ok(f >= now - 1e-12));
});

test('the six stages cover every step, and counts out of 100 add to 100', () => {
  const used = new Set(world.caps.map(stageOf));
  assert.deepEqual([...used].sort(), [...STAGES].sort());
  for (const d of world.districts) {
    const w = walk(all, believe(world, d)), by = STAGES.map((s) => world.caps.reduce((a, c) => a + (stageOf(c) === s ? w.stuck[c.index] : 0), 0));
    const n = outOf100([...by, w.finish]);
    assert.equal(n.reduce((a, b) => a + b, 0), 100);
    n.forEach((x, i) => assert.ok(Math.abs(x - 100 * [...by, w.finish][i]) < 1));
  }
});

test('work runs forward through the stages, bar a few returns', () => {
  const w = walk(all, new Float64Array(all.n).fill(1)), at = world.caps.map((c) => STAGES.indexOf(stageOf(c)));
  let moves = 0, back = 0;
  for (let i = 0; i < all.n; i++) for (let j = 0; j < all.n; j++) {
    const f = w.visits[i] * all.next[i * all.n + j];
    moves += f;
    if (at[j] < at[i]) back += f;
  }
  assert.ok(back / moves < 0.02, `${((100 * back) / moves).toFixed(1)}% of moves go back`);
});
