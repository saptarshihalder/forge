import assert from 'node:assert/strict';
import { test } from 'node:test';
import { believe } from '../engine/belief.ts';
import { grow } from '../engine/grow.ts';
import { planJob, within, type Maker } from '../engine/job.ts';
import { loadBook, loadWorld } from '../engine/load.ts';
import { returns, SCENARIOS } from '../engine/returns.ts';
import { ASSUME, askFirst, choose, hireable, jobWork, likelyMonth, mix, whatToMake, type Workshop } from '../engine/shop.ts';
import { readTender } from '../engine/tender.ts';

const world = loadWorld(), book = loadBook(world), near = hireable(world, believe(world, world.district('howrah')));
const shop = (m: Record<string, number>, more: Partial<Workshop> = {}): Workshop => ({ machines: new Map(Object.entries(m).map(([k, n]) => [world.cap(k).index, n])), workers: 8, cash: 50_000, free: 0.5, ...more });
const sample = shop({ turn: 3, weld: 2, stamp: 1, drill: 1 }), item = (id: string) => book.items.find((i) => i.id === id)!;

test('every item is priced sensibly: a shop that sends every step out keeps a little, never a fortune', () => {
  assert.ok(book.items.length >= 50);
  for (const it of book.items) {
    const steel = it.kg * book.materials.get(it.material)!.rs + it.bought, work = it.steps.reduce((a, s) => a + (s.minutes / 60) * book.rates[s.cap]!.jobwork, 0), keep = 1 - (steel + work) / it.price[1];
    assert.ok(keep > 0.08 && keep < 0.3, `${it.id} keeps ${keep.toFixed(2)}`);
    assert.ok(it.price[0] < it.price[1] && it.price[1] < it.price[2] && it.month[0] < it.month[1] && it.month[1] < it.month[2], it.id);
    assert.ok(it.name.hi && it.name.bn && it.words[0], it.id);
  }
});

test('the money adds up for one month', () => {
  const it = item('flange'), w = shop({ turn: 9, drill: 9 }, { cash: 1e7, workers: 50 }), m = likelyMonth(book, it, w, w.cash), made = 1 / (1 - ASSUME.reject[1]);
  const spent = (3.9 * 64 + (9 / 60) * (40 + ASSUME.wage) + (6 / 60) * (20 + ASSUME.wage)) * made, sales = it.month[1] * it.price[1];
  assert.equal(m.limit, 'orders');
  assert.ok(Math.abs(m.profit - (sales * (1 - ASSUME.delivery - ASSUME.overhead) - it.month[1] * spent)) < 0.01);
});

test('money, machines, people and orders each hold a shop back when they are what is short', () => {
  const it = item('flange'), limit = (w: Workshop) => likelyMonth(book, it, w, w.cash).limit, rich = { cash: 1e7, workers: 50 };
  assert.equal(limit(shop({ turn: 5, drill: 5 }, { ...rich, cash: 5000 })), 'money');
  assert.equal(limit(shop({ turn: 5, drill: 5 }, { ...rich, workers: 0.1 })), 'people');
  assert.equal(limit(shop({ turn: 1, drill: 5 }, { ...rich, free: 0.05 })), 'machines');
  assert.equal(limit(shop({ turn: 5, drill: 5 }, rich)), 'orders');
});

test('the example shop gets honest answers', () => {
  const list = whatToMake(world, book, sample, near);
  assert.ok(list.length > 10);
  for (const c of list) {
    assert.ok(c.setUp < sample.cash && c.profit[0] <= c.profit[1] && c.profit[1] <= c.profit[2] && c.ahead >= 0 && c.ahead <= 1, c.item.id);
    assert.ok(c.now.tied <= sample.cash - c.setUp + 1, 'never ties up more than there is');
    assert.ok([...c.out, ...c.buys].every((k) => !sample.machines.get(k)));
  }
  assert.deepEqual(whatToMake(world, book, sample, near).map((c) => c.worth), list.map((c) => c.worth), 'same question, same answer');
  const theirs = whatToMake(world, book, { ...sample, theirs: true }, near);
  assert.ok(theirs[0].now.profit > 2 * list[0].now.profit, 'steel from the buyer frees the money');
  assert.ok(jobWork(book, sample) > 0);
});

test("the owner's own price beats our guess", () => {
  const it = item('hitch'), low = choose(world, book, it, { ...sample, prices: { hitch: 200 } }, near), high = choose(world, book, it, { ...sample, prices: { hitch: 500 } }, near)!;
  assert.equal(low, undefined);
  assert.ok(high.ahead > 0.95);
});

