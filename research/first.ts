// The first simulator, kept because it failed. engine/evolve.ts replaced it.
// How district industry changes over decades.
//
// Every district is a row of 29 industries, each with a number of workers. Once a year each
// industry drifts towards the size its district can support, and is then knocked about by luck,
// some of it shared by the whole district. Three things decide the size it drifts to: how big the
// district and the industry are, how many related industries are already there, and how many kinds
// of industry the district has. The strength of each pull is fitted to the Economic Censuses.
// docs/HISTORY.md has the test against years the model had not seen.

import { quantile, rng } from '../engine/num.ts';

/** SHRUG industry codes counted as manufacturing. 72 is their catch-all for machinery and equipment. */
export const CODES = [...Array.from({ length: 28 }, (_, i) => i + 5), 72];
export const KINDS = CODES.length;
/** Added before taking logs, so an industry can appear from nothing. */
const FLOOR = 10;
/** An industry is "there" once it has this many workers. */
const THERE = 50;
/** Luck is measured separately for industries up to each of these sizes. */
const SIZES = [50, 200, 1000, 5000, Infinity];

export interface History {
  years: number[];
  districts: { id: string; state: string; name: string }[];
  /** workers by year, district by district, industry by industry */
  workers: Record<number, Float64Array>;
}

export function readHistory(csv: string, panel: 'long' | 'short'): History {
  const [head, ...rows] = csv.trim().split(/\r?\n/).map((l) => l.split(','));
  const at = (name: string) => {
    const i = head.indexOf(name);
    if (i < 0) throw new Error(`history: no column ${name}`);
    return i;
  };
  const [p, s, d, state, name, year] = ['panel', 'pc11_state_id', 'pc11_district_id', 'state', 'district', 'year'].map(at), first = at('i5');
  const mine = rows.filter((r) => r[p] === panel), years = [...new Set(mine.map((r) => +r[year]))].sort();
  const index = new Map<string, number>(), districts: History['districts'] = [];
  for (const r of mine) {
    const id = `${r[s]}-${r[d]}`;
    if (!index.has(id)) index.set(id, districts.push({ id, state: r[state], name: r[name] }) - 1);
  }
  const workers = Object.fromEntries(years.map((y) => [y, new Float64Array(districts.length * KINDS).fill(NaN)]));
  for (const r of mine) {
    const o = index.get(`${r[s]}-${r[d]}`)! * KINDS;
    for (let i = 0; i < KINDS; i++) workers[+r[year]][o + i] = +r[first + i];
  }
  for (const y of years) if (workers[y].some(Number.isNaN)) throw new Error(`history: gaps in ${y}`);
  return { years, districts, workers };
}

export const sizes = (x: Float64Array): Float64Array => {
  const out = new Float64Array(x.length / KINDS);
  for (let k = 0; k < x.length; k++) out[(k / KINDS) | 0] += x[k];
  return out;
};
const sum = (x: Float64Array) => x.reduce((a, b) => a + b, 0);

export interface Setting {
  /** log of the workers this industry would have here if every district had the national mix */
  expected: Float64Array;
  /** how much related industry is already here, in standard deviations */
  related: Float64Array;
  /** how many kinds of industry are here, in standard deviations */
  variety: Float64Array;
}

/** Two industries are related if districts that have one tend to have the other. */
export function related(x: Float64Array): Float64Array {
  const n = x.length / KINDS, size = sizes(x), all = sum(size), industry = new Float64Array(KINDS), strong = new Uint8Array(x.length), many = new Float64Array(KINDS);
  for (let k = 0; k < x.length; k++) industry[k % KINDS] += x[k];
  for (let k = 0; k < x.length; k++) if (x[k] * all > size[(k / KINDS) | 0] * industry[k % KINDS]) (strong[k] = 1), many[k % KINDS]++;
  const both = new Float64Array(KINDS * KINDS);
  for (let d = 0; d < n; d++)
    for (let i = 0; i < KINDS; i++) if (strong[d * KINDS + i]) for (let j = 0; j < KINDS; j++) both[i * KINDS + j] += strong[d * KINDS + j];
  const link = new Float64Array(KINDS * KINDS), total = new Float64Array(KINDS);
  for (let i = 0; i < KINDS; i++) for (let j = 0; j < KINDS; j++) if (i !== j) total[j] += link[i * KINDS + j] = both[i * KINDS + j] / Math.max(many[i], many[j], 1);
  const out = new Float64Array(x.length);
  for (let d = 0; d < n; d++)
    for (let i = 0; i < KINDS; i++) if (strong[d * KINDS + i]) for (let j = 0; j < KINDS; j++) out[d * KINDS + j] += link[i * KINDS + j] / (total[j] || 1);
  for (let j = 0; j < KINDS; j++) standard(out, j, KINDS);
  return out;
}

