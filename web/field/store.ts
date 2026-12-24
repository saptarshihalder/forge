// Everything the kit records. It stays in this browser until someone saves it to a file.

import { batch, computed, effect, signal } from '@preact/signals';
import { believe, type Survey } from '../../engine/belief.ts';
import { agree, type Claim } from '../../engine/clearing.ts';
import type { Maker } from '../../engine/job.ts';
import { hireable, type Workshop } from '../../engine/shop.ts';
import { pairUp, type Count } from '../../engine/twins.ts';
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
  /** how many of each machine; one where it is not said */
  count?: Record<string, number>;
  /** share of the week they could take on more work */
  free?: number;
  /** rupees */
  owes: { who: string; amount: number }[];
  owed: { who: string; amount: number }[];
  /** people and sales, each time they were asked */
  counts?: Count[];
  /** the day they joined, and the similar workshop they are compared with */
  joined?: string;
  twin?: string;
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
/** The workshop of whoever holds the phone. */
export interface Mine {
  name: string;
  machines: Record<string, number>;
  workers: number;
  cash: number;
  free: number;
  theirs: boolean;
  /** prices the owner has asked buyers for, by item */
  prices: Record<string, number>;
  /** questions already answered */
  asked: string[];
}
/** Something not in the list, described by hand. */
export interface Custom {
  kg: number;
  material: string;
  bought: number;
  steps: { id: string; minutes: number }[];
}
export interface Order {
  /** an item from the list, or 'other' */
  item: string;
  /** the tender or message it came from */
  text: string;
  custom: Custom;
  what: string;
  pieces: number;
  lot: number;
  rate: number;
  due: string;
  lots: Lot[];
}
export interface Kit {
  mine: Mine;
  lang: number;
  district: string;
  visits: Visit[];
  tests: Test[];
  order: Order;
}

