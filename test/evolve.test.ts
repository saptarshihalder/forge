import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { above, average, below, fit, future, kinds, KINDS, lean, middle, range, readHistory, sizes, student, trial, type Rules } from '../engine/evolve.ts';
import { quantile, rng } from '../engine/num.ts';

const file = (f: string) => readFileSync(new URL(`../data/history/${f}`, import.meta.url), 'utf8');
const csv = file('districts.csv'), long = readHistory(csv, 'long'), short = readHistory(csv, 'short'), spare = readHistory(csv, 'spare');
const report = JSON.parse(file('test.json')), site = JSON.parse(file('site.json')), rules = report.shipped.rules as Rules;
const near = (a: number, b: number, by: number, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not within ${by} of ${b}`);

test('the history has the districts and years it says it has', () => {
  assert.deepEqual([long.districts.length, short.districts.length, spare.districts.length], [334, 450, 83]);
  assert.deepEqual([long.years, short.years], [[1990, 1998, 2005, 2013], [1998, 2005, 2013]]);
  const kept = new Set(short.districts.map((d) => d.id));
  assert.ok(spare.districts.every((d) => !kept.has(d.id)), 'the fresh districts must not be in the panel the rules were built on');
  assert.ok([...short.districts, ...spare.districts].every((d) => !d.id.startsWith('07')), 'Delhi is left out');
});

test('Student t matches printed tables', () => {
  for (const [p, v, x] of [[0.9, 5, 1.4759], [0.975, 10, 2.2281], [0.95, 3, 2.3534], [0.1, 4, -1.5332]]) near(student(p, v), x, 2e-4), near(below(x, v), p, 2e-5);
});

test('fitting finds the rules that made the data', () => {
  const r = rng('made up'), n = 4000, from = new Float64Array(n * KINDS), to = new Float64Array(n * KINDS), true_: Rules = { kind: 0.004, size: -0.02, gap: 0, luck: 0.1, tail: 5 };
  for (let k = 0; k < from.length; k++) from[k] = r() < 0.6 ? 60 * r.lognormal(1.2) + 50 : 10 * r();
  const a = sizes(from), k = kinds(from), usual = average(from);
  for (let d = 0; d < n; d++) {
    const end = future(true_, 9, 0.02, `d${d}`, lean(true_, { size: a[d], kinds: k[d] }, usual))[9];
    for (let i = 0; i < KINDS; i++) to[d * KINDS + i] = from[d * KINDS + i] * end;
  }
  const got = fit([{ from, to, years: 9 }], true);
  near(got.kind, 0.004, 0.0015, 'kind'), near(got.size, -0.02, 0.012, 'size'), near(got.luck, 0.1, 0.006, 'luck');
  assert.ok(got.tail >= 4 && got.tail <= 7, `tail ${got.tail}`);
});

test('drawn futures fill the ranges they are drawn beside', () => {
  const ends = Array.from({ length: 6000 }, (_, i) => future(rules, 20, 0.02, `f${i}`)).map((f) => (assert.equal(f.length, 21), assert.equal(f[0], 1), f[20])).sort((a, b) => a - b);
  for (const p of [0.1, 0.25, 0.5, 0.75, 0.9]) near(Math.log(quantile(ends, p)), Math.log(range(rules, 20, 0.02, p)), 0.05, `p ${p}`);
  const line = 1.8;
  near(ends.filter((e) => e > line).length / ends.length, above(rules, 20, 0.02, line), 0.025);
});

test('the number of districts asked for does catch a real gain four times in five', () => {
  const n = trial(rules, 5, 0.1), r = rng('trial'), runs = 1200;
  let found = 0;
  const arm = (gain: number) => { let s = 0; for (let i = 0; i < n; i++) s += Math.log(future(rules, 5, 0, String(r()))[5]) + gain; return s / n; };
  const spread = Math.sqrt((2 * rules.luck ** 2 * 5 * rules.tail) / (rules.tail - 2) / n);
  for (let k = 0; k < runs; k++) if (arm(Math.log(1.1)) - arm(0) > 1.645 * spread) found++;
  near(found / runs, 0.8, 0.05);
});

test('the site draws what the test measured', () => {
  const again = fit([{ from: long.workers[1990], to: long.workers[1998], years: 8 }, { from: short.workers[1998], to: short.workers[2005], years: 7 }, { from: short.workers[2005], to: short.workers[2013], years: 8 }]);
  near(again.luck, site.rules.luck, 1e-4), near(again.gap, site.rules.gap, 1e-5), assert.equal(again.tail, site.rules.tail);
  assert.equal(site.rules.kind, 0), assert.equal(site.rules.size, 0);
  let held = 0, all = 0;
  for (const h of [short, spare]) sizes(h.workers[1998]).forEach((v, d) => { const g = sizes(h.workers[2013])[d] / v; all++; if (g >= range(site.replay, 15, site.nation, 0.1) && g <= range(site.replay, 15, site.nation, 0.9)) held++; });
  assert.deepEqual([held, all], [site.held, site.checked]);
  assert.ok(Object.keys(site.districts).length === 119 && site.districts.howrah.name === 'Haora');
});

test('what was promised about the ranges is what the test found, and the failures are on record', () => {
  for (const k of ['fresh', 'statesHeldOut', 'from1990']) assert.ok(report.shipped[k][80] >= 0.72 && report.shipped[k][80] <= 0.88, k);
  assert.equal(report.passed['states held out: closer than an average'], false);
  assert.equal(JSON.parse(file('first.json')).passed['who grows'], false);
  near(middle(rules, 20, 0.02), 20 * (0.02 + rules.gap), 1e-12);
});