function standard(x: Float64Array, from: number, step: number) {
  let n = 0, m = 0, v = 0;
  for (let k = from; k < x.length; k += step) (m += x[k]), n++;
  m /= n;
  for (let k = from; k < x.length; k += step) v += (x[k] - m) ** 2;
  const sd = Math.sqrt(v / n) || 1;
  for (let k = from; k < x.length; k += step) x[k] = (x[k] - m) / sd;
}

export function setting(x: Float64Array, near = related(x)): Setting {
  const n = x.length / KINDS, size = sizes(x), all = sum(size), industry = new Float64Array(KINDS), variety = new Float64Array(n), expected = new Float64Array(x.length);
  for (let k = 0; k < x.length; k++) {
    industry[k % KINDS] += x[k];
    if (x[k] >= THERE) variety[(k / KINDS) | 0]++;
  }
  standard(variety, 0, 1);
  for (let k = 0; k < x.length; k++) expected[k] = Math.log((size[(k / KINDS) | 0] * industry[k % KINDS]) / all + FLOOR);
  return { expected, related: near, variety };
}

export interface Rules {
  /** years between the two censuses the rules were fitted to */
  years: number;
  /** one level for each industry, then the pulls of own size, expected size, related industry and variety */
  level: number[];
  own: number;
  expected: number;
  related: number;
  variety: number;
  /** spread of luck over those years, by size of industry */
  luck: number[];
  /** spread of the luck a whole district shares */
  shared: number;
}

const band = (x: number) => { let b = 0; while (x >= SIZES[b]) b++; return b; };

/** Least squares, counting an industry of 10,000 workers ten times as much as one of 100. */
export function fit(pairs: { from: Float64Array; to: Float64Array; years: number }[], shared = 0): Rules {
  const years = pairs[0].years, m = KINDS + 4, a = Array.from({ length: m }, () => new Float64Array(m + 1)), row = new Float64Array(m);
  if (pairs.some((p) => Math.abs(p.years - years) > 1)) throw new Error('fit: censuses must be about equally far apart');
  const all = pairs.map((p) => ({ ...p, at: setting(p.from) }));
  const fill = (p: (typeof all)[number], k: number) => {
    row.fill(0);
    row[k % KINDS] = 1;
    row[KINDS] = Math.log(p.from[k] + FLOOR);
    row[KINDS + 1] = p.at.expected[k];
    row[KINDS + 2] = p.at.related[k];
    row[KINDS + 3] = p.at.variety[(k / KINDS) | 0];
    return Math.log(p.to[k] + FLOOR) - row[KINDS];
  };
  for (const p of all)
    for (let k = 0; k < p.from.length; k++) {
      const y = fill(p, k), w = Math.sqrt(p.from[k] + FLOOR);
      for (let i = 0; i < m; i++) if (row[i]) {
        for (let j = 0; j < m; j++) a[i][j] += w * row[i] * row[j];
        a[i][m] += w * row[i] * y;
      }
    }
  const c = solve(a), count = SIZES.map(() => 0), square = SIZES.map(() => 0);
  for (const p of all)
    for (let d = 0; d < p.from.length / KINDS; d++) {
      const miss = new Float64Array(KINDS);
      let top = 0, bottom = 0;
      for (let i = 0; i < KINDS; i++) {
        const k = d * KINDS + i, y = fill(p, k), w = Math.sqrt(p.from[k] + FLOOR);
        miss[i] = y - row.reduce((s, v, j) => s + v * c[j], 0);
        (top += w * miss[i]), (bottom += w);
      }
      for (let i = 0; i < KINDS; i++) {
        const b = band(p.from[d * KINDS + i]);
        count[b]++, (square[b] += (miss[i] - top / bottom) ** 2);
      }
    }
  return { years, level: c.slice(0, KINDS), own: c[KINDS], expected: c[KINDS + 1], related: c[KINDS + 2], variety: c[KINDS + 3], luck: square.map((s, b) => Math.sqrt(s / Math.max(1, count[b]))), shared };
}

