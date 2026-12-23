// The idea in one picture. A hundred parts set out; each stops at the first step nobody nearby
// can do. Fix the worst step and the parts waiting there move on.

import { computed, effect, signal, useSignal } from '@preact/signals';
import type { ComponentType } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { chainOf, ifCertain, outOf100, stageOf, STAGES, walk, type Stage } from '../../engine/chain.ts';
import { how, SEARCH, setUp, type Verb } from '../../engine/ladder.ts';
import { world } from '../data.ts';
import { list, lower, money } from '../format.ts';
import { useSize } from '../hooks.ts';
import { Icon } from '../Icon.tsx';
import { heatCss } from '../iron/glow.ts';
import { reducedMotion } from '../iron/plate.ts';
import { chance, district, home, product } from '../state.ts';
import { DistrictPicker } from './Workbench.tsx';

const LOOK: Record<Stage, { name: string; doing: string; does: string; icon: string }> = {
  shape: { name: 'Shape', doing: 'shaping', does: 'cast, press, weld', icon: 'cast.fe' },
  cut: { name: 'Cut', doing: 'cutting', does: 'turn, drill, grind', icon: 'turn' },
  coat: { name: 'Coat', doing: 'coating', does: 'plate, paint', icon: 'powder' },
  wire: { name: 'Wire', doing: 'wiring', does: 'wind, solder', icon: 'wind' },
  fit: { name: 'Fit', doing: 'fitting', does: 'put together', icon: 'fit' },
  test: { name: 'Test', doing: 'testing', does: 'check, certify', icon: 'test.p' },
};
const N = world.caps.length;
const bare = (k: number) => world.caps[k].thing.replace(/^an? /, '');

/** Steps put right so far, in order. */
const fixes = signal<number[]>([]);
effect(() => {
  home.value, product.value;
  fixes.value = [];
});

const made = computed(() => (product.value ? [world.product(product.value)] : world.products));
// Where a step can be done two ways, take the one this place is likelier to have.
const chain = computed(() => chainOf(world, made.value, (caps) => {
  const q = chance.value, best = caps.reduce((a, k) => (q[k] > q[a] ? k : a));
  return caps.map((k) => +(k === best));
}));
const problem = computed(() => setUp(world, chance.value, { products: made.value }));
const odds = (done: number[]) => Float64Array.from(chance.value, (q, i) => (done.includes(i) ? 1 : q));
/** The stages this work passes through, each with its steps. */
const stages = computed(() => {
  const v = walk(chain.value, new Float64Array(N).fill(1)).visits;
  return STAGES.map((id) => ({ id, ...LOOK[id], caps: world.caps.filter((c) => stageOf(c) === id && v[c.index] > 0).map((c) => c.index) })).filter((s) => s.caps.length);
});
/** Out of 100 parts: how many stop at each stage, then how many finish. */
const count = (done: number[]) => {
  const w = walk(chain.value, odds(done));
  return outOf100([...stages.value.map((s) => s.caps.reduce((a, k) => a + w.stuck[k], 0)), w.finish]);
};
const tally = computed(() => count(fixes.value));

/** How to put a step right, given what has been put right already. */
function remedy(k: number, before: number[]) {
  const set = new Uint8Array(N);
  for (const j of [...before, k]) set[j] = 1;
  const { verb, ifMissing } = how(world, problem.value, set, k);
  return { k, verb, price: verb === 'find' ? SEARCH : ifMissing, from: count(before).at(-1)!, to: count([...before, k]).at(-1)! };
}
/** The step whose repair lets the most parts through. */
const next = computed(() => {
  const q = odds(fixes.value), up = ifCertain(chain.value, q);
  const k = up.indexOf(Math.max(...up));
  return up[k] - walk(chain.value, q).finish > 0.004 ? remedy(k, fixes.value) : null;
});
const log = computed(() => fixes.value.map((k, i) => remedy(k, fixes.value.slice(0, i))));

interface Dot {
  /** position along the line: 0 at the gate, 1 at the first step, and so on */
  s: number;
  goal: number;
  slot: number;
  mode: 'wait' | 'run' | 'rest';
  wait: number;
  /** where in the width of the stream it runs, -1 to 1 */
  lane: number;
  x: number;
  y: number;
}

