// How much work a district's factories and workshops may hold twenty years from now.
//
// Three things move a district here: the country's growth, how many kinds of industry it already
// has, and luck. Luck is most of it. It builds up year on year and is not undone, and some districts
// are rougher rides than others. Every number is fitted to the Economic Censuses of 1990 to 2013.
// A cleverer first version did worse than a plain average, so it was dropped: docs/HISTORY.md.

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

/** What drives a district, each per year and in logs, measured against the average district. */
export interface Rules {
  /** extra growth for each kind of industry above the average */
  kind: number;
  /** extra growth for each time the district is e times bigger, at the same number of kinds */
  size: number;
  /** how much slower the average district grows than the whole country */
  gap: number;
  /** spread of one year's luck */
  luck: number;
  /** degrees of freedom of a Student t: the lower, the more often a district surprises */
  tail: number;
}
export interface Span { from: Float64Array; to: Float64Array; years: number }

/** Least squares on every span at once, then the spread and shape of what is left over. */
export function fit(spans: Span[]): Rules {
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
  const det = kk * ss - ks * ks, kind = (ky * ss - sy * ks) / det, size = (sy * kk - ky * ks) / det;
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

/** Middle of the range: log growth over some years. `nation` is the country's yearly log growth. */
export const middle = (r: Rules, d: Place, usual: Place, years: number, nation: number) =>
  years * (nation + r.gap + r.kind * (d.kinds - usual.kinds) + r.size * Math.log(d.size / usual.size));

/** How many times bigger the district is after some years: the value with chance p of being below it. */
export const range = (r: Rules, d: Place, usual: Place, years: number, nation: number, p: number) =>
  Math.exp(middle(r, d, usual, years, nation) + r.luck * Math.sqrt(years) * student(p, r.tail));

/** One possible future, year by year, as multiples of the start. */
export function future(r: Rules, d: Place, usual: Place, years: number, nation: number, seed: string): number[] {
  const g = rng(seed);
  let calm = 0, z = 0;
  for (let i = 0; i < r.tail; i++) calm += g.normal() ** 2;
  const rough = r.luck * Math.sqrt(r.tail / calm), drift = middle(r, d, usual, 1, nation), out = [1];
  for (let t = 1; t <= years; t++) out.push(Math.exp((z += drift + rough * g.normal())));
  return out;
}

/** Quantile of a Student t with a whole number of degrees of freedom. */
export function student(p: number, v: number): number {
  if (p === 0.5) return 0;
  if (p < 0.5) return -student(1 - p, v);
  const c = Math.exp(lgamma((v + 1) / 2) - lgamma(v / 2)) / Math.sqrt(v * Math.PI), pdf = (x: number) => c * (1 + (x * x) / v) ** (-(v + 1) / 2);
  const below = (x: number) => {
    const n = 200, h = x / n;
    let s = pdf(0) + pdf(x);
    for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * pdf(i * h);
    return 0.5 + (s * h) / 3;
  };
  let lo = 0, hi = 1;
  while (below(hi) < p) hi *= 2;
  for (let i = 0; i < 50; i++) below((lo + hi) / 2) < p ? (lo = (lo + hi) / 2) : (hi = (lo + hi) / 2);
  return (lo + hi) / 2;
}

/**
 * Industries a district lacks, the ones most usual in a district of its size first. Plain size
 * ranked the new arrivals of 1998 to 2013 better than related industry did.
 */
export function missing(x: Float64Array, d: number, count: number): string[] {
  const industry = INDUSTRIES.map((_, i) => { let s = 0; for (let k = i; k < x.length; k += KINDS) s += x[k]; return s; });
  return INDUSTRIES.map(([, name], i) => ({ name, i })).filter(({ i }) => x[d * KINDS + i] < THERE).sort((a, b) => industry[b.i] - industry[a.i]).slice(0, count).map((e) => e.name);
}
