// How much work a district's factories and workshops may hold twenty years from now.
//
// Two things move a district here: the country's growth, and luck. Luck builds up year on year and
// is not undone, and some districts are rougher rides than others. How much luck is fitted to the
// Economic Censuses of 1990 to 2013. Two cleverer versions, which tried to say which districts would
// do well, did no better on years they had not seen than saying the same for all: docs/HISTORY.md.

import { lgamma, rng } from './num.ts';

/** SHRUG industry codes counted as manufacturing, with plain names. */
export const INDUSTRIES: [code: number, name: string][] = [
  [5, 'meat'], [6, 'oils and fats'], [7, 'dairy'], [8, 'grain milling'], [9, 'animal feed'], [10, 'other food'],
  [11, 'drinks'], [12, 'tobacco'], [13, 'textiles'], [14, 'clothing'], [15, 'leather'], [16, 'footwear'], [17, 'sawmills'],
  [18, 'printing'], [19, 'coke'], [20, 'petroleum'], [21, 'medicines'], [22, 'chemicals'], [23, 'man-made fibre'],
  [24, 'cement, glass and brick'], [25, 'iron and steel'], [26, 'other metals'], [27, 'castings'], [28, 'home appliances'],
  [29, 'consumer electronics'], [30, 'vehicle parts'], [31, 'furniture'], [32, 'sports goods'], [72, 'machinery, metal goods and repair'],
];
export const KINDS = INDUSTRIES.length;
/** An industry is "there" once it employs this many. */
export const THERE = 50;

export interface History {
  years: number[];
  districts: { id: string; state: string; name: string }[];
  /** workers by year, district by district, industry by industry */
  workers: Record<number, Float64Array>;
}

export function readHistory(csv: string, panel: 'long' | 'short' | 'spare'): History {
  const [head, ...rows] = csv.trim().split(/\r?\n/).map((l) => l.split(','));
  const at = (name: string) => {
    const i = head.indexOf(name);
    if (i < 0) throw new Error(`history: no column ${name}`);
    return i;
  };
  const [p, s, d, state, name, year] = ['panel', 'pc11_state_id', 'pc11_district_id', 'state', 'district', 'year'].map(at), columns = INDUSTRIES.map(([c]) => at(`i${c}`));
  const mine = rows.filter((r) => r[p] === panel), years = [...new Set(mine.map((r) => +r[year]))].sort();
  const index = new Map<string, number>(), districts: History['districts'] = [];
  for (const r of mine) {
    const id = `${r[s]}-${r[d]}`;
    if (!index.has(id)) index.set(id, districts.push({ id, state: r[state], name: r[name] }) - 1);
  }
  const workers = Object.fromEntries(years.map((y) => [y, new Float64Array(districts.length * KINDS).fill(NaN)]));
  for (const r of mine) columns.forEach((c, i) => (workers[+r[year]][index.get(`${r[s]}-${r[d]}`)! * KINDS + i] = +r[c]));
  for (const y of years) if (workers[y].some(Number.isNaN)) throw new Error(`history: gaps in ${y}`);
  return { years, districts, workers };
}

const each = (x: Float64Array, f: (v: number) => number) => {
  const out = new Array<number>(x.length / KINDS).fill(0);
  x.forEach((v, k) => (out[(k / KINDS) | 0] += f(v)));
  return out;
};
/** Workers in each district. */
export const sizes = (x: Float64Array) => each(x, (v) => v);
/** Kinds of industry in each district. */
export const kinds = (x: Float64Array) => each(x, (v) => +(v >= THERE));
export const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;

/** What drives a district, each per year and in logs. `kind` and `size` are zero unless asked for. */
export interface Rules {
  /** extra growth for each kind of industry above the average */
  kind: number;
  /** extra growth for each time the district is e times bigger, at the same number of kinds */
  size: number;
  /** growth of the average district less growth of the whole country */
  gap: number;
  /** spread of one year's luck */
  luck: number;
  /** degrees of freedom of a Student t: the lower, the more often a district surprises */
  tail: number;
}
export interface Span { from: Float64Array; to: Float64Array; years: number }

/**
 * The spread and shape of luck over all the spans. `pulls` also fits a gain for kinds of industry
 * and for size, which is real on average but too weak to forecast one district by.
 */
