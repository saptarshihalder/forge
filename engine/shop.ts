// "These are my machines, my people and my money. What should I make?"
//
// For every thing on the list: do the steps you can, send out the rest or buy the machine, and
// make as many as machines, people, orders and cash allow. Cash usually runs out first, because
// steel is paid for today and the customer pays in six weeks. Every uncertain number is drawn a
// few hundred times, so the answer is a range and a risk, not a promise.

import { rng, quantile, type Rng } from './num.ts';
import type { World } from './world.ts';

export interface Item {
  id: string;
  name: { en: string; hi: string; bn: string };
  buyers: { en: string; hi: string; bn: string };
  /** rupees a piece, before GST: low, likely, high */
  price: Range;
  kg: number;
  material: string;
  /** rupees of bought-in parts a piece */
  bought: number;
  steps: { cap: number; minutes: number }[];
  /** jigs, dies and samples before the first sale, rupees */
  tooling: number;
  /** pieces a new supplier might sell in a month */
  month: Range;
  /** days until this kind of customer usually pays */
  pays: number;
  words: string[];
}
export type Range = [low: number, likely: number, high: number];
/** Rupees an hour: what others charge for a machine with its operator, and what running your own costs without one. */
export interface Rate {
  jobwork: number;
  running: number;
  /** a small or used machine, rupees; missing when there is no small version */
  small?: number;
}
export interface Book {
  items: Item[];
  rates: (Rate | undefined)[];
  materials: Map<string, { name: { en: string; hi: string; bn: string }; rs: number }>;
}

const rows = (text: string) => {
  const [head, ...rest] = text.trimEnd().split('\n').map((l) => l.replace(/\r$/, '').split('\t'));
  return rest.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
};
export function buildBook(world: World, src: { items: string; rates: string; materials: string }): Book {
  const rates: Book['rates'] = world.caps.map(() => undefined);
  for (const r of rows(src.rates)) rates[world.cap(r.id).index] = { jobwork: +r.jobwork_rs_hour, running: +r.running_rs_hour, small: r.small_rs ? +r.small_rs : undefined };
  const materials = new Map(rows(src.materials).map((r) => [r.id, { name: { en: r.name_en, hi: r.name_hi, bn: r.name_bn }, rs: +r.rs_kg }]));
  const items = rows(src.items).map((r): Item => {
    const steps = r.steps.split(',').map((s) => ({ cap: world.cap(s.split(':')[0]).index, minutes: +s.split(':')[1] }));
    if (!materials.has(r.material)) throw new Error(`${r.id}: unknown material "${r.material}"`);
    for (const s of steps) if (!rates[s.cap]) throw new Error(`${r.id}: no hourly rate for "${world.caps[s.cap].id}"`);
    return {
      id: r.id, name: { en: r.name_en, hi: r.name_hi, bn: r.name_bn }, buyers: { en: r.buyers, hi: r.buyers_hi, bn: r.buyers_bn }, price: [+r.price_low, +r.price, +r.price_high],
      kg: +r.kg, material: r.material, bought: +r.bought_rs, steps, tooling: +r.tooling_rs, month: [+r.month_low, +r.month, +r.month_high], pays: +r.pays_days, words: r.words.split(','),
    };
  });
  return { items, rates, materials };
}

export interface Workshop {
  /** machines by capability index */
  machines: ReadonlyMap<number, number>;
  workers: number;
  /** rupees that can be put in now */
  cash: number;
  /** share of the week machines and people stand idle */
  free: number;
  /** the buyer supplies the material and pays for the work only */
  theirs?: boolean;
  /** the owner's own price per item, which replaces our guess */
  prices?: Record<string, number>;
}

export const ASSUME = {
  /** hours a month at one shift */
  hours: 200,
  /** rupees an hour for a skilled worker */
  wage: 85,
  /** rent, light, phone, accounts: share of sales, and a floor in rupees a month */
  overhead: 0.07,
  floor: 500,
  delivery: 0.02,
  /** days from buying steel to sending the bill */
  making: 12,
  /** customers pay this many times sooner or later than usual */
  pays: [0.5, 1, 2.4] as Range,
  reject: [0.02, 0.04, 0.12] as Range,
  /** first months run slower */
  ramp: [0.25, 0.5, 0.75],
  /** how far our prices, times and job-work charges could be out */
  steel: [0.9, 1, 1.2] as Range,
  minutes: [0.8, 1, 1.6] as Range,
  charges: [0.85, 1.05, 1.4] as Range,
};

