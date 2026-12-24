import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rng } from '../engine/num.ts';
import { addDays, compare, critical, enough, gap, pairs, pairUp, spread, type Shop } from '../engine/twins.ts';

const D = '2027-01-10', at = (n: number) => addDays(D, n);
const shop = (id: string, people: number, more: Partial<Shop> = {}): Shop => ({ id, type: 'fab', district: 'howrah', counts: [{ date: D, people }], ...more });
const again = (s: Shop, n: number, people: number, sales?: number): Shop => ({ ...s, counts: [...s.counts!, { date: at(n), people, sales }] });
const twin = (shops: Shop[], id: string) => pairUp(shops).find((s) => s.id === id)!.twin;

test('a twin does the same work, nearby, is about the same size, and was counted about the same time', () => {
  const a = shop('a', 10, { joined: D });
  assert.equal(twin([a, shop('b', 19), shop('c', 11), shop('d', 6)], 'a'), 'c');
  for (const wrong of [shop('b', 21), shop('b', 4), shop('b', 10, { type: 'pumps' }), shop('b', 10, { district: 'bhopal' }), shop('b', 10, { joined: at(30) }), shop('b', 10, { counts: [{ date: at(46), people: 10 }] }), shop('b', 10, { counts: [] })])
    assert.equal(twin([a, wrong], 'a'), undefined, JSON.stringify(wrong));
  assert.equal(twin([shop('a', 10, { joined: D, counts: [{ date: at(5), people: 10 }] }), shop('b', 10)], 'a'), undefined, 'not counted before joining');
});

test('a twin is kept, whatever happens later, and serves one workshop only', () => {
  const first = pairUp([shop('a', 10, { joined: D }), shop('b', 12), shop('c', 20)]);
  assert.equal(first[0].twin, 'b');
  const later = [again(first[0], 95, 14), again(first[1], 96, 30), first[2], shop('d', 10)];
  assert.equal(pairUp(later)[0].twin, 'b');
  const two = pairUp([...first, shop('e', 11, { joined: at(1) })]);
  assert.deepEqual([two[0].twin, two[3].twin], ['b', 'c']);
  // Two phones merged, both claiming b: the earlier keeps it and the other finds its own.
  assert.deepEqual(pairUp(two.map((s) => (s.joined ? { ...s, twin: 'b' } : s))).map((s) => s.twin), ['b', undefined, undefined, 'c']);
  assert.equal(pairUp(first.filter((s) => s.id !== 'b'))[0].twin, 'c', 'a deleted twin is replaced');
  assert.equal(pairUp([{ ...first[0], joined: undefined }, first[1]])[0].twin, undefined, 'undone');
});

test('a twin may join once both are counted, and the pair still stands', () => {
  const a = again(shop('a', 10, { joined: D }), 92, 12), b = again(shop('b', 10), 91, 10);
  const [p] = pairs(pairUp([a, { ...b, joined: at(91) }]), at(200));
  assert.deepEqual([p.state, p.twin?.id, Math.round(gap(p, 'people')!)], ['done', 'b', 20]);
  assert.equal(pairs(pairUp([a, { ...b, joined: at(60) }]), at(40))[0].state, 'alone');
});

test('a pair waits, falls due, is done, or is missed', () => {
  const a = shop('a', 10, { joined: D }), b = shop('b', 10), state = (s: Shop[], n: number) => pairs(pairUp(s), at(n))[0].state;
  assert.equal(state([a, b], 89), 'waiting');
  assert.equal(state([a, b], 90), 'due');
  assert.equal(state([again(a, 80, 12), again(b, 80, 12)], 95), 'due', 'counted too soon');
  assert.equal(state([again(a, 90, 12), b], 135), 'due');
  assert.equal(state([again(a, 90, 12), b], 136), 'missed');
  assert.equal(state([again(a, 90, 12), again(b, 130, 12)], 140), 'done');
  assert.equal(state([a, again(b, 90, 12)], 300), 'due', 'the one that joined can still be counted, if the twin is counted again');
  assert.equal(state([{ ...a, counts: [] }, b], 95), 'uncounted');
  assert.deepEqual([state([a], 45), state([a], 46)], ['alone', 'missed'], 'too late to find a twin');
});

test('the first count after the wait is the one used, and a closed workshop counts as none left', () => {
  const [p] = pairs(pairUp([again(again(shop('a', 10, { joined: D }), 90, 11), 120, 30), again(shop('b', 10), 90, 0)]), at(130));
  assert.equal(Math.round(gap(p, 'people')!), 110);
  assert.equal(gap(p, 'sales'), null, 'nobody told us their sales');
});

test('ranges match brute force over every way the signs could fall', () => {
  for (let n = 1; n <= 12; n++) {
    const sums = Array.from({ length: 2 ** n }, (_, bits) => Array.from({ length: n }, (_, r) => ((bits >> r) & 1) * (r + 1)).reduce((a, b) => a + b, 0));
    let k = -1;
    while (sums.filter((s) => s <= k + 1).length / sums.length <= 0.05) k++;
    assert.equal(critical(n), k, `${n} pairs`);
  }
  // Printed tables: Wilcoxon signed rank, one tail 0.05.
  assert.deepEqual([4, 5, 10, 20, 30].map(critical), [-1, 0, 10, 60, 151]);
});

test('a few pairs give no range, and one runaway cannot carry the answer', () => {
  assert.equal(compare([5, 9, 12, 20]).range, null);
  assert.deepEqual(compare([5, 9, 12, 20, 40]).range, [5, 40]);
  const calm = compare([0, 0, 5, -5, 10, -10, 0, 0, 0]), wild = compare([0, 0, 5, -5, 900, -10, 0, 0, 0]);
  assert.ok(wild.range![0] < 0 && wild.typical < 10 && Math.abs(calm.typical) < 1e-9);
  assert.deepEqual([calm.better, calm.same, calm.pairs], [2, 5, 9]);
});

/** Small workshops counted twice, where joining truly adds nothing to anyone's odds. */
const small = (r: () => number, n: number, lift = 0) => Array.from({ length: n }, () => {
  const start = 2 + Math.floor(r() * 12), end = (k: number) => Array.from({ length: start }, () => (r() < 0.12 ? 0 : 1) + (r() < 0.12 + k ? 1 : 0)).reduce((a: number, b) => a + b, 0) * (r() < 0.05 ? 0 : 1);
  return (100 * (end(lift) - end(0))) / start;
});
test('where joining does nothing, it says otherwise no more than one time in ten', () => {
  const r = rng('nothing happens');
  for (const n of [5, 8, 15, 30]) {
    let wrong = 0;
    for (let i = 0; i < 3000; i++) { const [lo, hi] = compare(small(r, n)).range!; if (lo > 0 || hi < 0) wrong++; }
    assert.ok(wrong / 3000 < 0.115, `${n} pairs: wrong ${wrong} of 3000`);
  }
});
test('the number of pairs it asks for is enough', () => {
  const r = rng('something happens'), sd = spread(small(r, 20_000, 0.2)), n = enough(sd);
  let seen = 0;
  for (let i = 0; i < 1500; i++) if (compare(small(r, n, 0.2)).range![0] > 0) seen++;
  assert.ok(seen / 1500 > 0.75, `${n} pairs with spread ${sd.toFixed(0)} noticed it ${seen} of 1500 times`);
});