export function fit(spans: Span[], pulls = false): Rules {
  let kk = 0, ks = 0, ss = 0, ky = 0, sy = 0, gap = 0, all = 0;
  const rows: [k: number, s: number, y: number, h: number][] = [];
  for (const { from, to, years: h } of spans) {
    const a = sizes(from), b = sizes(to), k = kinds(from), s = a.map(Math.log), y = a.map((v, d) => Math.log(b[d] / v));
    const km = mean(k), sm = mean(s), ym = mean(y), n = a.length;
    gap += n * (ym - Math.log(mean(b) / mean(a)));
    all += n * h;
    for (let d = 0; d < n; d++) {
      const p = k[d] - km, q = s[d] - sm, r = y[d] - ym;
      rows.push([p, q, r, h]);
      // Luck adds up over h years, so a long span counts for less per year and more in all.
      (kk += h * p * p), (ks += h * p * q), (ss += h * q * q), (ky += p * r), (sy += q * r);
    }
  }
  const det = kk * ss - ks * ks, kind = pulls ? (ky * ss - sy * ks) / det : 0, size = pulls ? (sy * kk - ky * ks) / det : 0;
  const left = rows.map(([k, s, y, h]) => (y - h * (kind * k + size * s)) / Math.sqrt(h));
  let best = { luck: 0, tail: 0, fits: -Infinity };
  for (let tail = 3; tail <= 30; tail++) {
    let v = mean(left.map((e) => e * e));
    for (let i = 0; i < 200; i++) v = mean(left.map((e) => ((tail + 1) * e * e) / (tail + (e * e) / v)));
    const c = lgamma((tail + 1) / 2) - lgamma(tail / 2) - 0.5 * Math.log(tail * Math.PI * v), fits = mean(left.map((e) => c - ((tail + 1) / 2) * Math.log(1 + (e * e) / (tail * v))));
    if (fits > best.fits) best = { luck: Math.sqrt(v), tail, fits };
  }
  return { kind, size, gap: gap / all, luck: best.luck, tail: best.tail };
}

/** A district set against the average one it is compared with. */
export interface Place { size: number; kinds: number }
export const average = (x: Float64Array): Place => ({ size: Math.exp(mean(sizes(x).map(Math.log))), kinds: mean(kinds(x)) });

/** Extra yearly log growth for a district that is not average. Zero without the pulls. */
export const lean = (r: Rules, d: Place, usual: Place) => r.kind * (d.kinds - usual.kinds) + r.size * Math.log(d.size / usual.size);

/** Middle of the range: log growth over some years. `nation` is the country's yearly log growth. */
export const middle = (r: Rules, years: number, nation: number, extra = 0) => years * (nation + r.gap + extra);

/** How many times bigger a district is after some years: the value with chance p of being below it. */
export const range = (r: Rules, years: number, nation: number, p: number, extra = 0) => Math.exp(middle(r, years, nation, extra) + r.luck * Math.sqrt(years) * student(p, r.tail));

/** One possible future, year by year, as multiples of the start. */
export function future(r: Rules, years: number, nation: number, seed: string, extra = 0): number[] {
  const g = rng(seed);
  let calm = 0, z = 0;
  for (let i = 0; i < r.tail; i++) calm += g.normal() ** 2;
  const rough = r.luck * Math.sqrt(r.tail / calm), out = [1];
  for (let t = 1; t <= years; t++) out.push(Math.exp((z += middle(r, 1, nation, extra) + rough * g.normal())));
  return out;
}

/** Chance that luck alone takes a district past this many times its starting size. */
export function above(r: Rules, years: number, nation: number, times: number): number {
  return 1 - below((Math.log(times) - middle(r, years, nation)) / (r.luck * Math.sqrt(years)), r.tail);
}

/**
 * Districts needed with a plan, and as many again without, to have a 4 in 5 chance of noticing that
 * it made them grow by `gain` (0.1 is a tenth), with a 1 in 20 chance of a false alarm.
 */
export function trial(r: Rules, years: number, gain: number): number {
  const spread = (r.luck ** 2 * years * r.tail) / (r.tail - 2);
  return Math.ceil((2 * (1.645 + 0.842) ** 2 * spread) / Math.log(1 + gain) ** 2);
}

/** Chance that a Student t with v degrees of freedom is below x. */
export function below(x: number, v: number): number {
  const c = Math.exp(lgamma((v + 1) / 2) - lgamma(v / 2)) / Math.sqrt(v * Math.PI), pdf = (z: number) => c * (1 + (z * z) / v) ** (-(v + 1) / 2), n = 200, h = x / n;
  let s = pdf(0) + pdf(x);
  for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * pdf(i * h);
  return 0.5 + (s * h) / 3;
}

/** The value a Student t has chance p of being below. */
export function student(p: number, v: number): number {
  if (p === 0.5) return 0;
  if (p < 0.5) return -student(1 - p, v);
  let lo = 0, hi = 1;
  while (below(hi, v) < p) hi *= 2;
  for (let i = 0; i < 50; i++) below((lo + hi) / 2, v) < p ? (lo = (lo + hi) / 2) : (hi = (lo + hi) / 2);
  return (lo + hi) / 2;
}
