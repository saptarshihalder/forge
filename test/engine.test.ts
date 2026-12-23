import assert from 'node:assert/strict';
import test from 'node:test';
import { believe, chanceNone } from '../engine/belief.ts';
import { bootstrap } from '../engine/bootstrap.ts';
import { agree, bridge, circles, clear, parseDebts, type Debt } from '../engine/clearing.ts';
import { COUPONS, band, judge, unit, type Reading } from '../engine/coupon.ts';
import { factory, neighbourhood, odds, simulate, type Order } from '../engine/fountain.ts';
import { km, lgamma, normCdf, rng } from '../engine/num.ts';
import { COURIER, NOBODY, freightRate, inline, route } from '../engine/route.ts';
import { close, world } from './helpers.ts';

test('special functions agree with known values', () => {
  assert.ok(close(lgamma(5), Math.log(24), 1e-12));
  assert.ok(close(lgamma(0.5), Math.log(Math.sqrt(Math.PI)), 1e-12));
  assert.ok(Math.abs(normCdf(1.96) - 0.9750021) < 1e-6);
});

test('the belief formula matches simulation', () => {
  const r = rng('beta');
  // Beta(1, 2) is 1 - sqrt(1 - u); average (1-r)^n over draws.
  for (const n of [1, 5, 40]) {
    let s = 0;
    for (let i = 0; i < 200000; i++) s += Math.pow(Math.sqrt(1 - r()), n);
    assert.ok(Math.abs(s / 200000 - chanceNone(1, 2, n)) < 0.004, `n=${n}`);
  }
});

test('more workshops raise the odds, an empty survey lowers them, a find settles it', () => {
  const d = world.district('howrah'), k = world.cap('cast.inv').index, q0 = believe(world, d)[k];
  const bigger = believe(world, { ...d, shops: d.shops.map((s) => ({ ...s, n: s.n * 3 })) })[k];
  const empty = believe(world, d, [{ type: 'fab', visited: 60, found: {} }, { type: 'foundry', visited: 40, found: {} }])[k];
  const found = believe(world, d, [{ type: 'foundry', visited: 3, found: { 'cast.inv': 1 } }])[k];
  assert.ok(bigger >= q0 && empty < q0 && found === 1, `${bigger} ${q0} ${empty} ${found}`);
});

test('build recipes never loop, and every seed tool earns its place', () => {
  const b = bootstrap(world);
  assert.equal(b.builds.length, 32);
  assert.ok(b.buildCost < b.buyCost / 2);
  const done = new Set(b.seeds);
  for (const x of b.builds) {
    for (const j of x.from) assert.ok(done.has(j), `${world.caps[x.cap].id} needs ${world.caps[j].id} first`);
    done.add(x.cap);
  }
  for (const s of b.seeds) assert.ok(b.builds.some((x) => x.from.includes(s)), world.caps[s].id);
});

const beliefs = world.districts.map((d) => believe(world, d));

test('the linker relies only on places it trusts, and never pays to do what home can do', () => {
  const home = world.district('howrah').index;
  for (const p of world.products) {
    const r = route(world, p, home, beliefs);
    assert.equal(r.parts.length, p.parts.length + 1);
    for (const part of r.parts) for (const s of part.stops) {
      if (s.at === COURIER) assert.ok(world.caps[s.cap].borrow !== undefined);
      else if (s.at === NOBODY) assert.ok(r.missing.includes(s.cap));
      else assert.ok((s.at === home || r.partners.includes(s.at)) && s.chance >= 0.6, `${p.id}: ${world.caps[s.cap].id}`);
    }
  }
  const all = route(world, world.product('pump-mono'), home, beliefs, { secured: new Uint8Array(64).fill(1) });
  assert.deepEqual([all.partners.length, all.freight, all.chance], [0, 0, 1]);
});

