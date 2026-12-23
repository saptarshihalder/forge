#!/usr/bin/env node
// forge compile <product|file.forge> --at <district>
// forge ladder --at <district> [--budget 50] [--goal value|jobs|imports]
// forge make --at <district> --machines turn:3,weld:2,stamp:1 [--workers 8] [--cash 50000] [--free 0.5] [--theirs]
// forge check --at <district>
// forge seed
// forge clear <debts.csv> [--cash 100000]
// forge coupon <readings.csv>
// forge national [--write]

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { parseArgs } from 'node:util';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { believe } from '../engine/belief.ts';
import { bootstrap } from '../engine/bootstrap.ts';
import { bridge, clear, parseDebts } from '../engine/clearing.ts';
import { GAUGES, judge, type Gauge } from '../engine/coupon.ts';
import * as L from '../engine/ladder.ts';
import { format, parse } from '../engine/lang.ts';
import { loadBook, loadWorld } from '../engine/load.ts';
import * as N from '../engine/national.ts';
import { COURIER, NOBODY, inline, route } from '../engine/route.ts';
import { grow } from '../engine/grow.ts';
import { outlook, output } from '../engine/returns.ts';
import { askFirst, hireable, whatToMake } from '../engine/shop.ts';
import type { Goal } from '../engine/world.ts';

const world = loadWorld();
const rs = (lakh: number) => (lakh >= 100 ? `Rs ${(lakh / 100).toFixed(2)} crore` : `Rs ${lakh.toFixed(2)} lakh`);
const pct = (x: number) => `${Math.round(100 * x)}%`;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function districtOr(id: string | undefined) {
  if (!id) fail(`Say where, for example --at howrah. Districts: ${world.districts.map((d) => d.id).join(', ')}`);
  const d = world.districts.find((x) => x.id === id || x.name.toLowerCase() === id.toLowerCase());
  return d ?? fail(`No district called "${id}".`);
}

function compile(target: string, at: string | undefined) {
  const file = existsSync(target);
  const known = world.products.find((p) => p.id === target);
  if (!file && !known) fail(`"${target}" is neither a file nor one of: ${world.products.map((p) => p.id).join(', ')}`);
  const source = file ? readFileSync(target, 'utf8') : known!.source;
  const { product, diagnostics } = parse(source, world.capIds);
  for (const d of diagnostics) console.error(format(d, source, target) + '\n');
  if (diagnostics.some((d) => d.level === 'error')) process.exit(1);

  const home = districtOr(at), beliefs = world.districts.map((d) => believe(world, d));
  const plan = route(world, product, home.index, beliefs);
  console.log(`${product.name.en}, assembled in ${home.name}, lots of ${plan.lot}\n`);
  for (const p of plan.parts) {
    const stops = p.stops.map((s) => {
      const where = s.at === plan.home ? '' : s.at === COURIER ? ' (courier)' : s.at === NOBODY ? ' (nobody!)' : ` @${world.districts[s.at].name}`;
      return world.caps[s.cap].id + where;
    });
    console.log(`  ${p.name.padEnd(24)} ${stops.join(' > ')}`);
  }
  console.log(`\nPartners: ${plan.partners.map((i) => world.districts[i].name).join(', ') || 'none needed'}`);
  if (plan.missing.length) console.log(`Unresolved: ${plan.missing.map((k) => world.caps[k].id).join(', ')}`);
  console.log(`Transport and coordination: Rs ${(plan.freight + plan.overhead).toFixed(1)} a unit, ${((100 * (plan.freight + plan.overhead)) / product.price).toFixed(1)}% of the price`);
  const relied = new Map(plan.parts.flatMap((p) => p.stops).filter((s) => s.at >= 0).map((s) => [`${s.cap}@${s.at}`, s]));
  const doubts = [...relied.values()].filter((s) => s.chance < 0.9).sort((a, b) => a.chance - b.chance).slice(0, 5);
  if (doubts.length) console.log(`Confirm first: ${doubts.map((s) => `${world.caps[s.cap].id} in ${world.districts[s.at].name} (${pct(s.chance)})`).join(', ')}`);
  for (const i of inline(world, product, home.index, beliefs, plan).slice(0, 3))
    console.log(`Bring home: ${world.caps[i.cap].id}, ${i.built ? 'built here' : 'bought'} for ${rs(i.setUp)}, saves Rs ${i.saves.toFixed(1)} a unit, pays back in ${Math.round(i.days)} days`);
}

