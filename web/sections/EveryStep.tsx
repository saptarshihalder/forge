// Every step at once: a Markov chain over all the capabilities, with each arrow the odds of what
// comes next. Loaded only when someone asks for it.

import { computed, effect, signal, untracked, useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { chainOf, walk } from '../../engine/chain.ts';
import { COURIER, NOBODY, type RoutePlan, type Stop } from '../../engine/route.ts';
import { beliefs, world } from '../data.ts';
import { count, list, lower, money, percent, rupees } from '../format.ts';
import { useSize } from '../hooks.ts';
import { Icon } from '../Icon.tsx';
import { capIcon } from '../icons.ts';
import { heatCss } from '../iron/glow.ts';
import { reducedMotion } from '../iron/plate.ts';
import { chance, district, home, product } from '../state.ts';
import { along, arc, place, tall, type Arc, type Spot } from './graph.ts';
import { faults, firstError, linked, Recipe } from './Recipe.tsx';

const N = world.caps.length, ones = new Float64Array(N).fill(1);
const everything = chainOf(world, world.products);

const fixed = signal<ReadonlySet<number>>(new Set());
const over = signal<number | null>(null);
const editing = signal(false);
effect(() => {
  home.value, product.value;
  fixed.value = new Set();
  over.value = null;
});

/** Where each step of the chosen product is done, if not at home. */
const where = computed(() => {
  const out = new Map<number, Stop>();
  for (const p of linked.value?.plan.parts ?? []) for (const s of p.stops) if (!out.has(s.cap)) out.set(s.cap, s);
  return out;
});
const chain = computed(() => {
  if (!linked.value) return everything;
  const used = where.value;
  return chainOf(world, [linked.value.p], (caps) => {
    const hit = caps.filter((k) => used.has(k)), take = hit.length ? hit.slice(0, 1) : caps;
    return caps.map((k) => (take.includes(k) ? 1 / take.length : 0));
  });
});
const open = computed(() => walk(chain.value, ones));
const odds = computed(() => Float64Array.from(chance.value, (q, i) => {
  // Nobody can carry out a step that makes no sense.
  if (faults.value.get(i)?.level === 'error') return 0;
  if (fixed.value.has(i)) return 1;
  const s = where.value.get(i);
  return s ? (s.at === COURIER ? 1 : s.at === NOBODY ? 0 : beliefs()[s.at][i]) : q;
}));
const result = computed(() => walk(chain.value, odds.value));
const fix = (i: number) => {
  const s = new Set(fixed.value);
  s.delete(i) || s.add(i);
  fixed.value = s;
};
const warmth = (stuck: number) => (stuck < 0.004 ? 0 : Math.min(0.94, 0.34 + 1.25 * Math.sqrt(stuck)));

interface Walker {
  /** the step it is at, or has just left */
  at: number;
  /** where it is heading: a step, -1 for the finish, or null while it waits */
  to: number | null;
  t: number;
  wait: number;
}
const key = (from: number, to: number) => from * (N + 1) + to + 1;

const START = { at: [] as Spot[], from: [] as Spot[], to: [] as Spot[], shown: null as unknown, glide: 1, walkers: [] as Walker[] };

function Graph() {
  const [ref, { w }] = useSize<HTMLDivElement>(), canvas = useRef<HTMLCanvasElement>(null), life = useRef({ ...START }).current;
  const steps = open.value.visits.reduce((n, v) => n + +(v > 0), 0), down = w < 700, h = w && tall(w, steps, down);

  useEffect(() => {
    const c = canvas.current;
    if (!c || !w || !h) return;
    const k = Math.min(devicePixelRatio || 1, 2), ctx = c.getContext('2d')!, still = document.createElement('canvas'), sx = still.getContext('2d')!;
    [c.width, c.height] = [still.width, still.height] = [w * k, h * k];
    const goal: Spot = down ? { x: w / 2, y: h - 34, r: 30 } : { x: w - 62, y: h / 2, r: 56 };
    let arcs = new Map<number, Arc>(), out: Arc[][] = [], frame = 0, last = 0, seen = false, resized = true, at: Spot[] = life.at;
    const pulse = new Float32Array(N);

    /** Steps glide to new places when the question changes. */
    const settle = () => {
      const e = 1 - (1 - life.glide) ** 3;
      at = life.at = life.to.map((b, i) => {
        const a = life.from[i]?.r ? life.from[i] : { ...b, r: 0 }, end = b.r ? b : { ...a, r: 0 };
        return { x: a.x + (end.x - a.x) * e, y: a.y + (end.y - a.y) * e, r: a.r + (end.r - a.r) * e };
      });
    };
    /** The name under a circle, and where it is done if that is somewhere else. */
    const words = (i: number, strong: boolean) => {
      const lines: { text: string; font: string; ink: string }[] = [], one = chain.value !== everything, stop = where.value.get(i), fault = faults.value.get(i);
      const plain = `${strong || one ? 600 : 450} ${one && !down ? 14 : 13}px 'Anek Latin Variable'`, extra = "700 13.5px 'Anek Latin Variable'", ink = `rgb(255 255 255 / ${strong || one ? 1 : 0.82})`;
      for (const word of world.caps[i].name.en.split(' ')) {
        const end = lines.at(-1);
        end && end.text.length + word.length < 13 ? (end.text += ` ${word}`) : lines.push({ text: word, font: plain, ink });
      }
      if (fault) lines.push({ text: `mistake, line ${fault.line}`, font: extra, ink: fault.level === 'error' ? '#ffab99' : '#ffd08a' });
      else if (stop && stop.at !== district.value.index) lines.push({ text: stop.at === COURIER ? 'by courier' : stop.at === NOBODY ? 'nobody' : `in ${world.districts[stop.at].name}`, font: extra, ink: '#ffd08a' });
      return lines;
    };
    const named = (i: number) => !down || chain.value !== everything || open.value.visits[i] > 0.3;
    const room = (i: number) => {
      if (!named(i)) return { w: 0, h: 0 };
      const lines = words(i, true);
      return { w: Math.max(...lines.map((l) => ((sx.font = l.font), sx.measureText(l.text).width))), h: 7 + 14 * lines.length };
    };
    const label = (g: CanvasRenderingContext2D, i: number, strong: boolean) => {
      const s = at[i];
      g.textAlign = 'center';
      g.lineJoin = 'round';
      words(i, strong).forEach((l, n) => {
        g.font = l.font;
        const half = g.measureText(l.text).width / 2 + 3, x = Math.min(w - half, Math.max(half, s.x)), y = s.y + s.r + 16 + n * 14;
        g.lineWidth = 4;
        g.strokeStyle = '#1d2f8f';
        g.strokeText(l.text, x, y);
        g.fillStyle = l.ink;
        g.fillText(l.text, x, y);
      });
    };
    const strokeArc = (g: CanvasRenderingContext2D, a: Arc, width: number, alpha: number, tip: boolean) => {
      g.strokeStyle = g.fillStyle = `rgb(255 255 255 / ${alpha})`;
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(a.x0, a.y0);
      g.quadraticCurveTo(a.cx, a.cy, a.x1, a.y1);
      g.stroke();
      if (!tip) return;
      const dx = a.x1 - a.cx, dy = a.y1 - a.cy, d = Math.hypot(dx, dy) || 1, s = 3.2 + width * 1.3, ux = dx / d, uy = dy / d;
      g.beginPath();
      g.moveTo(a.x1 + ux * 3, a.y1 + uy * 3);
      g.lineTo(a.x1 - ux * s - uy * s * 0.62, a.y1 - uy * s + ux * s * 0.62);
      g.lineTo(a.x1 - ux * s + uy * s * 0.62, a.y1 - uy * s - ux * s * 0.62);
      g.fill();
    };
    const odd = (g: CanvasRenderingContext2D, a: Arc, t: number) => {
      const [x, y] = along(a, t);
      g.font = "700 13.5px 'Anek Latin Variable'";
      g.textAlign = 'center';
      g.lineWidth = 5;
      g.strokeStyle = '#1d2f8f';
      g.fillStyle = '#fff';
      g.strokeText(`${Math.round(a.p * 100)}%`, x, y + 4);
      g.fillText(`${Math.round(a.p * 100)}%`, x, y + 4);
    };

    /** Everything that only changes with a choice. */
    const scribe = () => {
      const ch = chain.value, one = ch !== everything, v = open.value.visits, q = odds.value, r = result.value, hot = over.value;
      const same = life.shown === ch;
      if (!same) {
        life.from = at;
        life.glide = life.shown && seen ? 0 : 1;
        life.walkers = [];
        life.shown = ch;
      }
      if (!same || life.to.length === 0 || resized) {
        life.to = place(ch, open.value, w, h, down, room);
        resized = false;
        settle();
      }
      const moving = life.glide < 1;
      arcs = new Map();
      out = Array.from({ length: N }, () => []);
      const add = (i: number, j: number, p: number) => {
        const a = arc(at[i], j < 0 ? goal : at[j], i, j, p, v[i] * p);
        arcs.set(key(i, j), a);
        out[i].push(a);
      };
      for (let i = 0; i < N; i++) {
        if (!v[i]) continue;
        for (let j = 0; j < N; j++) if (ch.next[i * N + j] > 0) add(i, j, ch.next[i * N + j]);
        if (ch.end[i] > 0) add(i, -1, ch.end[i]);
      }
      sx.setTransform(k, 0, 0, k, 0, 0);
      sx.clearRect(0, 0, w, h);
      sx.lineCap = 'round';
      for (const a of [...arcs.values()].sort((x, y) => x.flow - y.flow)) {
        const near = hot !== null && (a.from === hot || a.to === hot);
        strokeArc(sx, a, Math.min(9, (down ? 0.6 : 0.9) + (one ? 6 : 13) * a.flow), near ? 1 : hot !== null ? 0.12 : one ? 0.62 : 0.2 + 0.5 * Math.min(1, a.flow * 5), one || near || a.flow > 0.02);
      }
      for (let i = 0; i < N; i++) {
        const s = at[i], on = v[i] > 0;
        if (s.r < 1) continue;
        sx.globalAlpha = on ? 1 : 1 - life.glide;
        sx.beginPath();
        sx.arc(s.x, s.y, s.r, 0, 7);
        sx.fillStyle = '#14206a';
        sx.fill();
        const fault = faults.value.get(i), T = on && !fault ? warmth(r.stuck[i]) : 0;
        if (T) {
          const g = sx.createRadialGradient(s.x, s.y, s.r * 0.2, s.x, s.y, s.r);
          g.addColorStop(0, heatCss(T));
          g.addColorStop(1, heatCss(T * 0.86));
          sx.fillStyle = g;
          sx.fill();
          const halo = sx.createRadialGradient(s.x, s.y, s.r, s.x, s.y, s.r * (1.5 + T));
          halo.addColorStop(0, heatCss(T, 0.42));
          halo.addColorStop(1, heatCss(T, 0));
          sx.fillStyle = halo;
          sx.beginPath();
          sx.arc(s.x, s.y, s.r * (1.5 + T), 0, Math.PI * 2);
          sx.moveTo(s.x + s.r, s.y);
          sx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          sx.fill('evenodd');
        }
        // The ring is as complete as the step is likely.
        sx.lineWidth = Math.max(2, s.r * 0.11);
        sx.strokeStyle = 'rgb(255 255 255 / 0.2)';
        sx.beginPath();
        sx.arc(s.x, s.y, s.r, 0, 7);
        sx.stroke();
        if (on && q[i] > 0.01) {
          sx.strokeStyle = '#fff';
          sx.beginPath();
          sx.arc(s.x, s.y, s.r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * q[i]);
          sx.stroke();
        }
        if (fault) {
          // Struck out, the way a wrong dimension is.
          sx.lineWidth = Math.max(3.5, s.r * 0.15);
          sx.strokeStyle = fault.level === 'error' ? '#ff8f7a' : '#ffd08a';
          sx.beginPath();
          sx.arc(s.x, s.y, s.r, 0, 7);
          sx.moveTo(s.x - s.r * 1.35, s.y + s.r * 1.35);
          sx.lineTo(s.x + s.r * 1.35, s.y - s.r * 1.35);
          sx.stroke();
        }
        if (fixed.value.has(i)) {
          sx.strokeStyle = '#fff';
          sx.lineWidth = 1.6;
          sx.beginPath();
          sx.arc(s.x, s.y, s.r + 5, 0, 7);
          sx.stroke();
        }
        const z = (s.r * 1.14) / 24;
        sx.save();
        sx.translate(s.x - 12 * z, s.y - 12 * z);
        sx.scale(z, z);
        sx.lineWidth = Math.max(1.6, 1.25 / z);
        sx.lineCap = sx.lineJoin = 'round';
        sx.strokeStyle = T > 0.6 ? '#1a0d08' : '#fff';
        sx.stroke(capIcon(world.caps[i].id));
        sx.restore();
        sx.globalAlpha = 1;
      }
      // The finish.
      sx.lineWidth = 2;
      sx.strokeStyle = '#fff';
      sx.fillStyle = '#14206a';
      sx.beginPath();
      sx.arc(goal.x, goal.y, goal.r, 0, 7);
      sx.fill();
      sx.stroke();
      sx.beginPath();
      sx.arc(goal.x, goal.y, goal.r - 5, 0, 7);
      sx.stroke();
      sx.fillStyle = '#fff';
      sx.textAlign = 'center';
      sx.font = `750 ${down ? 22 : 38}px 'Anek Latin Variable'`;
      sx.fillText(String(Math.round(r.finish * 100)), goal.x, goal.y + (down ? 3 : 6));
      sx.font = `500 ${down ? 12 : 14}px 'Anek Latin Variable'`;
      sx.fillText('arrive', goal.x, goal.y + (down ? 16 : 25));
      if (!moving) {
        for (let i = 0; i < N; i++) if (v[i] > 0 && (i === hot || named(i))) label(sx, i, i === hot || v[i] > 0.3);
        // Each figure sits on its own arrow, wherever there is a gap between names and circles.
        const taken: [number, number, number, number][] = [];
        for (let i = 0; i < N; i++) if (v[i] > 0) {
          const s = at[i], t = room(i);
          taken.push([s.x - s.r, s.y - s.r, s.x + s.r, s.y + s.r], [s.x - t.w / 2, s.y + s.r, s.x + t.w / 2, s.y + s.r + t.h]);
        }
        const said = hot !== null ? out[hot].filter((a) => a.p > 0.03) : one && !down ? [...arcs.values()] : [];
        for (const a of said) {
          if (a.p > 0.995) continue;
          const spot = [0.34, 0.46, 0.24, 0.58, 0.7].map((t) => ({ t, at: along(a, t) })).find(({ at: [x, y] }) => !taken.some(([l, u, r, d]) => x + 17 > l && x - 17 < r && y + 8 > u && y - 8 < d));
          if (!spot) continue;
          taken.push([spot.at[0] - 17, spot.at[1] - 8, spot.at[0] + 17, spot.at[1] + 8]);
          odd(sx, a, spot.t);
        }
      }
      paint();
    };

    const pick = (xs: { p: number }[]) => {
      let u = Math.random();
      return Math.max(0, xs.findIndex((x) => (u -= x.p) < 0));
    };
    const setOut = (delay = 0): Walker => {
      const start = chain.value.start;
      let u = Math.random(), i = 0;
      for (; i < N - 1; i++) if ((u -= start[i]) < 0) break;
      return { at: i, to: null, t: 0, wait: delay };
    };
    const step = (dt: number) => {
      const crowd = down ? 60 : 130, q = odds.value;
      while (life.walkers.length < crowd) life.walkers.push(setOut(Math.random() * 4));
      for (const x of life.walkers) {
        if (x.to === null) {
          if ((x.wait -= dt) > 0) continue;
          // At a step: can it be done here?
          if (Math.random() > q[x.at] || !out[x.at].length) {
            pulse[x.at] = Math.min(1, pulse[x.at] + 0.5);
            Object.assign(x, setOut(0.4 + Math.random() * 2));
            continue;
          }
          x.to = out[x.at][pick(out[x.at])].to;
          x.t = 0;
        }
        x.t += ((down ? 95 : 150) * dt) / (arcs.get(key(x.at, x.to))?.len ?? 1);
        if (x.t < 1) continue;
        if (x.to < 0) Object.assign(x, setOut(0.3 + Math.random()));
        else Object.assign(x, { at: x.to, to: null, wait: 0.12 });
      }
      for (let i = 0; i < N; i++) pulse[i] *= Math.exp(-dt * 2.6);
    };
    const paint = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.drawImage(still, 0, 0);
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < N; i++) if (pulse[i] > 0.03) {
        const s = at[i], R = s.r * (1.7 + pulse[i]), g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, R);
        g.addColorStop(0, heatCss(0.75, 0.75 * pulse[i]));
        g.addColorStop(1, heatCss(0.6, 0));
        ctx.fillStyle = g;
        ctx.fillRect(s.x - R, s.y - R, 2 * R, 2 * R);
      }
      ctx.lineCap = 'round';
      for (const x of life.walkers) {
        const a = x.to === null ? undefined : arcs.get(key(x.at, x.to));
        if (!a) continue;
        const [x0, y0] = along(a, Math.max(0, x.t - 16 / a.len)), [x1, y1] = along(a, x.t);
        ctx.strokeStyle = 'rgb(255 255 255 / 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(x1, y1, down ? 2 : 2.7, 0, 7);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    };
    const run = (now: number) => {
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      if (life.glide < 1) {
        life.glide = Math.min(1, life.glide + dt / 0.7);
        settle();
        untracked(scribe);
      } else {
        step(dt);
        paint();
      }
      frame = seen ? requestAnimationFrame(run) : 0;
    };
    const watch = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting && !reducedMotion();
      last = 0;
      if (seen && !frame) frame = requestAnimationFrame(run);
    });
    watch.observe(c);
    let stop = () => {};
    document.fonts.ready.then(() => (stop = effect(scribe)));
    return () => {
      stop();
      watch.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [w, h]);

  const hit = (e: PointerEvent | MouseEvent) => {
    const r = canvas.current!.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let best: number | null = null, d = 14;
    life.at.forEach((s, i) => {
      const e2 = Math.hypot(s.x - x, s.y - y) - s.r;
      if (s.r && open.value.visits[i] > 0 && e2 < d) (d = e2), (best = i);
    });
    return best;
  };
  return (
    <div
      class="chain-graph" ref={ref} style={`${h ? `height:${h}px;` : ''}${over.value !== null ? 'cursor:pointer' : ''}`} role="img" aria-label="Graph of the steps parts pass through, described in the text and table below"
      onPointerMove={(e) => e.pointerType !== 'touch' && (over.value = hit(e))} onPointerLeave={() => (over.value = null)}
      onClick={(e) => {
        const i = hit(e);
        if (i !== null && over.value === i) fix(i);
        over.value = i;
      }}
    >
      <canvas ref={canvas} />
    </div>
  );
}

