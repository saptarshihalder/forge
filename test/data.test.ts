import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parse, requirements } from '../engine/lang.ts';
import { imports, worth } from '../engine/world.ts';
import { world } from './helpers.ts';

test('there are 64 capabilities, eight to a family, named in three languages', () => {
  assert.equal(world.caps.length, 64);
  const families = Map.groupBy(world.caps, (c) => c.family);
  assert.equal(families.size, 8);
  for (const f of families.values()) assert.equal(f.length, 8);
  for (const c of world.caps) {
    assert.ok(c.name.en && c.name.hi && c.name.bn && c.machine && c.what && /^an? /.test(c.thing), c.id);
    assert.match(c.name.hi, /[\u0900-\u097f]/, c.id);
    assert.match(c.name.bn, /[\u0980-\u09ff]/, c.id);
  }
});

test('prices make sense: building and borrowing are cheaper than buying', () => {
  for (const c of world.caps) {
    assert.ok(c.buy > 0, c.id);
    if (c.build !== undefined) assert.ok(c.build < c.buy && c.needs.length, c.id);
    if (c.borrow !== undefined) assert.ok(c.borrow < c.buy && c.borrowFrom, c.id);
    for (const n of c.needs) assert.ok(world.capIds.has(n), `${c.id} needs ${n}`);
  }
});

test('all 40 products parse without an error or a warning', () => {
  assert.equal(world.products.length, 40);
  for (const p of world.products) {
    assert.deepEqual(parse(p.source, world.capIds).diagnostics, [], p.id);
    assert.ok(p.name.en && p.name.hi && p.name.bn && p.units && p.price && p.jobs, p.id);
    assert.ok(p.valueAdded > 0.1 && p.valueAdded < 0.6, p.id);
    assert.ok(requirements(p).length >= 5, p.id);
    assert.ok(imports(world, p.hs).year, `${p.id}: no trade data for ${p.hs}`);
    assert.ok(worth(world, p, 'value') > 0, p.id);
  }
});

test('a part is never heavier than the product could plausibly be', () => {
  for (const p of world.products) {
    const kg = p.parts.reduce((a, x) => a + x.mass * x.qty, 0);
    assert.ok(kg > 0.05 && kg < 700, `${p.id} weighs ${kg} kg`);
    const perKg = p.price / kg;
    assert.ok(perKg > 45 && perKg < 60000, `${p.id} sells at Rs ${perKg.toFixed(0)} a kg`);
  }
});

test('districts sit inside India and every shop type is known', () => {
  assert.ok(world.districts.length > 100);
  assert.equal(new Set(world.districts.map((d) => d.id)).size, world.districts.length);
  for (const d of world.districts) {
    assert.ok(d.lat > 8 && d.lat < 35 && d.lon > 68.5 && d.lon < 97, d.id);
    assert.ok(d.shops.length >= 2 && d.source, d.id);
    for (const s of d.shops) assert.ok(world.types.has(s.type) && s.n > 0, `${d.id} ${s.type}`);
  }
});

test('the government list is complete: 388 clusters, each engineering one placed on the map', () => {
  assert.equal(world.clusters.length, 388);
  assert.deepEqual(world.clusters.map((c) => c.no), Array.from({ length: 388 }, (_, i) => i + 1));
  const unplaced = world.clusters.filter((c) => c.type && !c.at.length);
  assert.deepEqual(unplaced.map((c) => c.place), ['Macherla']); // wooden furniture; no engineering nearby
});

test('the map draws all 36 states and union territories', () => {
  const topo = JSON.parse(readFileSync(new URL('../data/map/india.topo.json', import.meta.url), 'utf8'));
  assert.equal(topo.objects.states.geometries.length, 36);
});