test('part routes are shortest paths: brute force over one part agrees', () => {
  // Three places, one part, four operations. Try every assignment.
  const r = rng('paths'), [a, b, c] = ['howrah', 'kolkata', 'pune'].map((id) => world.district(id).index);
  const base = world.product('jack'), ops = ['turn', 'hone', 'forge', 'slot'];
  for (let trial = 0; trial < 20; trial++) {
    const q = world.districts.map(() => new Float64Array(64).fill(0.01));
    for (const p of [a, b, c]) for (const o of ops) q[p][world.cap(o).index] = r() < 0.6 ? 0.65 + 0.35 * r() : 0.01;
    for (const o of ops) q[c][world.cap(o).index] = 0.9;
    const product = { ...base, tests: [], ship: [], parts: [{ ...base.parts[0], route: ops.map((o) => ({ any: [o], line: 1, col: 1, len: 1 })) }] };
    const plan = route(world, product, a, q), kg = product.parts[0].mass * plan.lot;
    const dist = (i: number, j: number) => (i === j ? 0 : freightRate(kmBetween(i, j)) * kg);
    let least = Infinity;
    for (let m = 0; m < 81; m++) {
      const at = ops.map((_, i) => [a, b, c][Math.floor(m / 3 ** i) % 3]);
      if (at.some((p, i) => q[p][world.cap(ops[i]).index] < 0.6)) continue;
      const stops = [a, ...at, a], move = stops.slice(1).reduce((s, p, i) => s + dist(stops[i], p), 0);
      const doubt = at.reduce((s, p, i) => s - 20000 * Math.log(q[p][world.cap(ops[i]).index]), 0);
      least = Math.min(least, move + doubt + 3000 * new Set(at.filter((p) => p !== a)).size);
    }
    const got = plan.freight * plan.lot + plan.overhead * plan.lot + plan.parts[0].stops.reduce((s, x) => s - 20000 * Math.log(x.chance), 0);
    assert.ok(close(got, least, 1e-9), `trial ${trial}: ${got} vs ${least}`);
  }
});

test('bringing a step home is suggested only when it saves money', () => {
  const home = world.district('howrah').index, p = world.product('pump-mono'), plan = route(world, p, home, beliefs);
  const ideas = inline(world, p, home, beliefs, plan);
  assert.ok(ideas.length > 0);
  for (const i of ideas) assert.ok(i.saves > 0 && i.setUp > 0 && i.days > 0);
});

test('ISO tolerance bands match the published table', () => {
  assert.ok(Math.abs(unit(25) - 1.341) < 0.01);
  assert.ok(Math.abs(band(24.5, 7) - 21) < 1.5); // 18 to 30 mm, IT7 = 21 um
  assert.ok(Math.abs(band(24.5, 9) - 52) < 2.5); // IT9 = 52 um
});

const kmBetween = (i: number, j: number) => km(world.districts[i], world.districts[j]);

const readings = (sigma: number, gauge: Reading['gauge'], pieces: number, seed: string, bias = 0): Reading[] => {
  const r = rng(seed);
  return Array.from({ length: pieces }, () => COUPONS.T1.features.map((f) => {
    const err = (bias + sigma * r.normal()) * unit(f.size) + 0.5 * r.normal();
    return { size: f.size, got: f.size + err / 1000, gauge };
  })).flat();
};

test('test pieces sort a careful lathe from a careless one', () => {
  const good = judge(readings(3, 'micrometer', 3, 'good')), poor = judge(readings(25, 'micrometer', 3, 'poor'));
  assert.ok(good.holds !== null && good.holds <= 9, `good lathe holds IT${good.holds}`);
  assert.ok(poor.holds === null || poor.holds >= 11, `poor lathe holds IT${poor.holds}`);
  assert.ok(Math.abs(good.spread - 3) < 2.5 && Math.abs(poor.spread - 25) < 12);
});

test('a caliper cannot certify a bearing fit, and three readings certify nothing', () => {
  const v = judge(readings(1, 'caliper', 5, 'caliper'));
  assert.ok(v.gaugeLimit! >= 10 && (v.holds === null || v.holds >= v.gaugeLimit!));
  assert.equal(judge(readings(1, 'micrometer', 1, 'few').slice(0, 3)).holds, null);
});

const order: Order = { pieces: 5000, lot: 40, due: 30 };

test('orders fill up, and the pull system is steadier than one supplier or a fixed split', () => {
  const shops = neighbourhood(24, 'test');
  assert.ok(close(factory(shops).rate, shops.reduce((a, s) => a + s.rate, 0)));
  for (let i = 0; i < 20; i++) {
    const r = simulate(shops, order, 'fountain', i);
    const good = r.deliveries.filter((d) => d.end <= r.days).reduce((a, d) => a + d.good, 0);
    assert.ok(good >= order.pieces && r.extra < 24 * order.lot);
  }
  const f = odds(shops, order, 'fountain', 200), s = odds(shops, order, 'split', 200), one = odds(shops, order, 'single', 200);
  assert.ok(f.onTime > s.onTime && f.onTime > one.onTime, `${f.onTime} ${s.onTime} ${one.onTime}`);
  assert.ok(f.p90 < s.p90 && f.p90 < one.p90);
});

test('losing a quarter of the workshops slows an order but does not sink it', () => {
  const shops = neighbourhood(24, 'test'), killed = shops.map((_, i) => (i < 6 ? 2 : 1e9));
  const r = simulate(shops, order, 'fountain', 1, killed);
  assert.ok(r.days < 60, `${r.days}`);
});

const total = (ds: { amount: number }[]) => ds.reduce((a, d) => a + d.amount, 0);