/** What is being pointed at, or what is wrong with the file. */
function Reading() {
  const i = over.value, r = result.value, bad = firstError.value;
  if (i === null || !(open.value.visits[i] > 0)) return <p class="reading" aria-live="polite">{bad && <><b>Line {bad.line}.</b> {bad.message}. Parts stop there until it is fixed. The rest is drawn from the last version without a mistake.</>}</p>;
  const c = world.caps[i], ch = chain.value;
  const next = [...Array(N).keys()].map((j) => [ch.next[i * N + j], lower(world.caps[j].name.en)] as [number, string]).concat([[ch.end[i], 'finished']]).filter(([p]) => p > 0).sort((a, b) => b[0] - a[0]);
  return (
    <p class="reading">
      <b>{c.name.en}.</b> Chance it can be done: {percent(odds.value[i])}. {r.stuck[i] < 0.0005 ? 'None' : `Out of 100 parts, ${(r.stuck[i] * 100).toFixed(1)}`} stop here.
      {' '}Next: {list(next.slice(0, 4).map(([p, n]) => (p > 0.995 ? `always ${n}` : `${n} ${Math.round(p * 100)}%`)))}{next.length > 4 ? ', and others' : ''}.
      {' '}{fixed.value.has(i) ? 'Select it again to undo.' : 'Select it to see what happens if it is always there.'}
    </p>
  );
}

