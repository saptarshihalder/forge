// Did joining help? Each workshop that joins is set beside a twin: same kind of work, about the same
// size, not joined. Both are counted before, and again at least ninety days after the joining.
//
// Twins are chosen from the first counts only, and kept. Nobody can pick a kinder twin later on.
// The range is the exact one from the signed-rank test, so one runaway workshop cannot carry the answer
// and nothing is assumed about bell curves.

export interface Count {
  /** year-month-day */
  date: string;
  /** everyone who works there, owner included; 0 if it has closed */
  people: number;
  /** last month, in rupees */
  sales?: number;
}
export interface Shop {
  id: string;
  type: string;
  district: string;
  counts?: Count[];
  /** the day it joined */
  joined?: string;
  /** the workshop it is compared with */
  twin?: string;
}

/** Days before a second count says anything. */
export const WAIT = 90;
/** Two workshops must be counted this close together, both times, so that a festival month hits both. */
export const APART = 45;
/** A twin has at most this many times as many people, and at least one over it. */
export const TIMES = 2;
/** Fewer pairs than this cannot give a range that holds nine times in ten. */
export const FEWEST = 5;

const day = (d: string) => Date.parse(d) / 864e5;
export const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const nearest = (cs: Count[], to: string) => cs.filter((c) => Math.abs(day(c.date) - day(to)) <= APART).sort((a, b) => Math.abs(day(a.date) - day(to)) - Math.abs(day(b.date) - day(to)) || (a.date < b.date ? -1 : 1))[0] as Count | undefined;
/** The last count before a workshop joined. */
export const before = (s: Shop) => (s.counts ?? []).filter((c) => c.date <= s.joined!).sort((a, b) => (a.date < b.date ? 1 : -1))[0] as Count | undefined;
export const due = (s: Shop) => addDays(s.joined!, WAIT);

/** Could this one stand beside a workshop that joined? It must stay out until both are counted again. */
const stays = (s: Shop, t: Shop) => t.id !== s.id && t.type === s.type && t.district === s.district && (!t.joined || t.joined >= due(s));

/** Give every workshop that has joined a twin, where there is one. Twins already given are kept. */
export function pairUp<T extends Shop>(shops: T[]): T[] {
  const by = new Map(shops.map((s) => [s.id, s])), used = new Set<string>(), twin = new Map<string, string>();
  const joined = shops.filter((s) => s.joined).sort((a, b) => (a.joined! < b.joined! ? -1 : a.joined! > b.joined! ? 1 : a.id < b.id ? -1 : 1));
  const give = (s: T, id: string) => (twin.set(s.id, id), used.add(id));
  for (const s of joined) {
    const t = by.get(s.twin ?? '');
    if (t && !used.has(t.id) && stays(s, t)) give(s, t.id);
  }
  for (const s of joined) {
    const a = before(s);
    if (twin.has(s.id) || !a?.people) continue;
    const [best] = shops.filter((t) => !used.has(t.id) && stays(s, t)).flatMap((t) => {
      const b = nearest(t.counts ?? [], a.date);
      return b?.people && Math.max(a.people / b.people, b.people / a.people) <= TIMES ? [{ t, off: Math.abs(Math.log(a.people / b.people)) }] : [];
    }).sort((x, y) => x.off - y.off || (x.t.id < y.t.id ? -1 : 1));
    if (best) give(s, best.t.id);
  }
  return shops.map((s) => (s.twin === twin.get(s.id) ? s : { ...s, twin: twin.get(s.id) }));
}

export interface Pair<T extends Shop = Shop> {
  shop: T;
  twin?: T;
  /** first and second counts, for the workshop that joined and for its twin */
  counts: [Count?, Count?, Count?, Count?];
  /** the day from which both can be counted again */
  due: string;
  /** 'alone' can still find a twin; 'missed' was not matched, or not counted, in time */
  state: 'uncounted' | 'alone' | 'waiting' | 'due' | 'missed' | 'done';
}
export function pairs<T extends Shop>(shops: T[], today: string): Pair<T>[] {
  const by = new Map(shops.map((s) => [s.id, s]));
  return shops.filter((s) => s.joined).map((shop) => {
    const from = due(shop), a = before(shop), twin = by.get(shop.twin ?? '');
    // The first count after the wait, so counting again and again until it looks good changes nothing.
    const a2 = (shop.counts ?? []).filter((c) => c.date >= from).sort((x, y) => (x.date < y.date ? -1 : 1))[0] as Count | undefined;
    const b = a && nearest(twin?.counts ?? [], a.date), late = (twin?.counts ?? []).filter((c) => c.date >= from && (!twin!.joined || c.date <= twin!.joined));
    const b2 = a2 ? nearest(late, a2.date) : late.at(-1);
    const gone = (c?: Count) => !!c && day(today) - day(c.date) > APART;
    const state = !a?.people ? 'uncounted' : !twin || !b?.people ? (gone(a) ? 'missed' : 'alone') : a2 && b2 ? 'done' : a2 && gone(a2) ? 'missed' : today >= from ? 'due' : 'waiting';
    return { shop, twin, counts: [a, a2, b, b2], due: from, state };
  });
}

/** How many more, for every 100 at the start, the one that joined has than its twin. */
export function gap(p: Pair, what: 'people' | 'sales'): number | null {
  const [a, a2, b, b2] = p.counts.map((c) => c?.[what]);
  return p.state === 'done' && a && b && a2 !== undefined && b2 !== undefined ? 100 * (a2 / a - b2 / b) : null;
}

/** The largest signed-rank sum that luck alone stays at or under no more than one time in twenty; -1 if none. */
export function critical(n: number): number {
  const top = (n * (n + 1)) / 2;
  let p = new Float64Array(top + 1);
  p[0] = 1;
  for (let r = 1; r <= n; r++) p = p.map((v, w) => (v + (w >= r ? p[w - r] : 0)) / 2);
  let k = -1;
  for (let sum = p[0]; sum <= 0.05; sum += p[++k + 1]);
  return k;
}

export interface Found {
  pairs: number;
  /** in the typical pair, how far ahead the one that joined is */
  typical: number;
  /** the truth should lie in here nine times in ten; null with too few pairs */
  range: [low: number, high: number] | null;
  better: number;
  same: number;
}
export function compare(gaps: number[]): Found {
  const n = gaps.length, mid = gaps.flatMap((a, i) => gaps.slice(i).map((b) => (a + b) / 2)).sort((a, b) => a - b), m = mid.length, k = critical(n);
  return {
    pairs: n,
    typical: (mid[(m - 1) >> 1] + mid[m >> 1]) / 2,
    range: k < 0 ? null : [mid[k], mid[m - 1 - k]],
    better: gaps.filter((g) => g > 1e-9).length,
    same: gaps.filter((g) => Math.abs(g) <= 1e-9).length,
  };
}

/** Pairs needed to notice a gap this wide about eight times in ten, if pairs differ as much as `spread` (a standard deviation). */
export const enough = (spread: number, wide = 20) => Math.max(FEWEST, Math.ceil(((1.6449 + 0.8416) ** 2 * spread ** 2) / wide ** 2 / 0.955));
export const spread = (x: number[]) => {
  const m = x.reduce((a, b) => a + b, 0) / x.length;
  return Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1));
};