interface Draw {
  price: number;
  steel: number;
  minutes: number;
  charges: number;
  reject: number;
  pays: number;
  month: number;
}
const likely = (it: Item, own?: number): Draw => ({ price: own ?? it.price[1], steel: 1, minutes: 1, charges: ASSUME.charges[1], reject: ASSUME.reject[1], pays: it.pays, month: it.month[1] });
function triangle(r: Rng, [a, m, b]: Range): number {
  const u = r(), c = (m - a) / (b - a);
  return u < c ? a + Math.sqrt(u * (b - a) * (m - a)) : b - Math.sqrt((1 - u) * (b - a) * (b - m));
}

export type Limit = 'money' | 'machines' | 'people' | 'orders';
export interface Month {
  pieces: number;
  profit: number;
  wages: number;
  sales: number;
  /** hours of your own machines */
  hours: number;
  /** rupees tied up in stock and unpaid bills */
  tied: number;
  limit: Limit;
  /** rupees for one piece sold */
  each: { price: number; material: number; sent: number; wages: number; running: number; over: number };
}

/** Minutes and rupees already promised to other products. */
export interface Taken {
  machines: Map<number, number>;
  people: number;
  cash: number;
}

/** One settled month of making this item. `own` says which steps are done in-house. */
function month(book: Book, it: Item, w: Workshop, own: boolean[], buys: readonly number[], cash: number, d: Draw, taken?: Taken): Month {
  const hours = ASSUME.hours * w.free;
  let mine = 0, running = 0, sent = 0, machines = Infinity;
  it.steps.forEach((s, i) => {
    const min = s.minutes * d.minutes, r = book.rates[s.cap]!;
    if (!own[i]) return void (sent += (min / 60) * r.jobwork * d.charges);
    mine += min;
    running += (min / 60) * r.running;
    const have = w.machines.get(s.cap) ?? 0, open = (have * hours + (buys.includes(s.cap) && !have ? ASSUME.hours : 0)) * 60 - (taken?.machines.get(s.cap) ?? 0);
    machines = Math.min(machines, Math.max(0, open) / min);
  });
  const steel = it.kg * book.materials.get(it.material)!.rs, made = 1 / (1 - d.reject);
  // When the buyer sends the steel they pay for the work alone, and charge for what is spoiled.
  const stuff = steel * d.steel + it.bought, share = 1 - (steel + it.bought) / it.price[1];
  const material = w.theirs ? stuff * (made - 1) : stuff * made, price = w.theirs ? d.price * share : d.price;
  const wages = (mine / 60) * ASSUME.wage * made, spent = material + sent * made + wages + running * made;
  const people = mine ? Math.max(0, w.workers * hours * 60 - (taken?.people ?? 0)) / (mine * made) : Infinity, money = Math.max(0, cash - (taken?.cash ?? 0)) / ((spent * (ASSUME.making + d.pays)) / 30);
  const pieces = Math.max(0, Math.min(d.month, machines / made, people, money));
  const limit: Limit = pieces === money ? 'money' : pieces === d.month ? 'orders' : pieces === people ? 'people' : 'machines';
  const sales = pieces * price, over = Math.max(ASSUME.floor, sales * ASSUME.overhead);
  const each = { price, material, sent: sent * made, wages, running: running * made, over: pieces ? over / pieces + price * ASSUME.delivery : 0 };
  return { pieces, sales, each, wages: pieces * wages, hours: (pieces * made * mine) / 60, tied: (pieces * spent * (ASSUME.making + d.pays)) / 30, limit, profit: sales * (1 - ASSUME.delivery) - pieces * spent - over };
}
/** A settled month at our likely figures, sending out whatever the workshop cannot do. */
export const likelyMonth = (book: Book, it: Item, w: Workshop, cash: number, taken?: Taken) => month(book, it, w, it.steps.map((s) => !!w.machines.get(s.cap)), [], cash, likely(it, w.prices?.[it.id]), taken);

