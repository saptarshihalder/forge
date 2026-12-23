// Height maps, drawn like stencils. Each layer is painted white on black with ordinary canvas
// calls, softened into a bevel, and added to or cut from the surface.

type Draw = (ctx: CanvasRenderingContext2D) => void;

/** Three box blurs in each direction: close to a Gaussian, and fast at any radius. */
export function blur(a: Float32Array, w: number, h: number, radius: number, passes = 3): void {
  const r = Math.max(0, Math.round(radius));
  if (!r) return;
  const n = 1 / (2 * r + 1), line = new Float32Array(Math.max(w, h));
  const run = (start: number, step: number, len: number) => {
    let s = a[start] * (r + 1);
    for (let i = 1; i <= r; i++) s += a[start + step * Math.min(i, len - 1)];
    for (let i = 0; i < len; i++) {
      line[i] = s * n;
      s += a[start + step * Math.min(i + r + 1, len - 1)] - a[start + step * Math.max(i - r, 0)];
    }
    for (let i = 0; i < len; i++) a[start + step * i] = line[i];
  };
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) run(y * w, 1, w);
    for (let x = 0; x < w; x++) run(x, w, h);
  }
}

export class Relief {
  readonly w: number;
  readonly h: number;
  /** relief pixels per CSS pixel */
  readonly scale: number;
  readonly data: Float32Array;
  private readonly ctx: CanvasRenderingContext2D;

  constructor(cssW: number, cssH: number, scale: number) {
    this.scale = scale;
    this.w = Math.max(2, Math.round(cssW * scale));
    this.h = Math.max(2, Math.round(cssH * scale));
    this.data = new Float32Array(this.w * this.h);
    const c = document.createElement('canvas');
    c.width = this.w;
    c.height = this.h;
    this.ctx = c.getContext('2d', { willReadFrequently: true })!;
  }

  /** Raise (or, with a negative amount, sink) whatever `draw` paints. `bevel` is in CSS pixels. */
  add(amount: number, bevel: number, draw: Draw): this {
    const { ctx, w, h } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.fillStyle = ctx.strokeStyle = '#fff';
    ctx.lineCap = ctx.lineJoin = 'round';
    draw(ctx);
    const px = ctx.getImageData(0, 0, w, h).data, layer = new Float32Array(w * h);
    for (let i = 0; i < layer.length; i++) layer[i] = px[i * 4] / 255;
    blur(layer, w, h, (bevel * this.scale) / 3);
    for (let i = 0; i < layer.length; i++) this.data[i] += amount * layer[i];
    return this;
  }

  /** Height, and height averaged over a wide neighbourhood, interleaved for the shader. */
  pack(wide = 9): Float32Array {
    const { w, h, data } = this, around = data.slice(), out = new Float32Array(w * h * 2);
    blur(around, w, h, wide * this.scale, 2);
    for (let i = 0; i < data.length; i++) {
      out[2 * i] = data[i];
      out[2 * i + 1] = around[i];
    }
    return out;
  }
}
