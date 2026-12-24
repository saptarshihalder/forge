// Runs the second simulator against districts and years it has not seen. docs/HISTORY.md has the rules.
// usage: node research/backtest.ts [--write]

import { readFileSync, writeFileSync } from 'node:fs';
import { average, fit, kinds, lean, mean, middle, range, readHistory, sizes, type History, type Rules } from '../engine/evolve.ts';
import { quantile, rng } from '../engine/num.ts';

const read = (f: string) => readFileSync(new URL(`../data/history/${f}`, import.meta.url), 'utf8');
const csv = read('districts.csv'), long = readHistory(csv, 'long'), short = readHistory(csv, 'short'), spare = readHistory(csv, 'spare');
const round = (x: number, n = 3) => +x.toFixed(n), sum = (x: number[]) => x.reduce((a, b) => a + b, 0), rms = (x: number[]) => Math.sqrt(mean(x.map((v) => v * v)));

/** Interval from drawing whole states with replacement. */
function interval(states: string[], measure: (rows: number[]) => number): [number, number] {
  const by = new Map<string, number[]>();
  states.forEach((s, i) => by.set(s, [...(by.get(s) ?? []), i]));
  const groups = [...by.values()], r = rng('states'), seen: number[] = [];
  for (let k = 0; k < 4000; k++) seen.push(measure(groups.flatMap(() => r.pick(groups))));
  seen.sort((x, y) => x - y);
  return [round(quantile(seen, 0.05)), round(quantile(seen, 0.95))];
}
/** First coefficient of least squares, with a constant. */
function pull(y: number[], x: number[][], rows: number[]): number {
  const cols = [...x, x[0].map(() => 1)], m = cols.length, a = cols.map((p) => [...cols.map((q) => rows.reduce((s, i) => s + p[i] * q[i], 0)), rows.reduce((s, i) => s + p[i] * y[i], 0)]);
  for (let i = 0; i < m; i++) for (let r = 0; r < m; r++) if (r !== i) { const f = a[r][i] / a[i][i]; for (let j = i; j <= m; j++) a[r][j] -= f * a[i][j]; }
  return a[0][m] / a[0][0];
}

/** `rules(d)` gives the rules to use for one district, so that a district is never judged by its own past. */
function judge(h: History, from: number, to: number, rules: (d: number) => Rules) {
  const x = h.workers[from], a = sizes(x), b = sizes(h.workers[to]), k = kinds(x), usual = average(x), years = to - from, states = h.districts.map((d) => d.state), all = a.map((_, d) => d);
  const told = (guess: number[]) => { const s = Math.log(sum(b) / sum(a.map((v, d) => v * Math.exp(guess[d])))); return guess.map((v) => v + s); };
  const truth = a.map((v, d) => Math.log(b[d] / v)), extra = all.map((d) => lean(rules(d), { size: a[d], kinds: k[d] }, usual)), plain = all.map((d) => middle(rules(d), years, 0, extra[d])), guess = told(plain), same = told(a.map(() => 0));
  const miss = guess.map((v, d) => v - truth[d]), flat = same.map((v, d) => v - truth[d]);
  const inside = (p: number) => all.map((d) => { const shift = guess[d] - plain[d], g = (q: number) => Math.log(range(rules(d), years, 0, q, extra[d])) + shift; return truth[d] >= g(p) && truth[d] <= g(1 - p); });
  const held = (p: number, rows = all) => { const i = inside(p); return round(rows.filter((d) => i[d]).length / rows.length); }, order = [...all].sort((p, q) => a[p] - a[q]), t = Math.ceil(a.length / 3);
  return {
    from, to, districts: a.length,
    error: { simulator: round(rms(miss)), same: round(rms(flat)) },
    typicalMiss: { simulator: round(Math.exp(quantile(miss.map(Math.abs).sort((p, q) => p - q), 0.5)) - 1), same: round(Math.exp(quantile(flat.map(Math.abs).sort((p, q) => p - q), 0.5)) - 1) },
    better: interval(states, (rows) => rms(rows.map((d) => flat[d])) - rms(rows.map((d) => miss[d]))),
    ranges: { 50: held(0.25), 80: held(0.1), 90: held(0.05) },
    rangesBySize: [0, 1, 2].map((i) => held(0.1, order.slice(i * t, (i + 1) * t))),
  };
}

const early = fit([{ from: long.workers[1990], to: long.workers[1998], years: 8 }], true);

// States held out: each tenth of the states is judged by rules fitted to the rest.
const names = [...new Set(short.districts.map((d) => d.state))].sort(), deal = rng('deal'), shuffled = names.map((n) => [deal(), n] as const).sort((p, q) => p[0] - q[0]).map(([, n]) => n), group = new Map(shuffled.map((n, i) => [n, i % 10]));
const without = (h: History, g: number, from: number, to: number) => { const keep = (_: number, i: number) => group.get(h.districts[(i / (h.workers[from].length / h.districts.length)) | 0].state) !== g; return { from: h.workers[from].filter(keep), to: h.workers[to].filter(keep), years: to - from }; };
const others = Array.from({ length: 10 }, (_, g) => fit([without(short, g, 1998, 2013)], true));
const plainOthers = Array.from({ length: 10 }, (_, g) => fit([without(short, g, 1998, 2013)])), plainEarly = fit([{ from: long.workers[1990], to: long.workers[1998], years: 8 }]);

