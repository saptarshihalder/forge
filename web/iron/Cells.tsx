import { useSignalEffect } from '@preact/signals';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { rng } from '../../engine/num.ts';
import { Iron } from './Iron.tsx';
import { reducedMotion, type Plate, type PlateOptions } from './plate.ts';

/** Chance to temperature: nothing is cold iron, certainty is yellow heat. */
export const warmth = (c: number) => (c < 0.015 ? 0 : 0.3 + 0.5 * c ** 0.9);

export interface CellsProps {
  count: number;
  shape: 'tile' | 'cover';
  grid: 24 | 48;
  icon(i: number): Path2D;
  /** 0 to 1 for each cell; may read signals */
  heat(): ArrayLike<number>;
  /** cells to ring in chalk; may read signals */
  marks?(): ArrayLike<number> | null;
  label(i: number): string;
  detail(i: number): ComponentChildren;
  children: ComponentChildren;
  onPick?(i: number): void;
  chosen?(): number;
  /** cells to join to this one with chalk lines while it is pointed at */
  links?(i: number): number[];
  class?: string;
}

/** A casting with one hollow per item. Real buttons lie on top, so it works by touch and keyboard. */
export function Cells(p: CellsProps) {
  const buttons = useRef<HTMLDivElement>(null), plate = useRef<Plate | null>(null), first = useRef(true);
  const [over, setOver] = useState<number | null>(null), [focus, setFocus] = useState(0);
  const live = useRef({ heat: new Float32Array(p.count), marks: null as ArrayLike<number> | null, chosen: -1, over: null as number | null });

  live.current.over = over;
  const box = (i: number) => {
    const b = buttons.current!.children[i] as HTMLElement, o = buttons.current!;
    return { x: o.offsetLeft + b.offsetLeft + b.offsetWidth / 2, y: o.offsetTop + b.offsetTop + b.offsetHeight / 2, s: b.offsetWidth };
  };

  const aim = (pl: Plate, strikes: boolean) => {
    const { heat } = pl, { heat: want } = live.current;
    for (let i = 0; i < p.count; i++) {
      const { x, y, s } = box(i), r = s * (p.shape === 'cover' ? 0.425 : 0.435), t = warmth(want[i]);
      const c = heat.index(x, y), rises = t > heat.aim[c] + 0.12;
      heat.disc(x, y, p.shape === 'cover' ? r : r * 1.3, (j, d) => {
        if (p.shape === 'tile') {
          const dx = Math.abs((j % heat.w) + 0.5 - x / heat.cell), dy = Math.abs(((j / heat.w) | 0) + 0.5 - y / heat.cell);
          if (Math.max(dx, dy) * heat.cell > r) return;
        }
        heat.aim[j] = t * (1 - 0.12 * d * d);
        heat.grip[j] = 0.07;
        heat.flow[j] = 1;
      });
      if (rises && strikes && !reducedMotion()) {
        heat.strike(x, y, r * 0.8, 0.97);
        pl.sparks.burst(x, y, 9, 3);
      }
    }
    pl.wake();
  };

  useSignalEffect(() => {
    live.current.heat = Float32Array.from(p.heat());
    live.current.marks = p.marks?.() ?? null;
    live.current.chosen = p.chosen?.() ?? -1;
    if (plate.current?.built) aim(plate.current, !first.current);
    first.current = false;
  });

  useEffect(() => p.links && plate.current?.wake(), [over]);

  const options = useMemo((): PlateOptions => ({
    cell: 3.5, depth: 6, round: 14, pool: 1, haze: 3, near: 10, far: 46, rust: 0.8,
    relief(r) {
      const cells = Array.from({ length: p.count }, (_, i) => box(i));
      if (p.shape === 'cover') {
        r.add(1.1, 2.6, (c) => (c.beginPath(), cells.forEach(({ x, y, s }) => (c.moveTo(x + s * 0.47, y), c.arc(x, y, s * 0.47, 0, 7))), c.fill()));
        r.add(-1.0, 2.2, (c) => (c.beginPath(), cells.forEach(({ x, y, s }) => (c.moveTo(x + s * 0.41, y), c.arc(x, y, s * 0.41, 0, 7))), c.fill()));
      } else r.add(-0.95, 2.4, (c) => (c.beginPath(), cells.forEach(({ x, y, s }) => c.roundRect(x - s * 0.42, y - s * 0.42, s * 0.84, s * 0.84, s * 0.11)), c.fill()));
      r.add(1, 1.3, (c) => cells.forEach(({ x, y, s }, i) => {
        const k = (s * (p.shape === 'cover' ? 0.54 : 0.6)) / p.grid;
        c.save();
        c.translate(x - (k * p.grid) / 2, y - (k * p.grid) / 2);
        c.scale(k, k);
        c.lineWidth = Math.max(p.grid * (p.shape === 'cover' ? 0.066 : 0.09), 2.4 / k);
        c.stroke(p.icon(i));
        c.restore();
      }));
    },
    ready(pl) {
      pl.heat.conduct = 0.12;
      pl.heat.cool = 0.02;
      pl.heat.flow.fill(0.05);
      aim(pl, false);
      for (let i = 0; i < 60; i++) pl.heat.step();
    },
    overlay(ctx) {
      const { marks, chosen } = live.current;
      // Chalk on the iron around the cell: a hand's wobble, and gaps where it skipped.
      const ring = (i: number, r0: number) => {
        const { x, y, s } = box(i), r = rng(i + 11), R = s * r0, wob = r() * 6.28, start = p.shape === 'cover' ? r() * 6.28 : -2.2;
        ctx.beginPath();
        for (let a = 0; a <= 6.7; a += 0.1) {
          const t = start + a, c = Math.cos(t), v = Math.sin(t);
          const q = (p.shape === 'cover' ? 1 : (Math.abs(c) ** 7 + Math.abs(v) ** 7) ** (-1 / 7)) * R * (1 + 0.012 * Math.sin(a * 2 + wob) + 0.008 * Math.sin(a * 5) + a * 0.002);
          a ? ctx.lineTo(x + c * q, y + v * q) : ctx.moveTo(x + c * q, y + v * q);
        }
        ctx.strokeStyle = 'rgb(246 247 242 / 0.95)';
        ctx.lineWidth = Math.max(2, s * 0.04);
        ctx.setLineDash([11, 0.8, 5, 0.6, 17, 1]);
        ctx.stroke();
        ctx.setLineDash([]);
      };
      if (marks) for (let i = 0; i < p.count; i++) if (marks[i]) ring(i, p.shape === 'cover' ? 0.455 : 0.462);
      if (chosen >= 0) ring(chosen, 0.475);
      const { over } = live.current;
      if (over !== null && p.links) {
        const to = box(over), from = p.links(over);
        if (from.length) ring(over, 0.475);
        ctx.strokeStyle = 'rgb(246 247 242 / 0.95)';
        ctx.lineWidth = Math.max(2, to.s * 0.04);
        for (const j of from) {
          const a = box(j), d = Math.hypot(to.x - a.x, to.y - a.y), ux = (to.x - a.x) / d, uy = (to.y - a.y) / d, r = to.s * 0.42;
          const [x1, y1, x2, y2] = [a.x + ux * r * 0.6, a.y + uy * r * 0.6, to.x - ux * r * 1.2, to.y - uy * r * 1.2];
          ring(j, 0.462);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.quadraticCurveTo((x1 + x2) / 2 - uy * d * 0.12, (y1 + y2) / 2 + ux * d * 0.12, x2, y2);
          ctx.stroke();
        }
      }
    },
  }), []);

  const move = (e: KeyboardEvent, i: number) => {
    const cols = getComputedStyle(buttons.current!).gridTemplateColumns.split(' ').length;
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: i + cols, ArrowUp: i - cols, Home: 0, End: p.count - 1 }[e.key];
    if (to === undefined || to < 0 || to >= p.count) return;
    e.preventDefault();
    setFocus(to);
    (buttons.current!.children[to] as HTMLElement).focus();
  };

  return (
    <figure class={`cells ${p.shape} ${p.class ?? ''}`}>
      <div class="cells-plate" onPointerLeave={() => setOver(null)}>
        <Iron options={options} onPlate={(x) => (plate.current = x)} class="fill" />
        <div class="cells-grid" ref={buttons}>
          {Array.from({ length: p.count }, (_, i) => (
            <button
              key={i} type="button" aria-label={p.label(i)} tabIndex={i === focus ? 0 : -1}
              onPointerEnter={() => setOver(i)} onFocus={() => (setOver(i), setFocus(i))} onBlur={() => setOver(null)}
              onKeyDown={(e) => move(e, i)} onClick={() => (setOver(i), p.onPick?.(i))}
            />
          ))}
        </div>
      </div>
      <figcaption>{over === null ? p.children : p.detail(over)}</figcaption>
    </figure>
  );
}
