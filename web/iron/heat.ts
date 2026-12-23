// Heat in a plate: it conducts, it radiates away, and sources feed it.

import { blur } from './relief.ts';

export class Heat {
  readonly w: number;
  readonly h: number;
  /** CSS pixels per cell */
  readonly cell: number;
  /** temperature, 0 to 1 */
  readonly t: Float32Array;
  /** what each cell is being heated towards, and how firmly it is held there */
  readonly aim: Float32Array;
  readonly grip: Float32Array;
  /** how readily each cell passes heat on; 1 is solid iron */
  readonly flow: Float32Array;
  /** temperature, near glow, far glow, spare */
  readonly texture: Float32Array;
  conduct = 0.14;
  cool = 0.006;
  private next: Float32Array;
  private near: Float32Array;
  private far: Float32Array;
  /** hottest cell after the last step */
  peak = 0;
  /** total movement in the last step, to know when to rest */
  change = 0;

  constructor(cssW: number, cssH: number, cell: number) {
    this.cell = cell;
    this.w = Math.max(8, Math.ceil(cssW / cell));
    this.h = Math.max(8, Math.ceil(cssH / cell));
    const n = this.w * this.h, make = () => new Float32Array(n);
    [this.t, this.aim, this.grip, this.flow, this.next, this.near, this.far] = [make(), make(), make(), make().fill(1), make(), make(), make()];
    this.texture = new Float32Array(n * 4);
  }

  index(x: number, y: number): number {
    const c = Math.min(this.w - 1, Math.max(0, Math.floor(x / this.cell))), r = Math.min(this.h - 1, Math.max(0, Math.floor(y / this.cell)));
    return r * this.w + c;
  }

  /** Touch a disc of cells around a point given in CSS pixels. */
  disc(x: number, y: number, radius: number, f: (i: number, d: number) => void) {
    const { w, h, cell } = this, r = radius / cell, cx = x / cell - 0.5, cy = y / cell - 0.5;
    for (let j = Math.max(0, Math.ceil(cy - r)); j <= Math.min(h - 1, cy + r); j++)
      for (let i = Math.max(0, Math.ceil(cx - r)); i <= Math.min(w - 1, cx + r); i++) {
        const d = Math.hypot(i - cx, j - cy) / Math.max(r, 1e-6);
        if (d <= 1) f(j * w + i, d);
      }
  }

  /** Pour heat in at a point. */
  strike(x: number, y: number, radius: number, temperature: number) {
    this.t[this.index(x, y)] = Math.max(this.t[this.index(x, y)], temperature);
    this.disc(x, y, radius, (i, d) => (this.t[i] = Math.max(this.t[i], temperature * (1 - d * d * 0.6))));
  }

  step() {
    const { w, h, t, next, aim, grip, flow, conduct, cool } = this;
    let peak = 0, change = 0;
    for (let y = 0, i = 0; y < h; y++)
      for (let x = 0; x < w; x++, i++) {
        const v = t[i], k = flow[i];
        const l = x ? i - 1 : i, r = x < w - 1 ? i + 1 : i, u = y ? i - w : i, d = y < h - 1 ? i + w : i;
        let n = v + conduct * ((t[l] - v) * Math.min(k, flow[l]) + (t[r] - v) * Math.min(k, flow[r]) + (t[u] - v) * Math.min(k, flow[u]) + (t[d] - v) * Math.min(k, flow[d]));
        n -= cool * v * (0.35 + v);
        const g = grip[i];
        if (g > 0) n += (aim[i] - n) * g;
        if (n < 0.0004) n = 0;
        next[i] = n;
        change += Math.abs(n - v);
        if (n > peak) peak = n;
      }
    t.set(next);
    this.peak = peak;
    this.change = change;
  }

  /** Fill the texture the shader reads. */
  pack(nearPx: number, farPx: number): Float32Array {
    const { w, h, t, near, far, texture, cell } = this;
    near.set(t);
    blur(near, w, h, nearPx / cell / 2, 2);
    far.set(near);
    blur(far, w, h, farPx / cell / 2, 2);
    for (let i = 0; i < t.length; i++) {
      texture[4 * i] = t[i];
      texture[4 * i + 1] = near[i];
      texture[4 * i + 2] = far[i];
    }
    return texture;
  }
}