const KEY = 'forge-field-kit';
export const blank: Kit = {
  lang: 0, district: 'howrah', visits: [], tests: [],
  mine: { name: '', machines: {}, workers: 3, cash: 50_000, free: 0.5, theirs: false, prices: {}, asked: [] },
  order: { item: '', text: '', custom: { kg: 1, material: 'ms', bought: 0, steps: [] }, what: '', pieces: 200, lot: 20, rate: 0, due: '', lots: [] },
};
const whole = (k: Partial<Kit>): Kit => ({ ...blank, ...k, mine: { ...blank.mine, ...k.mine }, order: { ...blank.order, ...k.order } });
function load(): Kit {
  try {
    return whole(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
  } catch {
    return blank;
  }
}
const was = load();
export const lang = signal(was.lang), place = signal(was.district), visits = signal(was.visits), tests = signal(was.tests), order = signal(was.order), mine = signal(was.mine);
/** Set when the browser refuses to keep anything, as in private windows. */
export const lost = signal(false);
const all = (): Kit => ({ mine: mine.value, lang: lang.value, district: place.value, visits: visits.value, tests: tests.value, order: order.value });
/** True while the walkthrough shows made-up records. Nothing is saved then, and the real ones come back after. */
export const demo = signal(false);
let real: Kit | undefined;
const put = (k: Kit) => batch(() => {
  [place.value, visits.value, tests.value, order.value, mine.value] = [k.district, k.visits, k.tests, k.order, k.mine];
});
export function pretend(k: Partial<Kit>) {
  if (!demo.value) real = all();
  demo.value = true;
  put(whole(k));
}
export function endPretend() {
  if (!demo.value) return;
  put(real!);
  demo.value = false;
}
effect(() => {
  const text = JSON.stringify(all());
  if (demo.value) return;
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
/** Change the visits. Whoever has joined gets a similar workshop to be compared with. */
export const keep = (vs: Visit[]) => (visits.value = pairUp(vs));
export const names = computed(() => [...new Set([mine.value.name, ...visits.value.flatMap((v) => [v.name, ...[...v.owes, ...v.owed].map((x) => x.who)]), ...tests.value.map((x) => x.shop)])].filter(Boolean).sort());

const surveys = computed((): Survey[] => [...Map.groupBy(here.value.filter((v) => v.type), (v) => v.type)].map(([type, vs]) => {
  const found: Record<string, number> = {};
  for (const v of vs) for (const c of v.caps) found[c] = (found[c] ?? 0) + 1;
  return { type, visited: vs.length, found };
}));
/** What the district probably has, now that some doors have been knocked on. */
export const chance = computed(() => believe(world, world.district(place.value), surveys.value));

/** The chance each skill can be hired here, by capability. */
export const near = computed(() => hireable(world, chance.value));
const counts = (m: Record<string, number>) => new Map(Object.entries(m).filter(([id, n]) => n > 0 && world.capIds.has(id)).map(([id, n]): [number, number] => [world.cap(id).index, n]));
export const workshop = computed((): Workshop => ({ ...mine.value, machines: counts(mine.value.machines) }));
/** Everyone who could take a share of an order: your own workshop and those you have visited. */
export const makers = computed((): Maker[] => [
  ...(workshop.value.machines.size ? [{ name: mine.value.name || t('My workshop', 'मेरा कारख़ाना', 'আমার কারখানা'), machines: workshop.value.machines, free: mine.value.free }] : []),
  ...here.value.filter((v) => v.caps.length && !(workshop.value.machines.size && v.name === mine.value.name)).map((v) => ({ name: v.name, phone: v.phone, machines: counts(Object.fromEntries(v.caps.map((c) => [c, v.count?.[c] ?? 1]))), free: v.free ?? 0.4 })),
]);

export const bills = computed(() => agree(here.value.flatMap((v): Claim[] => [
  ...v.owes.map((x) => ({ from: v.name, to: x.who, amount: x.amount, by: 'debtor' as const })),
  ...v.owed.map((x) => ({ from: x.who, to: v.name, amount: x.amount, by: 'creditor' as const })),
])));

/** The day so many days from now, as a date field wants it. */
export const inDays = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA');
export const daysTo = (d: string) => Math.round((new Date(`${d}T12:00`).getTime() - new Date(`${today()}T12:00`).getTime()) / 864e5);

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
    const isDay = (x: unknown) => text2(x) && /^\d{4}-\d\d-\d\d$/.test(x as string), some = (n: unknown) => Number.isFinite(n) && (n as number) >= 0;
    const counted = (v: Visit) => (v.counts ?? []).every((c) => isDay(c.date) && some(c.people) && (c.sales === undefined || some(c.sales))) && (v.joined === undefined || isDay(v.joined)) && (v.twin === undefined || text2(v.twin));
    const debt = (x: { who: unknown; amount: unknown }) => text2(x?.who) && Number.isFinite(x.amount);
    const vs = k.visits ?? [], ts = k.tests ?? [];
    if (!k.visits && !k.tests) return null;
    if (!vs.every((v) => text2(v.id) && text2(v.name) && text2(v.type) && world.districts.some((d) => d.id === v.district) && v.caps.every((c) => world.caps.some((x) => x.id === c)) && v.owes.every(debt) && v.owed.every(debt) && counted(v))) return null;
    if (!ts.every((x) => text2(x.id) && text2(x.shop) && ['T1', 'M1', 'S1'].includes(x.coupon) && x.readings.every((r) => Number.isFinite(r.size) && Number.isFinite(r.got) && r.gauge in GAUGES))) return null;
    const newV = vs.filter((v) => !visits.value.some((o) => o.id === v.id)), newT = ts.filter((x) => !tests.value.some((o) => o.id === x.id));
    // On a new phone the file is this person's own copy, so their workshop and order come back too.
    if (!Object.keys(mine.value.machines).length && !visits.value.length && k.mine && typeof k.mine.machines === 'object') {
      const w = whole(k), good = Object.entries(w.mine.machines).every(([c, n]) => world.capIds.has(c) && Number.isFinite(n)) && Array.isArray(w.order.lots) && Array.isArray(w.order.custom.steps);
      if (good) [mine.value, order.value] = [w.mine, w.order];
    }
    // The same workshop on two phones: put its counts together.
    let more = 0;
    const both = visits.value.map((o) => {
      const v = vs.find((x) => x.id === o.id), extra = (v?.counts ?? []).filter((c) => !o.counts?.some((x) => x.date === c.date));
      if (!v || (!extra.length && (o.joined || !v.joined))) return o;
      more++;
      return { ...o, counts: [...(o.counts ?? []), ...extra].sort((a, b) => (a.date < b.date ? -1 : 1)), joined: o.joined ?? v.joined, twin: o.twin ?? v.twin };
    });
    keep([...both, ...newV]);
    tests.value = [...tests.value, ...newT];
    return newV.length + newT.length + more;
  } catch {
    return null;
  }
}
