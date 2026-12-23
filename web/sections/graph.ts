// Where each step sits in the picture, and the arcs between them.

import type { Chain, Walk } from '../../engine/chain.ts';

export interface Spot {
  x: number;
  y: number;
  r: number;
}

/** Room for the picture: tall and narrow on a phone, wide otherwise, less when there is less to show. */
export const tall = (w: number, steps: number, down: boolean) =>
  Math.round(steps < 40 ? (down ? 190 + steps * 52 : Math.min(700, Math.max(500, 80 + (steps * 27000) / w))) : down ? w * 2.05 : Math.min(800, Math.max(620, w * 0.55)));

/**
 * Steps are placed by when they happen, so work runs one way across the page, and by who they
 * trade with, so busy arrows stay short. Circles and their names are pushed apart until nothing
 * overlaps. `name` gives the size of the text under a circle.
 */
export function place(c: Chain, full: Walk, w: number, h: number, down: boolean, name: (i: number) => { w: number; h: number }): Spot[] {
  const k = down ? 0.62 : Math.min(1, Math.max(0.72, w / 1240));
  const used = Array.from({ length: c.n }, (_, i) => i).filter((i) => full.visits[i] > 0).sort((a, b) => c.when[a] - c.when[b] || a - b);
  const pos = used.map((i, n) => {
    const r = k * (15 + 30 * Math.sqrt(full.visits[i])), t = name(i), gap = used.length < 40 ? 9 : 4;
    return { i, r, x: 0, y: 0, half: Math.max(r, t.w / 2) + gap, up: r + gap, low: r + t.h + gap, spin: ((n * 0.618034) % 1) - 0.5, goal: 0 };
  });
  // The page less the finish, which sits at the far end.
  const L = 6, T = 8, R = down ? w - 6 : w - 140, B = down ? h - 84 : h - 8, u = down ? 'y' : 'x', v = down ? 'x' : 'y';
  const lo = (p: (typeof pos)[0], axis: 'x' | 'y') => (axis === 'x' ? L + p.half : T + p.up), hi = (p: (typeof pos)[0], axis: 'x' | 'y') => (axis === 'x' ? R - p.half : B - p.low);
  // Busy steps are bigger, so they get more of the length.
  let run = 0;
  const reach = pos.map((p, n) => (run += n ? pos[n - 1].r + p.r + 8 * k : 0));
  pos.forEach((p, n) => {
    const first = lo(pos[0], u), last = hi(pos.at(-1)!, u);
    p[u] = p.goal = first + ((last - first) * reach[n]) / (run || 1);
    p[v] = (lo(p, v) + hi(p, v)) / 2 + p.spin * (hi(p, v) - lo(p, v)) * 0.9;
  });
  const links: [number, number, number][] = [];
  pos.forEach((a, m) => pos.forEach((b, n) => {
    const f = full.visits[a.i] * c.next[a.i * c.n + b.i];
    if (f > 0) links.push([m, n, Math.sqrt(f)]);
  }));
  const mid = down ? w / 2 : h / 2, turns = 700;
  for (let step = 0; step < turns; step++) {
    const cool = 1 - step / turns;
    for (const [m, n, f] of links) {
      const d = (pos[n][v] - pos[m][v]) * 0.05 * f * cool;
      pos[m][v] += d;
      pos[n][v] -= d;
    }
    for (const p of pos) {
      p[u] += (p.goal - p[u]) * 0.05 * cool;
      // Whatever leads to the finish leans towards it.
      p[v] += (mid - p[v]) * 0.12 * full.visits[p.i] * c.end[p.i] * cool;
    }
    // Stretch to fill the page. A few stragglers must not squash the rest, so they are left out of the measure.
    const vs = pos.map((p) => p[v]).sort((a, b) => a - b), cut = Math.round(vs.length * 0.07), from = vs[cut], to = vs[vs.length - 1 - cut];
    if (to > from) for (const p of pos) p[v] += (lo(p, v) + ((p[v] - from) / (to - from)) * (hi(p, v) - lo(p, v)) - p[v]) * 0.1 * cool;
    for (let m = 0; m < pos.length; m++) for (let n = m + 1; n < pos.length; n++) {
      const a = pos[m], b = pos[n], dx = b.x - a.x, dy = b.y - a.y;
      const ox = a.half + b.half - Math.abs(dx), oy = (dy > 0 ? a.low + b.up : b.low + a.up) - Math.abs(dy);
      if (ox <= 0 || oy <= 0) continue;
      // Move across the flow when that is nearly as short, so the order of the work stays true.
      const across = down ? ox * 0.7 < oy : oy * 0.7 < ox, axis = across ? v : u, s = ((across ? (down ? dx : dy) : down ? dy : dx) < 0 ? -1 : 1) * (axis === 'x' ? ox : oy) * 0.34;
      a[axis] -= s;
      b[axis] += s;
    }
    for (const p of pos) for (const axis of ['x', 'y'] as const) p[axis] = Math.min(hi(p, axis), Math.max(lo(p, axis), p[axis]));
  }
  const spots: Spot[] = Array.from({ length: c.n }, () => ({ x: -99, y: -99, r: 0 }));
  for (const p of pos) spots[p.i] = { x: p.x, y: p.y, r: p.r };
  return spots;
}

export interface Arc {
  from: number;
  to: number;
  /** chance of taking it */
  p: number;
  /** share of all parts that would use it if nothing stopped them */
  flow: number;
  x0: number;
  y0: number;
  cx: number;
  cy: number;
  x1: number;
  y1: number;
  len: number;
}

/** An arc between two circles, bowed to one side so that there and back do not overlap. */
export function arc(a: Spot, b: Spot, from: number, to: number, p: number, flow: number): Arc {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, bow = Math.min(0.16, 34 / d) * d;
  const cx = (a.x + b.x) / 2 + (dy / d) * bow, cy = (a.y + b.y) / 2 - (dx / d) * bow;
  const edge = (s: Spot, pad: number) => {
    const ex = cx - s.x, ey = cy - s.y, e = Math.hypot(ex, ey) || 1;
    return [s.x + (ex / e) * (s.r + pad), s.y + (ey / e) * (s.r + pad)];
  };
  const [x0, y0] = edge(a, 2), [x1, y1] = edge(b, 5);
  return { from, to, p, flow, x0, y0, cx, cy, x1, y1, len: Math.hypot(x1 - x0, y1 - y0) * 1.04 + 1 };
}

export const along = (a: Arc, t: number): [number, number] => {
  const s = 1 - t;
  return [s * s * a.x0 + 2 * s * t * a.cx + t * t * a.x1, s * s * a.y0 + 2 * s * t * a.cy + t * t * a.y1];
};