/** The best few products to run side by side, sharing people, machines and money. Picked one at a time. */
export function mix(world: World, book: Book, w: Workshop, near: ArrayLike<number>, lines: number, first?: Item): { items: Item[]; profit: number } {
  const taken: Taken = { machines: new Map(), people: 0, cash: 0 }, items: Item[] = [];
  let profit = 0;
  while (items.length < lines) {
    let win: { it: Item; m: Month } | undefined;
    for (const it of items.length || !first ? book.items : [first]) {
      if (items.includes(it) || it.steps.every((s) => !w.machines.get(s.cap)) || it.steps.some((s) => !w.machines.get(s.cap) && near[s.cap] < 0.5)) continue;
      const m = likelyMonth(book, it, w, w.cash, taken);
      if (m.profit > (win?.m.profit ?? 0)) win = { it, m };
    }
    if (!win) break;
    items.push(win.it);
    profit += win.m.profit;
    taken.cash += win.m.tied;
    taken.people += win.m.hours * 60;
    for (const s of win.it.steps) if (w.machines.get(s.cap)) taken.machines.set(s.cap, (taken.machines.get(s.cap) ?? 0) + s.minutes * win.m.pieces * (1 + ASSUME.reject[1]));
  }
  return { items, profit };
}
const slow = ASSUME.ramp.reduce((a, x) => a + x, 0) + 12 - ASSUME.ramp.length;

export interface Choice {
  item: Item;
  /** steps sent to other workshops, and machines to buy */
  out: number[];
  buys: number[];
  /** rupees before the first sale: tooling and machines */
  setUp: number;
  /** likely month once running */
  now: Month;
  /** rupees a month: one in ten worse, middle, one in ten better */
  profit: Range;
  /** share of trials where the first year pays back everything put in */
  ahead: number;
  /** months of likely profit to earn back the set-up; Infinity if never */
  payback: number;
  /** chance that everyone needed is actually nearby */
  nearby: number;
  /** average first-year gain after set-up, allowing for `nearby` */
  worth: number;
  trials: { price: Float64Array; month: Float64Array; minutes: Float64Array; year: Float64Array };
}

export const TRIALS = 400;

/** Best way to make one item, or undefined if it cannot be done with this money. */
export function choose(world: World, book: Book, it: Item, w: Workshop, near: ArrayLike<number>, seed = 'forge'): Choice | undefined {
  const caps = [...new Set(it.steps.map((s) => s.cap))], missing = caps.filter((c) => !w.machines.get(c)), own = w.prices?.[it.id];
  let best: { buys: number[]; out: number[]; setUp: number; score: number; nearby: number } | undefined;
  for (let m = 0; m < 1 << missing.length; m++) {
    const buys = missing.filter((_, i) => m & (1 << i)), out = missing.filter((_, i) => !(m & (1 << i)));
    if (buys.some((c) => book.rates[c]!.small === undefined) || out.length === caps.length) continue;
    const setUp = it.tooling + buys.reduce((a, c) => a + book.rates[c]!.small!, 0), nearby = out.reduce((a, c) => a * near[c], 1);
    if (setUp >= w.cash * 0.9 || nearby < 0.25) continue;
    const a = month(book, it, w, it.steps.map((s) => !out.includes(s.cap)), buys, w.cash - setUp, likely(it, own)), score = (a.profit * slow - setUp) * nearby;
    if (a.profit > 0 && (!best || score > best.score)) best = { buys, out, setUp, score, nearby };
  }
  if (!best) return;
  const { buys, out, setUp, nearby } = best, mine = it.steps.map((s) => !out.includes(s.cap));
  const r = rng(`${seed}/${it.id}`), z = () => new Float64Array(TRIALS), trials = { price: z(), month: z(), minutes: z(), year: z() }, profits = z();
  let ahead = 0, sum = 0;
  for (let n = 0; n < TRIALS; n++) {
    const guess = triangle(r, it.price);
    const d: Draw = {
      price: own === undefined ? guess : own * (0.97 + 0.06 * ((guess - it.price[0]) / (it.price[2] - it.price[0]))), steel: triangle(r, ASSUME.steel), minutes: triangle(r, ASSUME.minutes),
      charges: triangle(r, ASSUME.charges), reject: triangle(r, ASSUME.reject), pays: it.pays * triangle(r, ASSUME.pays), month: triangle(r, it.month),
    };
    const x = month(book, it, w, mine, buys, w.cash - setUp, d), year = x.profit * slow - setUp;
    [trials.price[n], trials.month[n], trials.minutes[n], trials.year[n], profits[n]] = [d.price, d.month, d.minutes, year, x.profit];
    if (year > 0) ahead++;
    sum += year;
  }
  const now = month(book, it, w, mine, buys, w.cash - setUp, likely(it, own)), sorted = [...profits].sort((a, b) => a - b);
  return {
    item: it, out, buys, setUp, now, nearby, trials, profit: [quantile(sorted, 0.1), quantile(sorted, 0.5), quantile(sorted, 0.9)],
    ahead: ahead / TRIALS, payback: now.profit > 0 ? setUp / now.profit : Infinity, worth: (sum / TRIALS) * nearby,
  };
}