test('a circle of debt disappears', () => {
  const c = clear([{ from: 'A', to: 'B', amount: 100 }, { from: 'B', to: 'C', amount: 80 }, { from: 'C', to: 'A', amount: 120 }]);
  assert.equal(c.before, 300);
  assert.equal(c.after, 60);
  assert.deepEqual(c.debts.map((d) => d.cleared), [80, 80, 80]);
});

function randomDebts(seed: number, firms = 40, bills = 160): Debt[] {
  const r = rng(`debts ${seed}`), out: Debt[] = [];
  while (out.length < bills) {
    const a = r.int(firms), b = r.int(firms);
    if (a !== b) out.push({ from: `F${a}`, to: `F${b}`, amount: Math.round(5000 * r.lognormal(1)) });
  }
  return out;
}

test('clearing changes nobody\'s net position and leaves no circle behind', () => {
  for (let seed = 0; seed < 25; seed++) {
    const ds = randomDebts(seed), c = clear(ds);
    const net = (f: (d: (typeof c.debts)[number]) => number) => {
      const m = new Map<string, number>();
      for (const d of c.debts) m.set(d.from, (m.get(d.from) ?? 0) + f(d)), m.set(d.to, (m.get(d.to) ?? 0) - f(d));
      return m;
    };
    const before = net((d) => d.amount), after = net((d) => d.left);
    for (const [k, v] of before) assert.ok(Math.abs(v - after.get(k)!) < 0.01, k);
    for (const d of c.debts) assert.ok(d.left >= 0 && d.left <= d.amount);
    // What is left must be free of circles: peel off firms nobody owes until none remain.
    let rest = c.debts.filter((d) => d.left > 0.004);
    for (;;) {
      const owed = new Set(rest.map((d) => d.to)), next = rest.filter((d) => owed.has(d.from));
      if (next.length === rest.length) break;
      rest = next;
    }
    assert.equal(rest.length, 0);
  }
});

test('a small loan at the head of a chain settles several debts', () => {
  const c = clear([{ from: 'A', to: 'B', amount: 100 }, { from: 'B', to: 'C', amount: 100 }, { from: 'C', to: 'D', amount: 100 }]);
  assert.equal(c.after, 300);
  const b = bridge(c, 50);
  assert.deepEqual([b.settled, b.used, b.loans], [150, 50, [{ firm: 'A', amount: 50 }]]);
  const big = clear(randomDebts(3)), whole = bridge(big, 1e9);
  assert.ok(Math.abs(whole.settled - big.after) < 0.01 && whole.used <= big.after);
});

test('debt files are read forgivingly', () => {
  const { debts, errors } = parseDebts('debtor,creditor,amount,bill\nSen Foundry,"Das, Works","Rs 1,20,000",B-7\nX,X,5\nbad line\nP,Q,₹50');
  assert.deepEqual(debts, [{ from: 'Sen Foundry', to: 'Das, Works', amount: 120000, ref: 'B-7' }, { from: 'P', to: 'Q', amount: 50, ref: undefined }]);
  assert.equal(errors.length, 2);
  assert.equal(total(debts), 120050);
});

test('a bill both sides report is counted once, at the smaller figure', () => {
  const bills = agree([
    { from: 'Das Pumps', to: 'Roy  Foundry', amount: 90000, by: 'debtor' }, { from: 'das pumps ', to: 'Roy Foundry', amount: 100000, by: 'creditor' },
    { from: 'Roy Foundry', to: 'Das Pumps', amount: 50000, by: 'debtor' }, { from: 'Roy Foundry', to: 'roy foundry', amount: 5, by: 'debtor' },
  ]);
  assert.deepEqual(bills.map((b) => [b.from, b.to, b.amount, b.said]), [['Das Pumps', 'Roy  Foundry', 90000, 'differ'], ['Roy  Foundry', 'Das Pumps', 50000, 'debtor']]);
});

test('every firm in a circle gives up exactly as much as it is let off', () => {
  const c = clear([
    { from: 'a', to: 'b', amount: 90 }, { from: 'b', to: 'c', amount: 120 }, { from: 'c', to: 'a', amount: 70 }, { from: 'c', to: 'd', amount: 10 },
    { from: 'x', to: 'y', amount: 30 }, { from: 'y', to: 'x', amount: 20 },
  ]), groups = circles(c);
  assert.deepEqual(groups.map((g) => g.toSorted().join('')).toSorted(), ['abc', 'xy']);
  for (const f of groups.flat()) {
    const off = c.debts.filter((d) => d.from === f).reduce((a, d) => a + d.cleared, 0), up = c.debts.filter((d) => d.to === f).reduce((a, d) => a + d.cleared, 0);
    assert.ok(off > 0 && Math.abs(off - up) < 0.005, f);
  }
});