function solve(a: Float64Array[]): number[] {
  const n = a.length;
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r;
    [a[i], a[p]] = [a[p], a[i]];
    if (Math.abs(a[i][i]) < 1e-9) throw new Error('fit: not enough history to tell the pulls apart');
    for (let r = 0; r < n; r++) if (r !== i) {
      const f = a[r][i] / a[i][i];
      if (f) for (let j = i; j <= n; j++) a[r][j] -= f * a[i][j];
    }
  }
  return a.map((r, i) => r[n] / r[i]);
}

/** Share of a head start that is left after some years. */
export const fade = (r: Rules, years: number) => (1 + r.own) ** (years / r.years);

export interface Run {
  /** for each draw, workers in every district at each year asked for */
  size: Float64Array[][];
  /** workers in every industry of every district at the end of each draw */
  end: Float64Array[];
}

/**
 * Many possible futures. `nation[t]` is total manufacturing work after t years: the model says how
 * it is shared out, not how much there is.
 */
export function evolve(start: Float64Array, rules: Rules, nation: number[], at: number[], draws: number, seed: string): Run {
  const n = start.length / KINDS, last = Math.max(...at), keep = 1 + rules.own, one = keep ** (1 / rules.years), pull = (1 - one) / -rules.own;
  // Yearly luck sized so that it adds up to what was seen over the years fitted.
  const step = Math.sqrt((1 - one * one) / (1 - keep * keep)), size: Float64Array[][] = [], end: Float64Array[] = [];
  for (let w = 0; w < draws; w++) {
    const r = rng(`${seed}/${w}`), x = start.slice(), seen: Float64Array[] = [];
    let near = related(x);
    if (at.includes(0)) seen.push(sizes(x));
    for (let t = 1; t <= last; t++) {
      if (t % 5 === 1 && t > 1) near = related(x);
      const s = setting(x, near);
      let total = 0;
      for (let d = 0; d < n; d++) {
        const shared = r.normal() * rules.shared * step;
        for (let i = 0; i < KINDS; i++) {
          const k = d * KINDS + i, z = Math.log(x[k] + FLOOR);
          const to = z + pull * (rules.level[i] + rules.own * z + rules.expected * s.expected[k] + rules.related * s.related[k] + rules.variety * s.variety[d]) + shared + r.normal() * rules.luck[band(x[k])] * step;
          total += x[k] = Math.max(0, Math.exp(to) - FLOOR);
        }
      }
      const scale = nation[t] / total;
      for (let k = 0; k < x.length; k++) x[k] *= scale;
      if (at.includes(t)) seen.push(sizes(x));
    }
    size.push(seen);
    end.push(x);
  }
  return { size, end };
}

/** Quantiles of each district's growth over the draws, at one of the years asked for. */
export function growth(run: Run, start: Float64Array, when: number, ps: number[]): number[][] {
  return Array.from(start, (s, d) => {
    const g = run.size.map((w) => w[when][d] / s).sort((a, b) => a - b);
    return ps.map((p) => quantile(g, p));
  });
}

/** National total each year between two known totals, growing at a steady rate. */
export const steady = (from: number, to: number, years: number) => Array.from({ length: years + 1 }, (_, t) => from * (to / from) ** (t / years));

/** Sets the shared luck so that ranges meant to hold 80% of districts do so in the years fitted. */
export function calibrate(rules: Rules, from: Float64Array, to: Float64Array, draws = 200): Rules {
  const a = sizes(from), b = sizes(to), nation = steady(sum(a), sum(b), rules.years);
  let lo = 0, hi = 1;
  for (let k = 0; k < 9; k++) {
    const shared = (lo + hi) / 2, g = growth(evolve(from, { ...rules, shared }, nation, [rules.years], draws, 'calibrate'), a, 0, [0.1, 0.9]);
    const held = g.filter(([l, h], d) => b[d] / a[d] >= l && b[d] / a[d] <= h).length / a.length;
    if (held < 0.8) lo = shared; else hi = shared;
  }
  return { ...rules, shared: (lo + hi) / 2 };
}