function ladder(at: string | undefined, budget: number | undefined, goal: Goal) {
  const d = districtOr(at), P = L.setUp(world, believe(world, d), { goal }), lad = L.ladder(P);
  const unit = goal === 'jobs' ? (v: number) => `${v.toFixed(0)} jobs` : (v: number) => `${rs(v)} a year`;
  console.log(`${d.name}, ${d.state}. Goal: ${goal}. Certificate gap ${lad.gap.toExponential(1)}.\n`);
  if (budget === undefined) {
    for (const r of lad.rungs) console.log(`${rs(r.cost).padStart(16)}  ${unit(r.value).padStart(24)}  ${r.added.map((k) => world.caps[k].id).join(' ')}`);
    return;
  }
  const p = L.plan(P, lad, budget), c0 = L.chances(P, new Uint8Array(P.n)), c1 = L.chances(P, p.set);
  const [low, likely, high] = outlook(output(world, c1) - output(world, c0), p.cost);
  console.log(`Spend ${rs(p.cost)}. If every line sold out: ${unit(p.value)}, up from ${unit(lad.rungs[0].value)}. No plan at this budget beats ${unit(p.ceiling)}.`);
  console.log(`Likely new income: ${rs(likely.fresh)} a year (${rs(low.fresh)} to ${rs(high.fresh)}), and ${rs(likely.plant + likely.stock)} more for ordinary machines, sheds and stock.\n`);
  const items = [...p.set.keys()].filter((k) => p.set[k]).map((k) => ({ k, ...L.how(world, P, p.set, k) }));
  for (const verb of ['find', 'borrow', 'build', 'buy'] as const)
    for (const i of items.filter((x) => x.verb === verb).sort((a, b) => b.cost - a.cost))
      console.log(`  ${verb.padEnd(7)} ${world.caps[i.k].id.padEnd(10)} ${rs(i.cost).padStart(14)}  ${world.caps[i.k].machine}`);
  const lit = world.products.map((x, i) => ({ x, a: c0[i], b: c1[i] })).filter((y) => y.b - y.a > 0.15).sort((a, b) => b.b - a.b);
  console.log(`\nMoves most: ${lit.slice(0, 12).map((y) => `${y.x.name.en} ${pct(y.a)} to ${pct(y.b)}`).join('; ')}`);
}

function make(at: string | undefined, machines: string | undefined, workers: number, cash: number, free: number, theirs: boolean) {
  const d = districtOr(at), book = loadBook(world), near = hireable(world, believe(world, d));
  if (!machines) fail('Say what machines there are, for example --machines turn:3,weld:2,stamp:1');
  const has = new Map(machines.split(',').map((m): [number, number] => {
    const [id, n] = m.split(':');
    if (!world.capIds.has(id)) fail(`No machine called "${id}". Known: ${[...world.capIds].join(', ')}`);
    return [world.cap(id).index, Number(n ?? 1)];
  }));
  const shop = { machines: has, workers, cash, free, theirs }, list = whatToMake(world, book, shop, near), r = (x: number) => `Rs ${Math.round(x).toLocaleString('en-IN')}`;
  if (!list.length) return console.log('Nothing on the list pays with these machines and this money.');
  for (const c of list.slice(0, 8)) console.log(`${c.item.name.en.padEnd(34)} ${r(c.now.profit).padStart(11)} a month   ${r(c.profit[0])} to ${r(c.profit[2])}   ${pct(c.ahead).padStart(4)} pay back in a year   held back by ${c.now.limit}`);
  const ask = askFirst(list)[0], WHAT = { price: 'the price buyers pay', month: 'how many buyers need a month', minutes: 'how many minutes one takes' };
  if (ask) console.log(`\nAsk first: ${WHAT[ask.about]}, ${ask.item.name.en}. The choice flips at ${Math.round(ask.flip!)}.`);
  console.log(`\n${grow(world, book, shop, near, list[0]).map((s) => `Month ${Math.round(s.at)}: ${r(s.profit)} a month, ${s.items.map((i) => i.name.en).join(' + ')}${s.add && 'cap' in s.add ? `, after ${s.add.built ? 'building' : 'buying'} ${world.caps[s.add.cap].thing}` : ''}`).join('\n')}`);
}

