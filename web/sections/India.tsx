// The same question for every district at once.

import { computed, signal, useSignalEffect } from '@preact/signals';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { outlook } from '../../engine/returns.ts';
import { world } from '../data.ts';
import { count, list, lower, money } from '../format.ts';
import { Iron } from '../iron/Iron.tsx';
import { reducedMotion, type Plate, type PlateOptions } from '../iron/plate.ts';
import type { Relief } from '../iron/relief.ts';
import { ASPECT, borders, country, fit, place, type Fit } from '../map.ts';
import { home } from '../state.ts';
import { DistrictPicker } from './Workbench.tsx';

interface Point {
  cost: number;
  value: number;
  ceiling: number;
  /** output a year if every line ran full and sold out */
  sales: number;
  /** cost, capabilities to add, products to make */
  districts: [number, number[], number[]][];
}
const points = signal<Point[]>([]), at = signal(11), over = signal<number | null>(null);
const now = computed(() => points.value[at.value]);

/** Two figures are plenty for a guess. */
const round = (n: number) => Number(n.toPrecision(2));

export function India() {
  const plate = useRef<Plate | null>(null), spots = useRef<[number, number][]>([]), size = useRef(8);
  useEffect(() => {
    import('../../data/national.json').then((m) => (points.value = m.default.points as unknown as Point[]));
  }, []);

  const aim = (p: Plate, sparks: boolean) => {
    const plan = now.value;
    if (!plan) return;
    spots.current.forEach(([x, y], i) => {
      const n = plan.districts[i][2].length, t = n ? 0.42 + 0.38 * Math.min(1, n / 14) : 0, was = p.heat.aim[p.heat.index(x, y)];
      p.heat.disc(x, y, size.current * 0.95, (c, d) => ((p.heat.aim[c] = t * (1 - 0.15 * d)), (p.heat.grip[c] = 0.09)));
      if (sparks && t > was + 0.1 && !reducedMotion()) p.heat.strike(x, y, size.current, 0.95), p.sparks.burst(x, y, 12, 3);
    });
    p.wake();
  };
  useSignalEffect(() => {
    now.value;
    if (plate.current?.built) aim(plate.current, true);
  });
  useSignalEffect(() => {
    home.value, over.value;
    plate.current?.wake();
  });

  const options = useMemo((): PlateOptions => {
    let f: Fit = { x: 0, y: 0, s: 1 };
    return {
      cell: 3.5, depth: 7, round: 14, pool: 1, haze: 4, near: 11, far: 60,
      relief(r: Relief, w, h) {
        f = fit(10, 10, w - 20, h - 20);
        size.current = Math.max(5, f.s / 88);
        spots.current = world.districts.map((d) => place(f, d.lon, d.lat));
        r.add(1, 3.4, (c) => (c.beginPath(), country(c, f), c.fill('nonzero')));
        r.add(-0.22, 1, (c) => ((c.lineWidth = 1.1), c.beginPath(), borders(c, f), c.stroke()));
        r.add(-0.8, 1.6, (c) => (c.beginPath(), spots.current.forEach(([x, y]) => (c.moveTo(x, y), c.arc(x, y, size.current, 0, 7))), c.fill()));
      },
      ready(p) {
        p.heat.conduct = 0.08;
        p.heat.cool = 0.02;
        aim(p, false);
      },
      overlay(ctx) {
        const i = over.peek() ?? world.district(home.peek()).index, [x, y] = spots.current[i], name = world.districts[i].name, left = x > f.x + (f.s * ASPECT) / 2;
        ctx.strokeStyle = '#f6f7f2';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(x, y, size.current + 5, 0, 7);
        ctx.stroke();
        ctx.font = "650 17px 'Anek Latin Variable'";
        ctx.textAlign = left ? 'right' : 'left';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgb(18 19 21 / 0.85)';
        const tx = x + (left ? -1 : 1) * (size.current + 12);
        ctx.strokeText(name, tx, y + 6);
        ctx.fillStyle = '#f6f7f2';
        ctx.fillText(name, tx, y + 6);
      },
    };
  }, []);

  const near = (e: PointerEvent | MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let best = -1, d = 30;
    spots.current.forEach(([a, b], i) => Math.hypot(a - x, b - y) < d && ((d = Math.hypot(a - x, b - y)), (best = i)));
    return best < 0 ? null : best;
  };

  const p = now.value, zero = points.value[0], [low, likely, high] = outlook(p ? p.sales - zero.sales : 0, p?.cost ?? 0);
  return (
    <section class="iron-bg india" id="india">
      <div class="wrap india-in">
        <div>
          <h2>Now ask all of India</h2>
          <p class="lead">Forge shares the money between 124 industrial districts. Each picks up the work that suits it, so they don’t all make the same thing. The hotter a district, the more it makes.</p>
          <div class="field india-money">
            <label for="nation">Money for the whole country</label>
            <div class="slide">
              <input
                id="nation" type="range" min="0" max={Math.max(1, points.value.length - 1)} value={at.value} aria-valuetext={p ? money(p.cost) : ''}
                style={`--at:${at.value / Math.max(1, points.value.length - 1)}`} onInput={(e) => (at.value = Number(e.currentTarget.value))}
              />
            </div>
          </div>
          {p && (
            <dl class="score" aria-live="polite">
              <div><dt>for the missing machines, in {p.districts.filter((d) => d[0] > 0).length} districts</dt><dd>{money(p.cost)}</dd></div>
              <div><dt>more for ordinary machines, sheds and steel</dt><dd>{money(likely.plant + likely.stock)}</dd></div>
              <div><dt>of new income a year{at.value > 0 && <>, between {money(low.fresh)} and {money(high.fresh)}</>}</dt><dd>{money(likely.fresh)}</dd></div>
              <div><dt>jobs{at.value > 0 && <>, between {count(round(low.jobs))} and {count(round(high.jobs))}</>}</dt><dd>{count(round(likely.jobs))}</dd></div>
            </dl>
          )}
          {p && (
            <p class="small">
              Income here means wages and profit India did not have before. It allows for lines that don’t sell and for sales taken from
              other Indian makers. It counts only 40 products, and only what India imported in 2025. The country’s factories already
              add about ₹46 lakh crore a year, so catching up with Vietnam takes thousands of products more. Each is one short text file.
              No other way of sharing this money could unlock more than {Math.max(1, Math.ceil(100 * (p.ceiling / p.value - 1)))}% extra, and that is proven.
            </p>
          )}
        </div>
        <figure>
          <div
            class="india-map" style={`aspect-ratio:${ASPECT}`} onPointerMove={(e) => e.pointerType !== 'touch' && (over.value = near(e))} onPointerLeave={() => (over.value = null)}
            onClick={(e) => {
              const i = near(e);
              if (i !== null) home.value = world.districts[i].id;
            }}
          >
            <Iron options={options} class="fill" onPlate={(x) => (plate.current = x)} />
          </div>
          <figcaption>
            <div class="field"><label for="look">Look at</label><DistrictPicker id="look" /></div>
            {p && <Job plan={p} i={over.value ?? world.district(home.value).index} />}
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

/** What one district does in the national plan. */
function Job({ plan, i }: { plan: Point; i: number }) {
  const [cost, caps, makes] = plan.districts[i], name = world.districts[i].name, some = (xs: string[], n: number) => (xs.length > n ? `${xs.slice(0, n).join(', ')} and ${xs.length - n} more` : list(xs));
  const things = makes.map((k) => lower(world.products[k].name.en.split(',')[0]));
  return makes.length ? (
    <div class="job">
      <p><b>{name} {caps.length ? `spends ${money(cost)}` : 'spends nothing'}.</b></p>
      {caps.length > 0 && <p><b>Adds:</b> {some(caps.map((k) => world.caps[k].thing), 3)}.</p>}
      <p><b>Makes:</b> {some(things, 4)}.</p>
    </div>
  ) : <div class="job"><p><b>{name} gets nothing at this price.</b></p><p>The money does more elsewhere.</p></div>;
}