/** Chance each skill can be hired nearby: what the district probably has, or a lab or college that takes jobs. */
export const hireable = (world: World, q: ArrayLike<number>) => Float64Array.from(world.caps, (c) => Math.max(q[c.index], c.borrow === undefined ? 0 : 0.9));

/** Everything this workshop could make, best first. `near` is the chance each skill can be hired in the district. */
export function whatToMake(world: World, book: Book, w: Workshop, near: ArrayLike<number>): Choice[] {
  return book.items.map((it) => choose(world, book, it, w, near)).filter((c) => c !== undefined).filter((c) => c.worth > 0).sort((a, b) => b.worth - a.worth);
}

/** What an hour of these machines earns as plain job work, after wages, running and overheads. The yardstick for any product. */
export function jobWork(book: Book, w: Workshop): number {
  const own = [...w.machines].filter(([, n]) => n > 0).map(([c, n]) => ({ n, gain: (book.rates[c]?.jobwork ?? 0) * (1 - ASSUME.overhead) - (book.rates[c]?.running ?? 0) - ASSUME.wage }));
  const all = own.reduce((a, m) => a + m.n, 0);
  return all ? own.reduce((a, m) => a + m.n * m.gain, 0) / all : 0;
}

export type Question = 'price' | 'month' | 'minutes';
export interface Ask {
  item: Item;
  about: Question;
  /** rupees a year a perfect answer would be worth */
  worth: number;
  /** the answer at which the choice flips, in the units of the question */
  flip?: number;
  /** what to do if it flips */
  instead?: Item;
}
/** Rupees of time and travel to find out. */
export const COST_TO_ASK: Record<Question, number> = { price: 200, month: 300, minutes: 1500 };

/**
 * Which unanswered question is worth most? Suppose we knew the answer: how much better would the
 * best choice be on average? Divide by what it costs to ask. (Expected value of partial perfect
 * information, by sorting the trials on the unknown and averaging in twenty groups.)
 */
export function askFirst(choices: Choice[], known: ReadonlySet<string> = new Set()): Ask[] {
  if (!choices.length) return [];
  const mean = choices.map((c) => c.worth), top = mean[0], out: Ask[] = [];
  choices.slice(0, 6).forEach((c, i) => {
    const rival = Math.max(0, ...mean.filter((_, j) => j !== i)), other = choices.find((_, j) => j !== i);
    for (const about of ['price', 'month', 'minutes'] as const) {
      if (known.has(`${c.item.id}/${about}`)) continue;
      const x = c.trials[about], order = [...x.keys()].sort((a, b) => x[a] - x[b]), size = TRIALS / 20;
      let sum = 0, flip: number | undefined, last: boolean | undefined;
      for (let g = 0; g < 20; g++) {
        const ks = order.slice(g * size, (g + 1) * size), e = (ks.reduce((a, k) => a + c.trials.year[k], 0) / size) * c.nearby;
        sum += Math.max(e, rival);
        const wins = e >= rival;
        if (last !== undefined && wins !== last && flip === undefined) flip = x[ks[0]];
        last = wins;
      }
      const worth = sum / 20 - Math.max(top, 0);
      if (worth > 0 && flip !== undefined) out.push({ item: c.item, about, worth, flip, instead: i === 0 ? other?.item : undefined });
    }
  });
  return out.sort((a, b) => b.worth / COST_TO_ASK[b.about] - a.worth / COST_TO_ASK[a.about]);
}