function check(at: string | undefined) {
  const d = districtOr(at), P = L.setUp(world, believe(world, d)), lad = L.ladder(P);
  const rate = lad.rungs[Math.min(3, lad.rungs.length - 1)].rate;
  console.log(`Ask these first in ${d.name}. Ranked by how much the answer improves the plan.\n`);
  for (const { k, gain } of L.worthChecking(P, rate).slice(0, 10))
    console.log(`  ${world.caps[k].id.padEnd(10)} ${pct(P.q[k]).padStart(4)} likely   ${rs(gain)} a year   ${world.caps[k].name.en}`);
}

function seed() {
  const b = bootstrap(world);
  console.log(`Buy ${b.seeds.length} tools for ${rs(b.seedCost)}: ${b.seeds.map((k) => world.caps[k].id).join(', ')}`);
  console.log(`They build ${b.builds.length} more for ${rs(b.buildCost)}. Bought new, those would cost ${rs(b.buyCost)}.\n`);
  for (const x of b.builds) console.log(`  step ${x.step}  ${world.caps[x.cap].id.padEnd(9)} ${rs(x.build).padStart(14)}  from ${x.from.map((j) => world.caps[j].id).join(', ')}`);
}

function clearing(file: string | undefined, cash: number | undefined) {
  if (!file) fail('Give a CSV file: who owes, to whom, amount, bill number.');
  const { debts, errors } = parseDebts(readFileSync(file, 'utf8'));
  errors.forEach((e) => console.error(e));
  const c = clear(debts), inr = (x: number) => `Rs ${Math.round(x).toLocaleString('en-IN')}`;
  console.log(`${debts.length} debts between ${c.firms.length} firms: ${inr(c.before)}. After set-off: ${inr(c.after)}. ${pct(1 - c.after / c.before)} gone, no cash used.\n`);
  for (const f of c.firms.filter((x) => x.cancelled > 0).slice(0, 20)) console.log(`  ${f.name.padEnd(28)} owed ${inr(f.owes).padStart(14)}, cancels ${inr(f.cancelled)}`);
  if (cash) {
    const b = bridge(c, cash);
    console.log(`\nLend ${inr(b.used)} at the head of the chains and it settles ${inr(b.settled)}. Start with ${b.loans.slice(0, 5).map((l) => `${l.firm} (${inr(l.amount)})`).join(', ')}.`);
  }
}

function coupon(file: string | undefined) {
  if (!file) fail('Give a CSV file: design size in mm, measured size in mm, gauge.');
  const rows = readFileSync(file, 'utf8').trim().split(/\r?\n/).map((l) => l.split(',').map((x) => x.trim())).filter((r) => Number(r[0]) > 0);
  const v = judge(rows.map(([size, got, gauge]) => ({ size: +size, got: +got, gauge: (gauge in GAUGES ? gauge : 'micrometer') as Gauge })));
  console.log(`${v.n} readings. ${v.holds ? `Holds IT${v.holds}.` : 'No grade can be certified yet.'}`);
  for (const g of v.grades) console.log(`  IT${String(g.grade).padEnd(3)} expect ${pct(g.expected).padStart(4)} good, at least ${pct(g.sure)} with 90% confidence`);
}

