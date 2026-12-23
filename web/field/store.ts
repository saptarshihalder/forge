// Everything the kit records. It stays in this browser until someone saves it to a file.

import { computed, effect, signal } from '@preact/signals';
import { believe, type Survey } from '../../engine/belief.ts';
import { agree, type Claim } from '../../engine/clearing.ts';
import { GAUGES, type CouponId, type Reading } from '../../engine/coupon.ts';
import { world } from '../data.ts';

export interface Visit {
  id: string;
  date: string;
  district: string;
  name: string;
  phone: string;
  type: string;
  caps: string[];
  /** rupees */
  owes: { who: string; amount: number }[];
  owed: { who: string; amount: number }[];
}
export interface Test {
  id: string;
  date: string;
  shop: string;
  coupon: CouponId;
  readings: Reading[];
}
export interface Lot {
  id: string;
  shop: string;
  pieces: number;
  /** good pieces returned; empty while it is out */
  good?: number;
}
export interface Order {
  what: string;
  pieces: number;
  lot: number;
  rate: number;
  due: string;
  lots: Lot[];
}
interface Kit {
  lang: number;
  district: string;
  visits: Visit[];
  tests: Test[];
  order: Order;
}

const KEY = 'forge-field-kit';
const blank: Kit = { lang: 0, district: 'howrah', visits: [], tests: [], order: { what: '', pieces: 200, lot: 20, rate: 0, due: '', lots: [] } };
function load(): Kit {
  try {
    return { ...blank, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return blank;
  }
}
const was = load();
export const lang = signal(was.lang), place = signal(was.district), visits = signal(was.visits), tests = signal(was.tests), order = signal(was.order);
/** Set when the browser refuses to keep anything, as in private windows. */
export const lost = signal(false);
const all = (): Kit => ({ lang: lang.value, district: place.value, visits: visits.value, tests: tests.value, order: order.value });
effect(() => {
  const text = JSON.stringify(all());
  try {
    localStorage.setItem(KEY, text);
    lost.value = false;
  } catch {
    lost.value = true;
  }
});

/** The same sentence in English, Hindi and Bangla. */
export const t = (...said: [string, string, string]) => said[lang.value] ?? said[0];
export const newId = () => Math.random().toString(36).slice(2, 10);
export const today = () => new Date().toLocaleDateString('en-CA');
export const showDate = (d: string) => (d ? new Date(`${d}T12:00`).toLocaleDateString(['en-IN', 'hi-IN', 'bn-IN'][lang.value], { day: 'numeric', month: 'long', year: 'numeric' }) : '');
export const rs = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

export const here = computed(() => visits.value.filter((v) => v.district === place.value));
export const names = computed(() => [...new Set([...visits.value.flatMap((v) => [v.name, ...[...v.owes, ...v.owed].map((x) => x.who)]), ...tests.value.map((x) => x.shop)])].filter(Boolean).sort());

const surveys = computed((): Survey[] => [...Map.groupBy(here.value.filter((v) => v.type), (v) => v.type)].map(([type, vs]) => {
  const found: Record<string, number> = {};
  for (const v of vs) for (const c of v.caps) found[c] = (found[c] ?? 0) + 1;
  return { type, visited: vs.length, found };
}));
/** What the district probably has, now that some doors have been knocked on. */
export const chance = computed(() => believe(world, world.district(place.value), surveys.value));

export const bills = computed(() => agree(here.value.flatMap((v): Claim[] => [
  ...v.owes.map((x) => ({ from: v.name, to: x.who, amount: x.amount, by: 'debtor' as const })),
  ...v.owed.map((x) => ({ from: x.who, to: v.name, amount: x.amount, by: 'creditor' as const })),
])));

export function saveFile() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(all(), null, 1)], { type: 'application/json' }));
  a.download = `forge-${place.value}-${today()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
/** Add a colleague's visits and tests to these. Returns how many were new, or null if it is not a kit file. */
export function addFile(text: string): number | null {
  try {
    const k = JSON.parse(text) as Partial<Kit>, text2 = (x: unknown) => typeof x === 'string';
    const debt = (x: { who: unknown; amount: unknown }) => text2(x?.who) && Number.isFinite(x.amount);
    const vs = k.visits ?? [], ts = k.tests ?? [];
    if (!k.visits && !k.tests) return null;
    if (!vs.every((v) => text2(v.id) && text2(v.name) && text2(v.type) && world.districts.some((d) => d.id === v.district) && v.caps.every((c) => world.caps.some((x) => x.id === c)) && v.owes.every(debt) && v.owed.every(debt))) return null;
    if (!ts.every((x) => text2(x.id) && text2(x.shop) && ['T1', 'M1', 'S1'].includes(x.coupon) && x.readings.every((r) => Number.isFinite(r.size) && Number.isFinite(r.got) && r.gauge in GAUGES))) return null;
    const newV = vs.filter((v) => !visits.value.some((o) => o.id === v.id)), newT = ts.filter((x) => !tests.value.some((o) => o.id === x.id));
    visits.value = [...visits.value, ...newV];
    tests.value = [...tests.value, ...newT];
    return newV.length + newT.length;
  } catch {
    return null;
  }
}
