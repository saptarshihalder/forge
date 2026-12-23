// Liquid iron running through channels. The front spreads at a fixed speed through every
// connected hollow, so it takes each junction, fills each letter, and stops when it runs out.

import type { Heat } from './heat.ts';

export class Pour {
  /** cells liquid can enter */
  readonly bed: Uint8Array;
  private readonly heat: Heat;
  private runs: { dist: Float64Array; heap: [number, number][]; front: number; reach: number; speed: number }[] = [];
  /** how recently liquid passed, 1 fading to 0 */
  readonly wet: Float32Array;
  /** share of wetness lost per step */
  dry = 0.008;
  onReach?: (cell: number) => void;

  constructor(heat: Heat, draw: (ctx: CanvasRenderingContext2D) => void) {
    this.heat = heat;
    const c = document.createElement('canvas');
    c.width = heat.w;
    c.height = heat.h;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.scale(1 / heat.cell, 1 / heat.cell);
    ctx.fillStyle = ctx.strokeStyle = '#fff';
    ctx.lineCap = ctx.lineJoin = 'round';
    draw(ctx);
    const px = ctx.getImageData(0, 0, heat.w, heat.h).data;
    this.bed = Uint8Array.from({ length: heat.w * heat.h }, (_, i) => +(px[i * 4] > 70));
    this.wet = new Float32Array(this.bed.length);
  }

  get running() {
    return this.runs.length > 0;
  }

  /** Start at the nearest channel. `reach` and `speed` are in CSS pixels, and pixels a second. */
  start(x: number, y: number, reach: number, speed: number): boolean {
    const { w, h, cell } = this.heat;
    let best = -1, d = (60 / cell) ** 2;
    const cx = x / cell, cy = y / cell;
    for (let j = Math.max(0, Math.floor(cy - 60 / cell)); j < Math.min(h, cy + 60 / cell); j++)
      for (let i = Math.max(0, Math.floor(cx - 60 / cell)); i < Math.min(w, cx + 60 / cell); i++) {
        const e = (i + 0.5 - cx) ** 2 + (j + 0.5 - cy) ** 2;
        if (this.bed[j * w + i] && e < d) (d = e), (best = j * w + i);
      }
    if (best < 0) return false;
    if (this.runs.length > 3) this.runs.shift();
    this.runs.push({ dist: new Float64Array(this.bed.length).fill(Infinity), heap: [[0, best]], front: 0, reach: reach / cell, speed: speed / cell / 60 });
    this.runs.at(-1)!.dist[best] = 0;
    return true;
  }

  step() {
    const { w, h, t } = this.heat, { bed, wet } = this;
    for (const r of this.runs) {
      // Slows as it spreads and cools.
      r.front += r.speed * (1 - 0.6 * Math.min(1, r.front / r.reach));
      while (r.heap.length && r.heap[0][0] <= r.front) {
        const [d, i] = pop(r.heap);
        if (d > r.dist[i]) continue;
        wet[i] = 1;
        this.onReach?.(i);
        const x = i % w, y = (i / w) | 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy, j = ny * w + nx;
          if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= w || ny >= h || !bed[j]) continue;
          const nd = d + (dx && dy ? 1.4142 : 1);
          if (nd < r.dist[j] && nd < r.reach) (r.dist[j] = nd), push(r.heap, [nd, j]);
        }
      }
    }
    this.runs = this.runs.filter((r) => r.heap.length && r.front < r.reach);
    for (let i = 0; i < wet.length; i++) if (wet[i] > 0) {
      const v = 0.3 + 0.68 * wet[i];
      if (t[i] < v) t[i] += (v - t[i]) * 0.6;
      wet[i] -= this.dry * (wet[i] > 0.75 ? 0.6 : 1);
      if (wet[i] < 0) wet[i] = 0;
    }
  }
}

function push(h: [number, number][], v: [number, number]) {
  let i = h.push(v) - 1;
  for (let p; i > 0 && h[(p = (i - 1) >> 1)][0] > h[i][0]; i = p) [h[i], h[p]] = [h[p], h[i]];
}
function pop(h: [number, number][]): [number, number] {
  const top = h[0], last = h.pop()!;
  if (h.length) {
    h[0] = last;
    for (let i = 0; ; ) {
      const l = 2 * i + 1, r = l + 1;
      let m = i;
      if (l < h.length && h[l][0] < h[m][0]) m = l;
      if (r < h.length && h[r][0] < h[m][0]) m = r;
      if (m === i) break;
      [h[i], h[m]] = [h[m], h[i]];
      i = m;
    }
  }
  return top;
}
