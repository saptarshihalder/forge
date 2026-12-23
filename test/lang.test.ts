import assert from 'node:assert/strict';
import test from 'node:test';
import { format, matter, parse } from '../engine/lang.ts';
import { world } from './helpers.ts';

const head = 'product x\nname: X\nsector: shop\ntrade: 841370\nline: 100 a year at Rs 100, value added 30%, 5 jobs\n';
const diag = (body: string) => parse(head + body, world.capIds).diagnostics;

test('a misspelt operation gets a suggestion, and the caret points at it', () => {
  const [d] = diag('part shaft, 1 x 1 kg EN8 steel: trun > grind.cyl');
  assert.equal(d.level, 'error');
  assert.equal(d.line, 6);
  assert.equal(d.col, 33);
  assert.match(d.help!, /turn/);
  const text = format(d, head + 'part shaft, 1 x 1 kg EN8 steel: trun > grind.cyl', 'x.forge');
  assert.match(text, /x\.forge:6:33/);
  assert.match(text.split('\n')[3], /^ {2}\| {33}\^{4}/);
});

test('matter is type-checked', () => {
  assert.match(diag('part body, 1 x 1 kg grey iron: cast.al')[0].message, /pours aluminium, but body is grey iron/);
  assert.match(diag('part body, 1 x 1 kg grey iron: forge')[0].message, /cracks under a hammer/);
  assert.match(diag('part gear, 1 x 1 kg aluminium: turn > harden')[0].message, /works on steel/);
  assert.deepEqual(diag('part body, 1 x 1 kg aluminium: cast.fe | cast.al > turn'), []);
  assert.deepEqual([...matter('steel and aluminium')], ['steel', 'aluminium']);
});

test('operation order is checked', () => {
  const warn = (route: string) => diag(`part a, 1 x 1 kg EN8 steel: ${route}`).map((d) => d.message).join();
  assert.match(warn('harden > turn'), /after it has been hardened/);
  assert.match(warn('grind.cyl > harden'), /already finished/);
  assert.match(warn('powder > weld'), /finished coating/);
  assert.equal(warn('turn > harden > grind.cyl > chrome'), '');
});

test('broken files say what is wrong instead of throwing', () => {
  for (const [src, want] of [
    ['', /must start with/], ['product a\nproduct b', /one product/], ['part x', /no route/],
    ['part x 1kg steel: turn', /cannot read this part/], ['line: many', /cannot read this line/],
    ['colour: red', /unknown field/], ['prat x, 1 x 1 kg steel: turn', /cannot read "prat"/], ['sector: space', /unknown sector/],
  ] as const) {
    const { diagnostics } = parse(src, world.capIds);
    assert.ok(diagnostics.some((d) => want.test(d.message)), `${src}: ${diagnostics.map((d) => d.message)}`);
  }
});