/** The whole graph again, as text. */
function Everything() {
  const ch = chain.value, q = odds.value, r = result.value, v = open.value.visits;
  const rows = [...Array(N).keys()].filter((i) => v[i] > 0).sort((a, b) => ch.when[a] - ch.when[b]);
  return (
    <table class="all">
      <thead><tr><th>Step</th><th>Chance it can be done</th><th>Parts stopped, of 100</th><th>What comes next</th></tr></thead>
      <tbody>
        {rows.map((i) => (
          <tr>
            <th scope="row">{world.caps[i].name.en}</th>
            <td>{percent(q[i])}</td>
            <td>{(100 * r.stuck[i]).toFixed(1)}</td>
            <td>{[...Array(N).keys()].filter((j) => ch.next[i * N + j] > 0).sort((a, b) => ch.next[i * N + b] - ch.next[i * N + a]).map((j) => `${lower(world.caps[j].name.en)} ${percent(ch.next[i * N + j])}`).concat(ch.end[i] > 0 ? [`finished ${percent(ch.end[i])}`] : []).join(', ')}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const placeName = (at: number) => (at === COURIER ? 'by courier' : at === NOBODY ? 'nobody found' : world.districts[at].name);

function Routes({ plan }: { plan: RoutePlan }) {
  return (
    <ol class="routes">
      {plan.parts.map((p) => {
        const legs: { at: number; stops: Stop[] }[] = [];
        for (const s of p.stops) legs.at(-1)?.at === s.at ? legs.at(-1)!.stops.push(s) : legs.push({ at: s.at, stops: [s] });
        return (
          <li>
            <h3>{p.name} <span>{p.mass < 1 ? `${Math.round(p.mass * 1000)} g` : `${+p.mass.toFixed(1)} kg`}</span></h3>
            <div class="dims">
              {legs.map((l) => (
                <div class={`dim ${l.at === plan.home ? 'home' : l.at < 0 ? 'post' : ''}`}>
                  <p><span>{placeName(l.at)}</span></p>
                  <ul>
                    {l.stops.map((s) => (
                      <li title={`Chance it is there: ${percent(s.chance)}`}><Icon id={world.caps[s.cap].id} size={30} /><span>{world.caps[s.cap].name.en}</span></li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Verdict() {
  const l = linked.value;
  if (!l) return null;
  const { p, plan, bring } = l, name = lower((p.name.en || p.id).split(',')[0]), places = [plan.home, ...plan.partners].map((i) => world.districts[i].name);
  if (plan.missing.length) return (
    <p class="verdict">Nobody on the map is likely enough to have {list(plan.missing.map((k) => lower(world.caps[k].name.en)))}. That is the machine to look for, or to buy.</p>
  );
  return (
    <div class="verdict">
      <p>
        {places.length === 1
          ? <>{places[0]} can probably make the whole {name} without help.</>
          : <>The cheapest route for a {name} runs through {list(places)}. Moving parts between them adds <b>{rupees(plan.freight + plan.overhead)}</b> to a {rupees(p.price)} product.</>}
      </p>
      {bring && bring.days < 1500 && (
        <p>
          Worth bringing home: {lower(world.caps[bring.cap].name.en)}. {bring.built ? 'Building' : 'Buying'} the {lower(world.caps[bring.cap].machine)} in {places[0]} costs <b>{money(bring.setUp)}</b> and
          takes {rupees(bring.saves)} off each one. At {count(p.units)} a year it pays for itself in <b>{bring.days < 60 ? `${Math.ceil(bring.days)} days` : `${Math.ceil(bring.days / 30)} months`}</b>.
        </p>
      )}
    </div>
  );
}

export function EveryStep() {
  const asTable = useSignal(false), file = editing.value && !!product.value;
  return (
    <div class="every">
      <div class="wrap">
        <p class="small keyline">
          This is the same journey step by step, as a Markov chain. The ring round a circle is as complete as the step is likely to be possible{product.value ? ' at the place shown' : ` in ${district.value.name}`}. It
          glows when parts stop there. Arrows are the odds of what comes next. Select a circle to make that step certain.
        </p>
        {product.value && <button type="button" class="btn quiet" aria-expanded={file} onClick={() => (editing.value = !editing.value)}>{file ? 'Close the product file' : 'Open the product file'}</button>}
      </div>
      <div class={`chain-view ${file ? 'filed' : ''}`}>
        {file && <Recipe />}
        <div class="chain-stage">
          <Graph />
          <Reading />
        </div>
      </div>
      <div class="wrap">
        {product.value && !firstError.value && <Verdict />}
        <details class="more" onToggle={(e) => (asTable.value = e.currentTarget.open)}>
          <summary>The same thing as a table</summary>
          {asTable.value && <>{linked.value && <Routes plan={linked.value.plan} />}<div class="scroll"><Everything /></div></>}
        </details>
      </div>
    </div>
  );
}
