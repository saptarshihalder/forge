// The world Forge reasons about: capabilities, kinds of workshop, districts, products, trade.
// Everything is parsed from plain text in /data, so the same code runs in Node and in a browser.

import { parse, type Product } from './lang.ts';

export interface Capability {
  id: string;
  index: number;
  family: string;
  name: { en: string; hi: string; bn: string };
  machine: string;
  /** the machine in everyday words, with its article: "a pressure test rig" */
  thing: string;
  what: string;
  /** Rs lakh. */
  buy: number;
  build?: number;
  needs: string[];
  borrow?: number;
  borrowFrom: string;
}

export const LETTERS = ['core', 'common', 'some', 'rare'] as const;
export type Letter = (typeof LETTERS)[number];

export interface ShopType {
  id: string;
  name: string;
  hi: string;
  bn: string;
  has: Map<string, Letter>;
  labels: string[];
}

/** Why we think a district has shops of this type. */
export type Tier = 'counted' | 'listed' | 'added' | 'everywhere';

export interface District {
  id: string;
  index: number;
  name: string;
  state: string;
  lat: number;
  lon: number;
  places: string[];
  shops: { type: string; n: number; tier: Tier }[];
  source: string;
}

export interface Cluster {
  no: number;
  state: string;
  district: string;
  place: string;
  product: string;
  type: string;
  at: string[];
}

export interface Trade {
  source: string;
  imports: Record<string, Record<string, { world: number; china: number } | boolean>>;
}

export interface World {
  caps: Capability[];
  capIds: ReadonlySet<string>;
  cap: (id: string) => Capability;
  types: Map<string, ShopType>;
  districts: District[];
  district: (id: string) => District;
  clusters: Cluster[];
  products: Product[];
  product: (id: string) => Product;
  trade: Trade;
}

export interface Sources {
  capabilities: string;
  shoptypes: string;
  districts: string;
  clusters: string;
  products: Record<string, string>;
  trade: Trade;
}

/** A listed cluster means "about a hundred workshops". */
export const CLUSTER_SIZE = 100;
/**
 * Two kinds of workshop exist in every district. Job shops mend whatever breaks. Engine
 * rebuilders bore, hone and grind crankshafts, which is most of what a pump or a compressor
 * needs, though nobody lists them as manufacturers.
 */
export const EVERYWHERE = { general: 40, rebuild: 10 } as const;

function tsv(text: string): Record<string, string>[] {
  const [head, ...rows] = text.trimEnd().split('\n').map((l) => l.replace(/\r$/, '').split('\t'));
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}
const list = (s: string, sep = ',') => s.split(sep).map((x) => x.trim()).filter(Boolean);
const num = (s: string) => (s === '' ? undefined : Number(s));

function lookup<T extends { id: string }>(items: T[], kind: string) {
  const byId = new Map(items.map((x) => [x.id, x]));
  return (id: string) => {
    const x = byId.get(id);
    if (!x) throw new Error(`unknown ${kind} "${id}"`);
    return x;
  };
}

export function buildWorld(src: Sources): World {
  const caps = tsv(src.capabilities).map((r, index): Capability => ({
    id: r.id, index, family: r.family, name: { en: r.name_en, hi: r.name_hi, bn: r.name_bn },
    machine: r.machine, thing: r.thing, what: r.what, buy: Number(r.buy_lakh), build: num(r.build_lakh),
    needs: list(r.build_needs), borrow: num(r.borrow_lakh), borrowFrom: r.borrow_from,
  }));
  const capIds = new Set(caps.map((c) => c.id));

  const types = new Map(tsv(src.shoptypes).map((r): [string, ShopType] => [r.id, {
    id: r.id, name: r.name, hi: r.name_hi, bn: r.name_bn, labels: list(r.labels, ';'),
    has: new Map(LETTERS.flatMap((l) => list(r[l]).map((c): [string, Letter] => [c, l]))),
  }]));

  const clusters = tsv(src.clusters).map((r): Cluster => ({
    no: Number(r.no), state: r.state, district: r.district, place: r.place,
    product: r.product, type: r.shop_type, at: list(r.forge_districts),
  }));

  const districts = tsv(src.districts).map((r, index): District => {
    const shops = new Map<string, { type: string; n: number; tier: Tier }>();
    const put = (type: string, n: number, tier: Tier) => {
      const old = shops.get(type);
      if (!old) shops.set(type, { type, n, tier });
      else if (old.tier !== 'counted') old.n += n;
    };
    for (const c of list(r.counts)) {
      const [type, n] = c.split('=');
      put(type, Number(n), 'counted');
    }
    for (const [type, n] of Object.entries(EVERYWHERE)) put(type, n, 'everywhere');
    for (const c of clusters) if (c.type && c.at.includes(r.id)) put(c.type, CLUSTER_SIZE, 'listed');
    for (const type of list(r.added)) put(type, CLUSTER_SIZE, 'added');
    return {
      id: r.id, index, name: r.name, state: r.state, lat: Number(r.lat), lon: Number(r.lon),
      places: list(r.places), shops: [...shops.values()].sort((a, b) => b.n - a.n), source: r.source,
    };
  });

  const products = Object.keys(src.products).sort().map((file) => {
    const { product, diagnostics } = parse(src.products[file], capIds);
    const bad = diagnostics.find((d) => d.level === 'error');
    if (bad) throw new Error(`${file}:${bad.line}: ${bad.message}`);
    return product;
  });

  return {
    caps, capIds, cap: lookup(caps, 'capability'), types, districts, district: lookup(districts, 'district'),
    clusters, products, product: lookup(products, 'product'), trade: src.trade,
  };
}

/** Rupees per US dollar, roughly the 2025 average. Only used to compare imports with factory output. */
export const RUPEES_PER_DOLLAR = 87;

export type Goal = 'value' | 'jobs' | 'imports';

/** What one line of this product is worth a year: Rs lakh of value added, jobs, or Rs lakh of Chinese imports replaced. */
export function worth(world: World, p: Product, goal: Goal): number {
  if (goal === 'jobs') return p.jobs;
  const output = (p.units * p.price) / 1e5;
  if (goal === 'value') return output * p.valueAdded;
  return Math.min(output, imports(world, p.hs).china);
}

/** India's yearly imports under this HS code, Rs lakh, latest year on file. */
export function imports(world: World, hs: string): { world: number; china: number; year: string; broad: boolean } {
  const rec = world.trade.imports[hs] ?? {};
  const year = Object.keys(rec).filter((y) => /^\d{4}$/.test(y)).sort().at(-1);
  if (!year) return { world: 0, china: 0, year: '', broad: false };
  const v = rec[year] as { world: number; china: number }, k = RUPEES_PER_DOLLAR / 1e5;
  return { world: v.world * k, china: v.china * k, year, broad: !!rec.broad };
}