function Picture() {
  const [ref, { w }] = useSize<HTMLDivElement>(), canvas = useRef<HTMLCanvasElement>(null), dots = useRef<Dot[]>([]), trip = useRef('');
  const live = useSignal<number[]>([]), pointed = useSignal<number | null>(null), ss = stages.value;
  const name = made.value.length > 1 ? 'parts' : `${lower(made.value[0].name.en.split(',')[0])} parts`;

  useEffect(() => {
    const root = ref.current, c = canvas.current;
    if (!root || !c || !w) return;
    const R = root.getBoundingClientRect(), box = (el: Element) => {
      const b = el.getBoundingClientRect();
      return { x: b.left - R.left, y: b.top - R.top, w: b.width, h: b.height };
    };
    const all = (q: string) => [...root.querySelectorAll(q)].map(box), h = R.height, k = Math.min(devicePixelRatio || 1, 2), ctx = c.getContext('2d')!;
    c.width = w * k;
    c.height = h * k;
    const down = w < 760, mid = (b: { x: number; y: number; w: number; h: number }) => [b.x + b.w / 2, b.y + b.h / 2] as const;
    const discs = all('.disc'), heaps = all('.heap'), [out] = all('.hundred'), [gate] = all('.gate'), size = down ? 3.6 : 4.4;
    const axis = mid(discs[0]), last = discs.length + 1;
    const path = [down ? [axis[0], gate.y + 6] : [gate.x + gate.w - 8, axis[1]], ...discs.map(mid), down ? [axis[0], out.y - 6] : [out.x - 8, axis[1]]];
    const slot = (d: Dot) => {
      const b = d.goal === last ? out : heaps[d.goal - 1], gap = b.w / 10;
      return [b.x + gap * ((d.slot % 10) + 0.5), b.y + gap * (Math.floor(d.slot / 10) + 0.5)];
    };
    const wide = Array.from({ length: last }, () => 0);
    let frame = 0, then = 0, seen = false;

    /** Give every dot its resting place. Dots already waiting move on; they never swap places for show. */
    const send = (n: number[], afresh: boolean) => {
      if (afresh || !dots.current.length) {
        const order = Array.from({ length: 100 }, (_, i) => i).map((i) => [Math.sin(i * 12.9898) * 43758.5453 % 1, i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
        dots.current = order.map((_, i) => ({ s: 0, goal: 0, slot: 0, mode: 'wait', wait: 0.2 + i * 0.022, lane: ((i * 0.618034) % 1) * 2 - 1, x: path[0][0], y: path[0][1] }));
        order.forEach((at, i) => (dots.current[at].slot = i));
      }
      const inOrder = [...dots.current].sort((a, b) => a.goal - b.goal || a.slot - b.slot);
      let i = 0;
      n.forEach((m, stage) => {
        for (let j = 0; j < m; j++, i++) {
          const d = inOrder[i], goal = stage + 1;
          if (d.mode === 'rest' && d.goal !== goal) (d.mode = 'wait'), (d.wait = 0.05 + j * 0.018), (d.s = d.goal);
          d.goal = goal;
          d.slot = j;
        }
      });
      if (reducedMotion()) for (const d of dots.current) (d.mode = 'rest'), ([d.x, d.y] = slot(d));
      tell();
    };
    const tell = () => {
      const n = Array.from({ length: last }, () => 0);
      for (const d of dots.current) if (d.mode === 'rest') n[d.goal - 1]++;
      if (n.some((v, i) => v !== live.value[i]) || n.length !== live.value.length) live.value = n;
    };
    const draw = () => {
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.clearRect(0, 0, w, h);
      // The stream is as wide as the number of parts still in it.
      ctx.fillStyle = 'rgb(255 255 255 / 0.17)';
      for (let i = 0; i < last; i++) {
        const [x0, y0] = path[i], [x1, y1] = path[i + 1], t = wide[i];
        down ? ctx.fillRect(x0 - t, y0, 2 * t, y1 - y0) : ctx.fillRect(x0, y0 - t, x1 - x0, 2 * t);
      }
      // Empty places for the parts that should have arrived.
      ctx.fillStyle = 'rgb(255 255 255 / 0.2)';
      for (let i = 0; i < 100; i++) {
        ctx.beginPath();
        ctx.arc(out.x + (out.w / 10) * ((i % 10) + 0.5), out.y + (out.w / 10) * (Math.floor(i / 10) + 0.5), size * 0.45, 0, 7);
        ctx.fill();
      }
      for (const d of dots.current) {
        if (d.mode === 'wait' && d.s === 0) continue;
        const stuck = d.mode !== 'run' && d.goal !== last;
        ctx.fillStyle = stuck ? heatCss(0.74) : '#fff';
        ctx.beginPath();
        ctx.arc(d.x, d.y, size, 0, 7);
        ctx.fill();
      }
    };
    const run = (now: number) => {
      const dt = Math.min(0.05, (now - (then || now)) / 1000);
      then = now;
      let busy = false, left = 100;
      tally.value.slice(0, -1).reduce((_, n, i) => ((wide[i] += (left * (down ? 0.17 : 0.2) - wide[i]) * Math.min(1, dt * 5)), (left -= n), 0), 0);
      wide[last - 1] += (left * (down ? 0.17 : 0.2) - wide[last - 1]) * Math.min(1, dt * 5);
      for (const d of dots.current) {
        if (d.mode === 'wait') {
          busy = true;
          if ((d.wait -= dt) > 0) continue;
          d.mode = 'run';
        }
        const [tx, ty] = d.mode === 'run' ? lane(d) : slot(d), pull = d.mode === 'run' ? 14 : 9;
        if (d.mode === 'run') {
          busy = true;
          const dir = Math.sign(d.goal - d.s) || 1;
          d.s += dir * dt * 1.5;
          if ((d.goal - d.s) * dir <= 0) (d.s = d.goal), (d.mode = 'rest');
        } else if (Math.hypot(tx - d.x, ty - d.y) > 0.3) busy = true;
        d.x += (tx - d.x) * Math.min(1, dt * pull);
        d.y += (ty - d.y) * Math.min(1, dt * pull);
      }
      tell();
      draw();
      frame = busy && seen ? requestAnimationFrame(run) : 0;
      if (!frame) then = 0;
    };
    const lane = (d: Dot) => {
      const i = Math.min(last - 1, Math.max(0, Math.floor(d.s))), f = d.s - i, [x0, y0] = path[i], [x1, y1] = path[i + 1], off = d.lane * Math.max(0, wide[i] - size);
      return down ? [x0 + off, y0 + (y1 - y0) * f] : [x0 + (x1 - x0) * f, y0 + off];
    };
    const wake = () => {
      if (!frame && seen) frame = requestAnimationFrame(run);
    };
    // Resizing moves the furniture, not the parts.
    for (const d of dots.current) if (d.mode === 'rest') [d.x, d.y] = slot(d);
    const stop = effect(() => {
      const n = tally.value, key = `${home.value}/${product.value}`;
      const afresh = trip.current !== key;
      trip.current = key;
      if (n.length === last) send(n, afresh);
      if (reducedMotion()) {
        let left = 100;
        n.forEach((v, i) => ((wide[i] = left * (down ? 0.17 : 0.2)), (left -= v)));
        draw();
      } else wake();
    });
    const watch = new IntersectionObserver(([e]) => ((seen = e.isIntersecting && !reducedMotion()), wake()), { threshold: 0.3 });
    watch.observe(root);
    return () => {
      stop();
      watch.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [w, ss.length]);

  const at = pointed.value !== null && pointed.value < ss.length ? ss[pointed.value] : null;
  const state = (k: number) => (fixes.value.includes(k) ? 'sorted' : chance.value[k] >= 0.75 ? 'probably there' : chance.value[k] >= 0.4 ? 'may be there' : 'probably missing');
  return (
    <figure class="run">
      <div class="run-stage" ref={ref} style={`--n:${ss.length}`} onPointerLeave={() => (pointed.value = null)}>
        <canvas ref={canvas} aria-hidden="true" />
        <ol>
          <li class="gate"><b>100</b> <span>{name} go in</span></li>
          {ss.map((s, i) => {
            const n = live.value[i] ?? 0, T = n ? 0.42 + 0.42 * Math.min(1, n / 40) : 0;
            return (
              <li class={`step ${n ? 'hot' : ''}`} key={s.id}>
                <button
                  type="button" class="disc" aria-label={`${s.name}. ${tally.value[i]} of 100 parts stop here. Show what it needs.`}
                  style={n ? `background:${heatCss(T)};box-shadow:0 0 0 6px ${heatCss(T, 0.25)}, 0 0 ${20 + n}px ${8 + n / 4}px ${heatCss(T, 0.5)};color:${T > 0.68 ? '#1a0d08' : '#fff'}` : ''}
                  onPointerEnter={() => (pointed.value = i)} onFocus={() => (pointed.value = i)} onBlur={() => (pointed.value = null)} onClick={() => (pointed.value = i)}
                ><Icon id={s.icon} size={w < 760 ? 36 : 54} /></button>
                <div class="says"><h3>{s.name}</h3><p>{s.does}</p><p class="n" aria-hidden="true">{n > 0 && <><b>{n}</b> stop here</>}</p></div>
                <div class="heap" />
              </li>
            );
          })}
          <li class="goal"><div class="hundred" /><p aria-hidden="true"><b>{live.value.at(-1) ?? 0}</b> <span>come out</span></p></li>
        </ol>
      </div>
      <figcaption>
        {at
          ? <><b>{at.name}:</b> this needs {list(at.caps.toSorted((a, b) => chance.value[a] - chance.value[b]).slice(0, 7).map((k) => `${world.caps[k].thing} (${state(k)})`))}{at.caps.length > 7 ? `, and ${at.caps.length - 7} more` : ''}.</>
          : 'Choose a step to see which machines it needs.'}
      </figcaption>
    </figure>
  );
}

const DO: Record<Verb, [string, string]> = { find: ['Go and check', 'Found'], borrow: ['Borrow one', 'Borrowed'], build: ['Build one', 'Built'], buy: ['Buy one', 'Bought'] };

function Fix() {
  const n = next.value, t = tally.value, place = district.value.name, done = log.value, ss = stages.value;
  const total = done.reduce((a, r) => a + r.price, 0), stage = n && ss.find((s) => s.caps.includes(n.k))!;
  const worst = stage && t[ss.indexOf(stage)] === Math.max(...t.slice(0, -1)), q = n ? chance.value[n.k] : 0;
  return (
    <div class="fix">
      <div aria-live="polite">
        {n && stage ? (
          <>
            <p class="say">
              {worst ? 'Most of them stop at' : 'The next to fix is'} <b>{stage.doing}</b>.{' '}
              {q < 0.4 ? <>{place} probably has no {bare(n.k)}.</> : q < 0.75 ? <>{place} may not have {world.caps[n.k].thing}.</> : <>{place} probably has {world.caps[n.k].thing}, but nobody has checked.</>}
            </p>
            <p class="act">
              <button type="button" class="btn" onClick={() => (fixes.value = [...fixes.value, n.k])}>{DO[n.verb][0]} for {money(n.price)}{n.verb === 'borrow' ? ' a year' : ''}</button>
              <span>Then <b>{n.to}</b> come out instead of {n.from}.</span>
            </p>
          </>
        ) : <p class="say">Nothing left to fix. <b>{t.at(-1)} of 100</b> come out.</p>}
      </div>
      {done.length > 0 && (
        <div>
          <table class="done">
            <caption>What you did</caption>
            <tbody>
              {done.map((r) => <tr key={r.k}><th scope="row">{DO[r.verb][1]} {world.caps[r.k].thing}</th><td>{money(r.price)}</td><td>{r.from} to <b>{r.to}</b></td></tr>)}
              <tr class="sum"><th scope="row">Total</th><td>{money(total)}</td><td>{done[0].from} to <b>{done.at(-1)!.to}</b></td></tr>
            </tbody>
          </table>
          <button type="button" class="link" onClick={() => (fixes.value = [])}>Start again</button>
        </div>
      )}
    </div>
  );
}

export function Chain() {
  const [Every, setEvery] = useState<ComponentType | null>(null);
  return (
    <section class="blue chain" id="product">
      <div class="wrap">
        <h2>Send 100 parts through and see where they stop</h2>
        <p class="lead">A part goes from workshop to workshop. It stops at the first step nobody nearby can do. Fix that one step, and many more get through.</p>
        <form class="controls" onSubmit={(e) => e.preventDefault()}>
          <div class="field">
            <label for="what">Make a</label>
            <select id="what" value={product.value} onChange={(e) => (product.value = e.currentTarget.value)}>
              {world.products.toSorted((a, b) => a.name.en.localeCompare(b.name.en)).map((p) => <option value={p.id}>{p.name.en}</option>)}
              <option value="">Any of the 40 products</option>
            </select>
          </div>
          <div class="field"><label for="near">In</label><DistrictPicker id="near" /></div>
        </form>
        <Picture />
        <Fix />
        <p class="small note">These are estimates from official lists of industrial clusters, before anyone has gone to look. Prices are good to about 40% either way.</p>
        <details class="more" onToggle={(e) => e.currentTarget.open && !Every && import('./EveryStep.tsx').then((m) => setEvery(() => m.EveryStep))}>
          <summary>For engineers: every step and its odds</summary>
        </details>
      </div>
      {Every && <Every />}
    </section>
  );
}