async function national(write: boolean) {
  const m = N.market(world), Ps = N.problems(world), cores = Math.max(1, Math.min(8, availableParallelism()));
  const workers = Array.from({ length: cores }, (_, i) => new Worker(new URL(import.meta.url), { workerData: { slice: i, of: cores } }));
  let id = 0;
  const ask = async (rate: number, price: Float64Array): Promise<N.Response[]> => {
    const n = ++id, out: N.Response[] = new Array(Ps.length);
    await Promise.all(workers.map((w) => new Promise<void>((done) => {
      const hear = (msg: { n: number; at: number; r: N.Response; end?: boolean }) => {
        if (msg.n !== n) return;
        if (msg.end) return w.off('message', hear), done();
        out[msg.at] = msg.r;
      };
      w.on('message', hear);
      w.postMessage({ n, rate, price });
    })));
    return out;
  };
  const points: N.NationalPoint[] = [];
  let price: Float64Array = new Float64Array(m.hs.length);
  const rates = [1e6, 700, 400, 250, 160, 110, 80, 60, 45, 34, 26, 20, 15, 11, 8, 5];
  for (const rate of rates) {
    const p = await N.settle(m, rate, price, ask, rate === 1e6 ? 1 : 36);
    price = p.price.slice();
    points.push(p);
    console.log(`${rs(p.cost).padStart(18)}  value ${rs(p.value).padStart(18)}  ceiling ${rs(p.ceiling).padStart(18)}  (${((100 * p.value) / p.ceiling).toFixed(1)}%)  ${p.lines.reduce((a, b) => a + b, 0).toFixed(0)} lines`);
  }
  await Promise.all(workers.map((w) => w.terminate()));
  if (!write) return;
  const round = (x: number, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
  const out = {
    note: 'Built by "npm run national". Amounts in Rs lakh. Capped at 2025 imports for each product.',
    points: points.map((p) => ({
      cost: round(p.cost), value: round(p.value), ceiling: round(p.ceiling), sales: round(p.sales),
      jobs: Math.round(p.lines.reduce((a, x, i) => a + x * world.products[i].jobs, 0)),
      lines: [...p.lines].map((x) => round(x)),
      districts: p.responses.map((r) => [round(r.cost), [...r.set.keys()].filter((k) => r.set[k]), [...r.lines.keys()].filter((i) => r.lines[i] >= 0.5)]),
    })),
  };
  writeFileSync(new URL('../data/national.json', import.meta.url), JSON.stringify(out));
  console.log('Wrote data/national.json');
}

if (!isMainThread) {
  const { slice, of } = workerData as { slice: number; of: number };
  const m = N.market(world), Ps = N.problems(world);
  parentPort!.on('message', ({ n, rate, price }: { n: number; rate: number; price: Float64Array }) => {
    for (let at = slice; at < Ps.length; at += of) parentPort!.postMessage({ n, at, r: N.respond(Ps[at], m, rate, price) });
    parentPort!.postMessage({ n, end: true });
  });
} else {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { at: { type: 'string' }, budget: { type: 'string' }, goal: { type: 'string', default: 'value' }, cash: { type: 'string' }, write: { type: 'boolean', default: false }, machines: { type: 'string' }, workers: { type: 'string', default: '4' }, free: { type: 'string', default: '0.5' }, theirs: { type: 'boolean', default: false } },
  });
  const [command, arg] = positionals;
  if (command === 'compile' && arg) compile(arg, values.at);
  else if (command === 'ladder') ladder(values.at, values.budget === undefined ? undefined : Number(values.budget), values.goal as Goal);
  else if (command === 'make') make(values.at, values.machines, Number(values.workers), Number(values.cash ?? 50_000), Number(values.free), values.theirs);
  else if (command === 'check') check(values.at);
  else if (command === 'seed') seed();
  else if (command === 'clear') clearing(arg, values.cash ? Number(values.cash) : undefined);
  else if (command === 'coupon') coupon(arg);
  else if (command === 'national') await national(values.write);
  else {
    console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 9).map((l) => l.replace('// ', '  ')).join('\n'));
    process.exitCode = command ? 1 : 0;
  }
}
