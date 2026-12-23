// Runs the simulator against the censuses it has not seen. docs/HISTORY.md has the rules.
// usage: node research/backtest.ts [--write]

import { readFileSync, writeFileSync } from 'node:fs';
import { calibrate, evolve, fit, growth, KINDS, readHistory, setting, sizes, steady } from '../engine/evolve.ts';
import { quantile, rng } from '../engine/num.ts';

const DRAWS = 400, TIMES = 4000;
const csv = readFileSync(new URL('../data/history/districts.csv', import.meta.url), 'utf8');
const long = readHistory(csv, 'long'), short = readHistory(csv, 'short');
const sum = (x: ArrayLike<number>) => Array.from(x).reduce((a, b) => a + b, 0), mean = (x: ArrayLike<number>) => sum(x) / x.length;
const round = (x: number, n = 3) => +x.toFixed(n);

const a90 = long.workers[1990], a98 = long.workers[1998];
const raw = fit([{ from: a90, to: a98, years: 8 }]), rules = calibrate(raw, a90, a98);

/** Interval from drawing whole states with replacement. */
function interval(states: string[], measure: (rows: number[]) => number): [number, number] {
  const by = new Map<string, number[]>();
  states.forEach((s, i) => by.set(s, [...(by.get(s) ?? []), i]));
  const groups = [...by.values()], r = rng('states'), seen: number[] = [];
  for (let k = 0; k < TIMES; k++) seen.push(measure(groups.flatMap(() => r.pick(groups))));
  seen.sort((x, y) => x - y);
  return [round(quantile(seen, 0.05)), round(quantile(seen, 0.95))];
}
function line(x: number[], y: number[], rows: number[]) {
  const mx = mean(rows.map((i) => x[i])), my = mean(rows.map((i) => y[i]));
  let xy = 0, xx = 0;
  for (const i of rows) (xy += (x[i] - mx) * (y[i] - my)), (xx += (x[i] - mx) ** 2);
  return xy / xx;
}
function ranks(x: number[]) {
  const o = x.map((_, i) => i).sort((p, q) => x[p] - x[q]), r = new Array<number>(x.length);
  for (let i = 0; i < o.length; ) {
    let j = i;
    while (j + 1 < o.length && x[o[j + 1]] === x[o[i]]) j++;
    for (let k = i; k <= j; k++) r[o[k]] = (i + j) / 2;
    i = j + 1;
  }
  return r;
}
const rank = (x: number[], y: number[]) => { const p = ranks(x), q = ranks(y); return line(p, q, p.map((_, i) => i)) * Math.sqrt(vary(p) / vary(q)); };
const vary = (x: number[]) => { const m = mean(x); return mean(x.map((v) => (v - m) ** 2)); };

function span(h: typeof long, from: number, to: number, last?: number[]) {
  const x = h.workers[from], y = h.workers[to], a = sizes(x), b = sizes(y), years = to - from, N = sum(b), all = [...a.keys()], states = h.districts.map((d) => d.state);
  const run = evolve(x, rules, steady(sum(a), N, years), [years], DRAWS, `${from}-${to}`), g = growth(run, a, 0, [0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95]), truth = all.map((d) => b[d] / a[d]);
  // Every guess is scaled to the true national total, so none is marked on that.
  const told = (guess: number[]) => { const s = N / sum(all.map((d) => a[d] * Math.exp(guess[d]))); return guess.map((v) => v + Math.log(s)); };
  const A = sizes(a90), B = sizes(a98), seen = [...A.keys()], slope = line(seen.map((d) => Math.log(A[d])), seen.map((d) => Math.log(B[d] / A[d])), seen);
  const national = Array.from({ length: KINDS }, (_, i) => Math.log(sum(a98.filter((_, k) => k % KINDS === i)) / sum(a90.filter((_, k) => k % KINDS === i))) / 8);
  const guesses: Record<string, number[]> = {
    simulator: told(g.map((q) => Math.log(q[3]))),
    same: told(all.map(() => 0)),
    size: told(all.map((d) => ((1 + slope) ** (years / 8) - 1) * Math.log(a[d]))),
    mix: told(all.map((d) => Math.log(Array.from({ length: KINDS }, (_, i) => (x[d * KINDS + i] / a[d]) * Math.exp(national[i] * years)).reduce((p, q) => p + q, 0)))),
  };
  if (last) guesses.trend = told(last.map((v) => (v * years) / 8));
  const miss = Object.fromEntries(Object.entries(guesses).map(([k, v]) => [k, v.map((p, d) => p - Math.log(truth[d]))])), rms = (e: number[], rows: number[]) => Math.sqrt(mean(rows.map((d) => e[d] ** 2)));
  const held = (lo: number, hi: number, rows = all) => round(rows.filter((d) => truth[d] >= g[d][lo] && truth[d] <= g[d][hi]).length / rows.length);
  const order = [...all].sort((p, q) => a[p] - a[q]), third = Math.ceil(all.length / 3);
  return {
    out: {
      from, to, districts: a.length, workers: [Math.round(sum(a)), Math.round(N)],
      error: Object.fromEntries(Object.entries(miss).map(([k, e]) => [k, round(rms(e, all))])),
      typicalMiss: Object.fromEntries(Object.entries(miss).map(([k, e]) => [k, round(Math.exp(quantile(e.map(Math.abs).sort((p, q) => p - q), 0.5)) - 1)])),
      rank: Object.fromEntries(Object.entries(guesses).filter(([k]) => k !== 'same').map(([k, v]) => [k, round(rank(v, truth))])),
      better: Object.fromEntries(Object.keys(miss).filter((k) => k !== 'simulator').map((k) => [k, interval(states, (rows) => rms(miss[k], rows) - rms(miss.simulator, rows))])),
      ranges: { 50: held(2, 4), 80: held(1, 5), 90: held(0, 6) },
      rangesBySize: [0, 1, 2].map((t) => held(1, 5, order.slice(t * third, (t + 1) * third))),
      width: round(quantile(g.map((q) => q[5] / q[1]).sort((p, q) => p - q), 0.5), 2),
    },
    run, a, b, x, y, states, all, truth,
  };
}