// Night light since 2013.
const [head, ...lines] = read('lights.csv').trim().split(/\r?\n/).map((l) => l.split(',')), col = (n: string) => head.indexOf(n), glow = new Map(lines.map((l) => [`${l[0]}-${l[1]}`, l]));
const x13 = short.workers[2013], lit = short.districts.map((d, i) => ({ d, i, l: glow.get(d.id) })).filter(({ l }) => l && +l[col('y2013')] > 0 && +l[col('y2023')] > 0);
const s13 = sizes(x13), k13 = kinds(x13), light = lit.map(({ l }) => Math.log(+l![col('y2023')] / +l![col('y2013')]));
const against = [lit.map(({ i }) => k13[i]), lit.map(({ i }) => Math.log(s13[i])), lit.map(({ l }) => Math.log(+l![col('y2013')])), lit.map(({ l }) => Math.log(+l![col('people')]))];

// What the site uses: the same middle for every district.
const final = fit([{ from: long.workers[1990], to: long.workers[1998], years: 8 }, { from: short.workers[1998], to: short.workers[2005], years: 7 }, { from: short.workers[2005], to: short.workers[2013], years: 8 }]);
const tidy = (r: Rules) => ({ kind: round(r.kind, 5), size: round(r.size, 5), gap: round(r.gap, 5), luck: round(r.luck, 4), tail: r.tail });
const report = {
  early: tidy(early),
  fresh: judge(spare, 1998, 2013, () => early),
  lights: { districts: lit.length, perKind: round(pull(light, against, light.map((_, i) => i)), 4), interval: interval(lit.map(({ d }) => d.state), (rows) => pull(light, against, rows)) },
  statesHeldOut: judge(short, 1998, 2013, (d) => others[group.get(short.districts[d].state)!]),
  again: [judge(short, 1998, 2013, () => early), judge(short, 1998, 2005, () => early), judge(long, 1990, 2013, () => early)],
  shipped: {
    rules: tidy(final), nation: round(Math.log(sum(sizes(short.workers[2013])) / sum(sizes(short.workers[1998]))) / 15, 5),
    fresh: judge(spare, 1998, 2013, () => plainEarly).ranges,
    statesHeldOut: judge(short, 1998, 2013, (d) => plainOthers[group.get(short.districts[d].state)!]).ranges,
    from1990: judge(long, 1990, 2013, () => plainEarly).ranges,
  },
  passed: {} as Record<string, boolean>,
};
const ok = (v: number) => v >= 0.72 && v <= 0.88;
report.passed = {
  'fresh districts: closer than an average': report.fresh.error.simulator < report.fresh.error.same,
  'fresh districts: honest ranges': ok(report.fresh.ranges[80]),
  'night light since 2013': report.lights.interval[0] > 0,
  'states held out: closer than an average': report.statesHeldOut.better[0] > 0,
  'states held out: honest ranges': ok(report.statesHeldOut.ranges[80]),
};
// What the site draws: each of Forge's districts under its 2011 name, with the workers counted.
const match = read('match.tsv').trim().split(/\r?\n/).slice(1).map((l) => l.split('\t'));
// The replay uses only what 1998 knew, except the country's own growth. `held` counts every district the way the page draws it.
const replay = tidy(plainEarly), both = [short, spare].flatMap((h) => { const a = sizes(h.workers[1998]), b = sizes(h.workers[2013]); return a.map((v, d) => b[d] / v); });
const site = {
  rules: report.shipped.rules, replay, nation: report.shipped.nation, checked: both.length,
  held: both.filter((g) => g >= range(replay, 15, report.shipped.nation, 0.1) && g <= range(replay, 15, report.shipped.nation, 0.9)).length,
  districts: Object.fromEntries(match.map(([id, code, name]) => {
    const h = [short, spare].find((p) => p.districts.some((d) => d.id === code)), i = h?.districts.findIndex((d) => d.id === code) ?? -1;
    if (!h) throw new Error(`no history for ${id}`);
    return [id, { name, jobs: [1998, 2005, 2013].map((y) => sizes(h.workers[y])[i]) }];
  })),
};

console.log(JSON.stringify(report, null, 1));
if (process.argv.includes('--write')) writeFileSync(new URL('../data/history/test.json', import.meta.url), JSON.stringify(report, null, 1) + '\n');
if (process.argv.includes('--write')) writeFileSync(new URL('../data/history/site.json', import.meta.url), JSON.stringify(site) + '\n');
