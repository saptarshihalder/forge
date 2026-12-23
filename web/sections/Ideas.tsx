// Four old problems, one picture each. Every number is worked out here by the same engine.

import { computed, signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { bootstrap } from '../../engine/bootstrap.ts';
import { clear } from '../../engine/clearing.ts';
import { band, judge, unit } from '../../engine/coupon.ts';
import { neighbourhood, odds } from '../../engine/fountain.ts';
import { rng } from '../../engine/num.ts';
import { world } from '../data.ts';
import { list, money } from '../format.ts';
import { capIcon } from '../icons.ts';
import { Cells } from '../iron/Cells.tsx';
import { reducedMotion } from '../iron/plate.ts';

function Idea(p: { title: string; words: ComponentChildren; children: ComponentChildren; id: string }) {
  return (
    <article class={`idea ${p.id}`}>
      <div class="idea-words"><h3>{p.title}</h3>{p.words}</div>
      <div class="idea-art">{p.children}</div>
    </article>
  );
}

// Machines that make machines.

const grown = bootstrap(world), bought = grown.seeds.length, order = [...grown.seeds, ...grown.builds.map((b) => b.cap)];
const lit = signal(bought);
let timer = 0;
function grow() {
  clearInterval(timer);
  if (lit.value > bought || reducedMotion()) return void (lit.value = lit.value > bought ? bought : order.length);
  timer = window.setInterval(() => ++lit.value >= order.length && clearInterval(timer), 70);
}

function Grow() {
  const all = lit.value > bought;
  return (
    <Idea id="grow" title="No money for machines? Build them." words={<>
      <p>Buy these {bought}. With them, the workshops can build the other {grown.builds.length} themselves.</p>
      <p class="big"><b>{money(grown.buildCost)}</b> to build, not {money(grown.buyCost)} to buy</p>
      <button type="button" class="btn" onClick={grow}>{all ? 'Start again' : `Build the other ${grown.builds.length}`}</button>
    </>}>
      <Cells
        count={order.length} shape="tile" grid={24} icon={(i) => capIcon(world.caps[order[i]].id)} heat={() => order.map((_, i) => +(i < lit.value))}
        label={(i) => world.caps[order[i]].thing}
        links={(i) => (i < bought ? [] : grown.builds[i - bought].from.map((k) => order.indexOf(k)))}
        detail={(i) => {
          const c = world.caps[order[i]], from = i < bought ? [] : grown.builds[i - bought].from;
          return <><b>{c.thing.replace(/^a/, 'A')}.</b> {i < bought ? `Bought, about ${money(c.buy)}.` : `${money(c.build!)} to build, ${money(c.buy)} to buy. Made with ${list(from.map((k) => world.caps[k].thing))}.`}</>;
        }}
      >
        <b>The top two rows are bought.</b> Point at any other machine to see what it is made with.
      </Cells>
    </Idea>
  );
}

// Trust from two small pieces of steel.

const PEOPLE = [['Careful shop', 1, 3.4], ['Ordinary shop', 3, 9], ['Worn-out lathe', -4, 24], ['Lathe set wrong', 19, 3.4]] as const;
const SIZES = [36, 25, 16, 10, 12, 20], SHAFT = unit(25) / 1000;
const pieces = PEOPLE.map(([name, bias, spread]) => {
  const r = rng(`${name}/a`);
  return [0, 1].flatMap(() => SIZES.map((size) => ({ size, got: size + ((bias + spread * r.normal()) * unit(size) + 3 * r.normal()) / 1000, gauge: 'micrometer' as const })));
});
const suits = (g: number) => (g <= 8 ? 'pulleys and bushes' : g <= 10 ? 'housings and levers' : 'gates and brackets');
const reset = signal(false);
/** Half the width of the picture, mm. */
const REACH = 0.12;

function Trust() {
  return (
    <Idea id="trust" title="Can’t tell who is any good? Ask for two test pieces." words={<>
      <p>Each shop turns two small pieces of steel from the same drawing, about an hour’s work. Measure them, and you know what to trust that shop with.</p>
      <p class="big"><b>12</b> measurements, no inspector</p>
    </>}>
      <ul class="shops">
        {PEOPLE.map(([name], i) => {
          const first = judge(pieces[i]), wrong = Math.abs(first.bias) > 12, off = wrong && reset.value ? first.bias : 0;
          const v = off ? judge(pieces[i].map((p) => ({ ...p, got: p.got - (off * unit(p.size)) / 1000 }))) : first, half = band(25, v.holds!) / 2000;
          return (
            <li>
              <h4>{name}</h4>
              <div class="strip" aria-hidden="true">
                <i class="hold" style={`left:${50 - (50 * half) / REACH}%;right:${50 - (50 * half) / REACH}%`} />
                {pieces[i].map((p, j) => {
                  const e = (((p.got - p.size) * 1000) / unit(p.size) - off) * SHAFT;
                  return <i class="dot" style={`left:${50 + (50 * e) / REACH}%;top:${22 + ((j * 37) % 60)}%`} />;
                })}
              </div>
              <p>
                {wrong && !reset.value ? <>Steady, but always {(first.bias * SHAFT).toFixed(2)} mm too big. <button type="button" class="link" onClick={() => (reset.value = true)}>Turn one screw</button></>
                  : <>Give it <b>{suits(v.holds!)}</b>.{wrong && <> <button type="button" class="link" onClick={() => (reset.value = false)}>Undo</button></>}</>}
              </p>
            </li>
          );
        })}
      </ul>
      <p class="strip-axis" aria-hidden="true"><span>too small</span><span>exact size</span><span>too big</span></p>
      <p class="small">Made-up shops. Each dot is one measurement, and the pale band is what the shop can be relied on to keep within. The whole width is a quarter of a millimetre, about three hairs.</p>
    </Idea>
  );
}

// Many small shops against one big one.

const crowd = neighbourhood(24, 'howrah'), job = { pieces: 6000, lot: 40, due: 35 };
const falls = [...crowd.keys()].sort((a, b) => Math.sin(a * 91.7 + 1) - Math.sin(b * 91.7 + 1));
const shut = signal(0), closed = signal(false);
const kept = (policy: 'fountain' | 'single', gone: number[]) => {
  const killed: number[] = [];
  gone.forEach((i) => (killed[i] = 5));
  return Math.round(100 * odds(crowd, job, policy, 200, killed).onTime);
};
const many = computed(() => kept('fountain', falls.slice(0, shut.value))), one = computed(() => kept('single', closed.value ? [0] : []));

const Hundred = ({ n }: { n: number }) => <div class="hundred-dots" aria-hidden="true">{Array.from({ length: 100 }, (_, i) => <i class={i < n ? 'on' : ''} />)}</div>;

function Crowd() {
  const gone = new Set(falls.slice(0, shut.value));
  return (
    <Idea id="crowd" title="Small shops let you down? Use a lot of them." words={<>
      <p>Hand out small lots to whoever is free. When one shop stops, the others finish the order. Try to break it.</p>
      <p class="small">
        Simulated: 200 orders of {job.pieces.toLocaleString('en-IN')} pieces, promised in five weeks. The big supplier has the same output as all 24 shops together, and
        fewer breakdowns. In a hurry it is still the better choice: under about 25 days it wins.
      </p>
    </>}>
      <div class="versus">
        <section>
          <h4>24 small shops</h4>
          <div class="sheds" aria-hidden="true">
            {crowd.map((_, i) => <svg viewBox="0 0 24 24" class={gone.has(i) ? 'shut' : ''}><path d="M3 21V9.500L12 4l9 5.500V21zM9 21v-6.500h6V21" /></svg>)}
          </div>
          <Hundred n={many.value} />
          <p aria-live="polite"><b>{many.value}</b> of 100 orders on time{shut.value > 0 && <>, with {shut.value} shut</>}</p>
          <button type="button" class="btn" onClick={() => (shut.value = shut.value >= 8 ? 0 : shut.value + 1)}>{shut.value >= 8 ? 'Open them all again' : shut.value ? 'Shut another' : 'Shut a shop'}</button>
        </section>
        <section>
          <h4>One big supplier</h4>
          <div class="sheds" aria-hidden="true"><svg viewBox="0 0 48 24" class={`plant ${closed.value ? 'shut' : ''}`}><path d="M3 21V10l9-5v5l9-5v5l9-5v5h4V3h6v7h5v11zM10 21v-5h6v5M22 16h6M34 16h6" /></svg></div>
          <Hundred n={one.value} />
          <p aria-live="polite"><b>{one.value}</b> of 100 orders on time{closed.value && <>, with it shut</>}</p>
          <button type="button" class="btn" onClick={() => (closed.value = !closed.value)}>{closed.value ? 'Open it again' : 'Shut it'}</button>
        </section>
      </div>
    </Idea>
  );
}

// Debts that go round in a circle.

const OWED = [['Pump maker', 'Machine shop', 90_000], ['Machine shop', 'Foundry', 120_000], ['Foundry', 'Scrap dealer', 80_000], ['Scrap dealer', 'Pump maker', 70_000]] as const;
const COIN = 10_000;
const cleared = clear(OWED.map(([from, to, amount]) => ({ from, to, amount })));
const settled = signal(false);
const lakh = (r: number) => money(r / 1e5);

function Circles() {
  const done = settled.value;
  return (
    <Idea id="circles" title="Nobody can pay? Cancel the bills." words={<>
      <p>Everyone here is waiting to be paid before they can pay. Lay the bills side by side and most of them cancel. No cash moves, and no bank is needed.</p>
      <p class="big" aria-live="polite">{done ? <><b>{lakh(cleared.after)}</b> left to pay, from {lakh(cleared.before)}</> : <><b>{lakh(cleared.before)}</b> of unpaid bills</>}</p>
      <button type="button" class="btn" onClick={() => (settled.value = !done)}>{done ? 'Start again' : 'Cancel the circle'}</button>
      <p class="small">
        Made-up shops. In 2012 Slovenia cancelled €683 million of bills between 14,000 firms this way. In India ₹8.1 lakh crore is stuck in late payments to small firms.
      </p>
    </>}>
      <svg class="circle" viewBox="-250 -190 500 380" role="img" aria-label={cleared.debts.map((d) => `${d.from} owes ${d.to} ${lakh(done ? d.left : d.amount)}`).join('. ')}>
        {cleared.debts.map((d, i) => {
          // Names are wider than they are tall, so the arcs stop further short at the top and bottom.
          const n = Math.round(d.amount / COIN), stay = Math.round(d.left / COIN), now = done ? stay : n;
          const from = 90 * i + (i % 2 ? 15 : 22), to = 90 * (i + 1) - (i % 2 ? 24 : 17), mid = (from + to) / 2;
          const spot = (deg: number, r: number) => [r * Math.sin((deg * Math.PI) / 180), -r * Math.cos((deg * Math.PI) / 180)].map((v) => v.toFixed(1)).join(' ');
          const [x, y] = spot(mid, 186).split(' ').map(Number);
          return (
            <>
              <path class={`way ${now ? '' : 'gone'}`} d={`M${spot(from, 144)}A144 144 0 0 1 ${spot(to, 144)}M${spot(to - 5, 135)}L${spot(to, 144)}L${spot(to - 5, 153)}`} />
              {Array.from({ length: n }, (_, j) => {
                // Those that stay close ranks. Those that cancel run on round the circle and are gone.
                const m = done && j < stay ? stay : n, rows = Math.ceil(m / 2), at = mid - 2 + (Math.floor(j / 2) - (rows - 1) / 2) * 7.4, off = done && j >= stay;
                return <circle class="coin" r="7.5" cy={j % 2 ? -155 : -133} style={`transform:rotate(${at + (off ? 230 : 0)}deg);opacity:${+!off};transition-delay:${done ? j * 45 : 0}ms`} />;
              })}
              <text class="sum" x={x} y={y + (y < 0 ? -2 : 16)} text-anchor={x > 0 ? 'start' : 'end'}>{now ? lakh(done ? d.left : d.amount) : 'nothing'}</text>
            </>
          );
        })}
        {OWED.map(([name], i) => {
          const a = (i * Math.PI) / 2, [x, y] = [144 * Math.sin(a), -144 * Math.cos(a)], [p, q] = name.split(' ');
          return <g transform={`translate(${x} ${y})`}><rect class="firm" x="-46" y="-27" width="92" height="54" rx="8" /><text text-anchor="middle"><tspan x="0" y={q ? -3 : 6}>{p}</tspan>{q && <tspan x="0" y="16">{q}</tspan>}</text></g>;
        })}
      </svg>
    </Idea>
  );
}

export function Ideas() {
  return (
    <section class="zinc ideas" id="ideas">
      <div class="wrap">
        <h2>Four old problems, and a cheap way round each</h2>
        <Grow />
        <Trust />
        <Crowd />
        <Circles />
      </div>
    </section>
  );
}