const main = span(short, 1998, 2013), gains = [...sizes(a90)].map((v, d) => Math.log(sizes(a98)[d] / v));

// 3. New industries.
const { x, y, run, states, all } = main, cells: number[] = [];
for (let k = 0; k < x.length; k++) if (x[k] < 20) cells.push(k);
const chance = cells.map((k) => run.end.filter((e) => e[k] >= 100).length / run.end.length), alone = cells.map((k) => setting98().expected[k]), came = cells.map((k) => y[k] >= 100);
function setting98() { return (setting98 as { it?: ReturnType<typeof setting> }).it ??= setting(x); }
const auc = (score: number[], rows: number[]) => {
  const r = ranks(rows.map((i) => score[i])), yes = rows.map((i) => came[i]), n = yes.filter(Boolean).length;
  return (sum(r.filter((_, i) => yes[i])) + n - (n * (n + 1)) / 2) / (n * (rows.length - n));
};
const every = cells.map((_, i) => i), cellState = cells.map((k) => states[(k / KINDS) | 0]);

// 4. Lasting gains: how much of the 1990-98 change, set against the average, is still there.
const left = (s: ArrayLike<number>[]) => line(Array.from(s[0], (v, d) => Math.log(s[1][d] / v)), Array.from(s[0], (v, d) => Math.log(s[2][d] / v)), Array.from(s[0], (_, d) => d));
const S = [1990, 1998, 2005, 2013].map((t) => sizes(long.workers[t])), T = S.map(sum);
const path = [...steady(T[0], T[1], 8), ...steady(T[1], T[2], 7).slice(1), ...steady(T[2], T[3], 8).slice(1)];
const past = evolve(a90, rules, path, [0, 8, 15, 23], DRAWS, 'lasting');
const simulated = (i: number) => past.size.map((w) => left([w[0], w[1], w[i]])).sort((p, q) => p - q), lasting = (i: number) => ({ real: round(left([S[0], S[1], S[i]])), range: [0.1, 0.5, 0.9].map((p) => round(quantile(simulated(i), p))) });

// 5. Variety, at a given size.
const size = all.map((d) => Math.log(main.a[d])), kinds = [...setting98().variety], grew = main.truth.map(Math.log);
const partial = (rows: number[]) => {
  const s = line(size, kinds, rows), rest = kinds.map((v, d) => v - s * size[d]);
  return line(rest, grew, rows);
};

const report = {
  rules: { ...rules, level: rules.level.map((v) => round(v)), own: round(rules.own), expected: round(rules.expected), related: round(rules.related), variety: round(rules.variety), luck: rules.luck.map((v) => round(v)), shared: round(rules.shared) },
  spans: [main.out, span(short, 1998, 2005).out, span(long, 1998, 2013, gains).out, span(long, 1990, 2013).out],
  newIndustries: { cells: cells.length, came: came.filter(Boolean).length, simulator: round(auc(chance, every)), size: round(auc(alone, every)), better: interval(cellState, (rows) => auc(chance, rows) - auc(alone, rows)) },
  lasting: { 2005: lasting(2), 2013: lasting(3) },
  variety: { effect: round(partial(all)), interval: interval(states, partial) },
  passed: {} as Record<string, boolean>,
};
const m = report.spans[0], l = report.lasting[2013];
report.passed = {
  'who grows': ['same', 'size', 'mix'].every((k) => m.better[k][0] > 0),
  'honest ranges': m.ranges[80] >= 0.72 && m.ranges[80] <= 0.88,
  'new industries': report.newIndustries.better[0] > 0,
  'lasting gains': l.real >= l.range[0] && l.real <= l.range[2],
  variety: report.variety.interval[0] > 0,
};
console.log(JSON.stringify(report, null, 1));
if (process.argv.includes('--write')) writeFileSync(new URL('../data/history/test.json', import.meta.url), JSON.stringify(report, null, 1) + '\n');