test('a question is worth asking only if the answer could change the choice', () => {
  const list = whatToMake(world, book, sample, near), asks = askFirst(list);
  assert.ok(asks.length > 0);
  for (const a of asks) assert.ok(a.worth > 0 && a.flip !== undefined);
  const first = asks[0], after = askFirst(list, new Set([`${first.item.id}/${first.about}`]));
  assert.ok(!after.some((a) => a.item === first.item && a.about === first.about));
  assert.deepEqual(askFirst([]), []);
});

test('products side by side share people, machines and money', () => {
  const one = mix(world, book, sample, near, 1), three = mix(world, book, sample, near, 3);
  assert.ok(three.profit >= one.profit && new Set(three.items).size === three.items.length);
  const sum = three.items.reduce((a, it) => a + likelyMonth(book, it, sample, sample.cash).profit, 0);
  assert.ok(three.profit <= sum + 1e-6, 'sharing never beats having everything to yourself');
});

test('growth climbs, takes time, and pays for each step out of what came before', () => {
  for (const w of [sample, { ...sample, theirs: true }, shop({ weld: 1 }, { workers: 2, cash: 20_000, free: 0.8 })]) {
    const first = whatToMake(world, book, w, near)[0], path = grow(world, book, w, near, first);
    assert.equal(path[0].at, 0);
    path.slice(1).forEach((s, i) => {
      const was = path[i];
      assert.ok(s.profit > was.profit && s.at >= was.at + 2 - 1e-9 && s.at <= 36);
      assert.ok(s.cost <= 0.6 * was.profit * (s.at - was.at) + 1e-6, 'paid for from savings');
    });
  }
});

test('reads quantity, item, delivery time and closing date from a tender', () => {
  const a = readTender('Bid End Date/Time 14-01-2027 15:00:00. Item Category: Tree Guard (V2) (Q3). Total Quantity 450. Delivery Days: within 45 days. EMD Amount 25,000', book.items);
  assert.deepEqual([a.items[0].id, a.pieces, a.days, a.closes, a.deposit], ['tree-guard', 450, 45, '2027-01-14', 25000]);
  const b = readTender('Need 2,000 nos steel mounting brackets in 6 weeks', book.items);
  assert.deepEqual([b.items[0].id, b.pieces, b.days], ['bracket', 2000, 42]);
  const c = readTender('हमें ५० स्कूल डेस्क-बेंच चाहिए, 30 दिन में', book.items);
  assert.deepEqual([c.items[0].id, c.days], ['desk', 30]);
  assert.deepEqual(readTender('hello', book.items).items, []);
  assert.equal(readTender('Supply of dual desk 1200 mm long, qty: 60 nos', book.items).pieces, 60);
});

test('an order is shared out completely, and more shops finish sooner', () => {
  const it = item('bracket'), a: Maker = { name: 'A', machines: shop({ shear: 1, drill: 1, weld: 2 }).machines, free: 0.5 }, b: Maker = { name: 'B', machines: shop({ weld: 1, powder: 1, drill: 1 }).machines, free: 0.5 };
  const one = planJob(book, it, 2000, 50, [a]), two = planJob(book, it, 2000, 50, [a, b]);
  assert.deepEqual(one.missing, [world.cap('powder').index]);
  assert.deepEqual(two.missing, []);
  for (const s of two.steps) assert.equal(s.who.reduce((x, y) => x + y.pieces, 0), 2000);
  const weld = (j: typeof one) => j.steps.find((s) => s.cap === world.cap('weld').index)!.days;
  assert.ok(weld(two) < weld(one) && two.days[0] <= two.days[1]);
  assert.ok(Math.abs(two.total - Object.values(two.cost).reduce((x, y) => x + y, 0)) < 1e-6 && two.quote * 2000 > two.total);
  const n = within(book, it, 30, 50, [a, b], 2000);
  assert.ok(planJob(book, it, n, 50, [a, b]).days[1] <= 30 && planJob(book, it, n + 1, 50, [a, b]).days[1] > 30);
});

test('returns count the whole bill, and better luck never looks worse', () => {
  const [low, likely, high] = SCENARIOS.map((s) => returns(100_000, 800, s));
  assert.ok(low.npv < likely.npv && likely.npv < high.npv && low.fresh < likely.fresh && likely.fresh < high.fresh);
  for (const r of [low, likely, high]) assert.ok(Math.abs(r.wages + r.surplus - r.added) < 1e-6 && r.plant + r.stock > r.key && r.fresh < r.added);
  assert.ok(returns(1000, 5000, SCENARIOS[1]).npv < 0, 'a dear key to a small room is a loss');
});
