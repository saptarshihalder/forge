// India, projected. Lambert conformal conic with parallels at 12 and 35 degrees north, close to
// the projection official maps use.

import topo from '../data/map/india.topo.json';

const R = Math.PI / 180;
const cone = (lat: number) => Math.tan(Math.PI / 4 + (lat * R) / 2);
const N = Math.log(Math.cos(12 * R) / Math.cos(35 * R)) / Math.log(cone(35) / cone(12));
const F = (Math.cos(12 * R) * cone(12) ** N) / N;

function lambert(lon: number, lat: number): [number, number] {
  const rho = F / cone(lat) ** N, a = N * (lon - 82.5) * R;
  return [rho * Math.sin(a), rho * Math.cos(a)];
}

interface Topology {
  arcs: number[][][];
  transform: { scale: [number, number]; translate: [number, number] };
  objects: { states: { geometries: { type: string; arcs: unknown }[] } };
}
const { arcs: raw, transform, objects } = topo as unknown as Topology;

const arcs = raw.map((arc) => {
  let x = 0, y = 0;
  return arc.map(([dx, dy]) => {
    x += dx;
    y += dy;
    return lambert(x * transform.scale[0] + transform.translate[0], y * transform.scale[1] + transform.translate[1]);
  });
});

const flat = arcs.flat();
const x0 = Math.min(...flat.map((p) => p[0])), x1 = Math.max(...flat.map((p) => p[0]));
const y0 = Math.min(...flat.map((p) => p[1])), y1 = Math.max(...flat.map((p) => p[1]));
/** width over height */
export const ASPECT = (x1 - x0) / (y1 - y0);

// Everything below is in units where the country is one unit tall.
const unit = ([x, y]: [number, number]): [number, number] => [(x - x0) / (y1 - y0), (y - y0) / (y1 - y0)];
const lines = arcs.map((a) => a.map(unit));

const rings: number[][] = [];
const uses = new Uint8Array(arcs.length);
const collect = (a: unknown) => {
  if (typeof (a as number[])[0] === 'number') {
    rings.push(a as number[]);
    for (const i of a as number[]) uses[i < 0 ? ~i : i]++;
  } else for (const b of a as unknown[]) collect(b);
};
for (const g of objects.states.geometries) if (g.arcs) collect(g.arcs);

export interface Fit {
  x: number;
  y: number;
  /** pixels per unit of height */
  s: number;
}

export function fit(x: number, y: number, w: number, h: number): Fit {
  const s = Math.min(h, w / ASPECT);
  return { x: x + (w - s * ASPECT) / 2, y: y + (h - s) / 2, s };
}

export function place(f: Fit, lon: number, lat: number): [number, number] {
  const [x, y] = unit(lambert(lon, lat));
  return [f.x + x * f.s, f.y + y * f.s];
}

/** Add the whole country to the current path. */
export function country(ctx: CanvasRenderingContext2D, f: Fit) {
  for (const ring of rings) {
    let first = true;
    for (const i of ring) {
      const l = i < 0 ? lines[~i].toReversed() : lines[i];
      for (const [x, y] of l) {
        if (first) ctx.moveTo(f.x + x * f.s, f.y + y * f.s);
        else ctx.lineTo(f.x + x * f.s, f.y + y * f.s);
        first = false;
      }
    }
    ctx.closePath();
  }
}

/** Add only the lines between states. */
export function borders(ctx: CanvasRenderingContext2D, f: Fit) {
  lines.forEach((l, i) => uses[i] > 1 && l.forEach(([x, y], j) => (j ? ctx.lineTo(f.x + x * f.s, f.y + y * f.s) : ctx.moveTo(f.x + x * f.s, f.y + y * f.s))));
}
