// Plates share one hidden WebGL canvas; each visible one is drawn there and copied into the page.
// That keeps a long page of ironwork to a single graphics context.

import { GLOW, heatCss } from './glow.ts';
import { Heat } from './heat.ts';
import { Relief, blur } from './relief.ts';
import { IRON, VERTEX } from './shader.ts';
import { Sparks } from './sparks.ts';

export interface PlateOptions {
  /** draw the casting; called again on resize */
  relief(r: Relief, w: number, h: number): void;
  /** CSS pixels per heat cell */
  cell?: number;
  /** height of a full-strength relief, CSS pixels */
  depth?: number;
  /** corner radius, or omit for a plate that fills its box edge to edge */
  round?: number;
  /** 1 when heat should sit in the hollows like liquid */
  pool?: number;
  rust?: number;
  haze?: number;
  near?: number;
  far?: number;
  /** set up heat sources after (re)building */
  ready?(p: Plate): void;
  /** called each simulation step, 60 a second */
  tick?(p: Plate, time: number): void;
  /** draw on top with ordinary canvas calls */
  overlay?(ctx: CanvasRenderingContext2D, p: Plate): void;
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const reducedMotion = () => calm.matches;

class Stage {
  readonly gl: WebGL2RenderingContext | null;
  private readonly canvas = document.createElement('canvas');
  private readonly at = new Map<string, WebGLUniformLocation | null>();
  private readonly plates = new Set<Plate>();
  private readonly seen: IntersectionObserver;
  private frame = 0;
  private last = 0;
  private slow = 0;
  /** drops on machines that cannot keep up */
  quality = 1;

  constructor() {
    const gl = (this.gl = this.canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'high-performance' }));
    this.seen = new IntersectionObserver((es) => es.forEach((e) => {
      const p = [...this.plates].find((x) => x.canvas === e.target);
      if (p) (p.visible = e.isIntersecting), p.visible && this.wake();
    }), { rootMargin: '80px' });
    if (!gl) return;
    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, IRON));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    gl.bindVertexArray(gl.createVertexArray());
    const count = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < count; i++) {
      const u = gl.getActiveUniform(prog, i)!;
      this.at.set(u.name, gl.getUniformLocation(prog, u.name));
    }
    ['uRelief', 'uHeat', 'uGrain', 'uGlow'].forEach((n, i) => gl.uniform1i(this.at.get(n)!, i));
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, GRAIN, GRAIN, 0, gl.RGBA, gl.UNSIGNED_BYTE, grain());
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const glow = this.texture();
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, glow);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, GLOW.length / 4, 1, 0, gl.RGBA, gl.FLOAT, GLOW);
  }

  texture(): WebGLTexture {
    const gl = this.gl!, t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }

  add(p: Plate) {
    this.plates.add(p);
    this.seen.observe(p.canvas);
  }
  remove(p: Plate) {
    this.plates.delete(p);
    this.seen.unobserve(p.canvas);
  }
  wake() {
    if (!this.frame) this.frame = requestAnimationFrame(this.tick);
  }
  each(f: (p: Plate) => void) {
    this.plates.forEach(f);
  }

  private tick = (now: number) => {
    this.frame = 0;
    const dt = Math.min(100, now - (this.last || now));
    this.last = now;
    let busy = false;
    for (const p of this.plates) if (p.visible && p.built) busy = p.advance(now, dt) || busy;
    if (busy && dt > 30 && this.quality > 0.5 && document.visibilityState === 'visible') {
      if (++this.slow > 45) (this.quality *= 0.8), (this.slow = 0), this.plates.forEach((p) => p.resized());
    } else if (this.slow > 0) this.slow--;
    if (busy) this.wake();
    else this.last = 0;
  };

  private drawFlat(p: Plate) {
    const { ctx, heat, canvas } = p;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(p.flat!, 0, 0, canvas.width, canvas.height);
    ctx.setTransform(canvas.width / p.w, 0, 0, canvas.height / p.h, 0, 0);
    const small = document.createElement('canvas'), image = new ImageData(heat.w, heat.h);
    small.width = heat.w;
    small.height = heat.h;
    heat.t.forEach((t, i) => {
      const [r, g, b] = heatCss(t).match(/\d+/g)!.map(Number);
      image.data.set([r, g, b, 200 * Math.min(1, Math.max(0, t - 0.1) * 5)], i * 4);
    });
    small.getContext('2d')!.putImageData(image, 0, 0);
    ctx.drawImage(small, 0, 0, heat.w * heat.cell, heat.h * heat.cell);
  }

  draw(p: Plate, now: number) {
    if (!this.gl) return this.drawFlat(p);
    const gl = this.gl, { width: w, height: h } = p.canvas, c = this.canvas;
    if (c.width < w || c.height < h) (c.width = Math.max(c.width, w)), (c.height = Math.max(c.height, h));
    // Draw in the top-left corner of the shared canvas.
    gl.viewport(0, c.height - h, w, h);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, p.reliefTexture!);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, p.heatTexture!);
    const { heat, options: o } = p;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, heat.w, heat.h, 0, gl.RGBA, gl.FLOAT, heat.pack(o.near ?? 16, o.far ?? 70));
    const u = (n: string, ...v: number[]) => {
      const l = this.at.get(n);
      if (l) (gl as unknown as Record<string, (l: WebGLUniformLocation, ...v: number[]) => void>)[`uniform${v.length}f`](l, ...v);
    };
    u('uSize', p.w, p.h);
    u('uStep', 1 / p.reliefW, 1 / p.reliefH);
    u('uOrigin', p.origin, p.origin * 0.37);
    u('uLamp', p.lamp.x, p.lamp.y, 130, p.lamp.on);
    u('uTime', reducedMotion() ? 0 : now / 1000);
    u('uDepth', o.depth ?? 7);
    u('uPool', o.pool ?? 0);
    u('uHaze', reducedMotion() ? 0 : (o.haze ?? 5));
    u('uRound', o.round ?? -1);
    u('uRust', o.rust ?? 1);
    u('uDpr', w / p.w);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, c.height - h, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const ctx = p.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(c, 0, 0, w, h, 0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(w / p.w, 0, 0, h / p.h, 0, 0);
  }
}

let shared: Stage | undefined;
export const stage = () => (shared ??= new Stage());
if (import.meta.env.DEV) Object.assign(window, { stage });

const GRAIN = 512;

/** Tiling noise: slope of fine sand in red and green, two slow cloud patterns in blue and alpha. */
function grain(): Uint8Array {
  const N = GRAIN, n = N * N;
  let s = 7;
  const rand = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0) / 4294967296;
  const cloud = (periods: number[]) => {
    const out = new Float32Array(n);
    let gain = 1;
    for (const p of periods) {
      const g = Float32Array.from({ length: p * p }, rand);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const fx = (x / N) * p, fy = (y / N) * p, ix = Math.floor(fx), iy = Math.floor(fy);
        const sm = (t: number) => t * t * (3 - 2 * t), u = sm(fx - ix), v = sm(fy - iy), at = (a: number, b: number) => g[(b % p) * p + (a % p)];
        out[y * N + x] += gain * ((at(ix, iy) * (1 - u) + at(ix + 1, iy) * u) * (1 - v) + (at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u) * v);
      }
      gain *= 0.55;
    }
    const lo = out.reduce((a, b) => Math.min(a, b)), hi = out.reduce((a, b) => Math.max(a, b));
    return out.map((v) => (v - lo) / (hi - lo));
  };
  const sand = Float32Array.from({ length: n }, rand), pits = cloud([64, 128]);
  blur(sand, N, N, 1, 1);
  const height = sand.map((v, i) => v * 2.2 + Math.pow(pits[i], 3) * 1.6);
  const a = cloud([5, 11, 23, 47, 97]), b = cloud([3, 8, 19, 41]), out = new Uint8Array(n * 4);
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round(255 * v)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, at = (dx: number, dy: number) => height[((y + dy + N) % N) * N + ((x + dx + N) % N)];
    out.set([byte(0.5 + 0.55 * (at(1, 0) - at(-1, 0))), byte(0.5 + 0.55 * (at(0, 1) - at(0, -1))), byte(a[i]), byte(b[i])], i * 4);
  }
  return out;
}

export class Plate {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly options: PlateOptions;
  readonly sparks = new Sparks();
  readonly lamp = { x: 0, y: 0, on: 0, want: 0 };
  readonly origin = Math.random() * 900;
  heat!: Heat;
  w = 0;
  h = 0;
  reliefW = 1;
  reliefH = 1;
  reliefTexture: WebGLTexture | null = null;
  heatTexture: WebGLTexture | null = null;
  /** the plate drawn flat, for browsers without WebGL2 */
  flat: HTMLCanvasElement | null = null;
  visible = false;
  built = false;
  /** keep drawing even when nothing seems to change */
  lively = false;
  private carry = 0;
  private still = 0;
  private idle = 0;
  private readonly watch: ResizeObserver;
  private pending = 0;

  constructor(canvas: HTMLCanvasElement, options: PlateOptions) {
    this.canvas = canvas;
    this.options = options;
    this.ctx = canvas.getContext('2d')!;
    this.watch = new ResizeObserver(() => {
      clearTimeout(this.pending);
      this.pending = window.setTimeout(() => this.resized(), this.built ? 120 : 0);
    });
    this.watch.observe(canvas);
    stage().add(this);
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const r = canvas.getBoundingClientRect();
      Object.assign(this.lamp, { x: e.clientX - r.left, y: e.clientY - r.top, want: 1 });
      this.wake();
    };
    (canvas.parentElement ?? canvas).addEventListener('pointermove', move);
    (canvas.parentElement ?? canvas).addEventListener('pointerleave', () => ((this.lamp.want = 0), this.wake()));
  }

  resized() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (w < 8 || h < 8) return;
    const dpr = Math.min(devicePixelRatio || 1, w * h > 700000 ? 1.5 : 2) * stage().quality;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    if (w !== this.w || h !== this.h || !this.built) {
      this.w = w;
      this.h = h;
      this.rebuild();
    }
    this.wake();
  }

  /** Recast the plate. Heat starts cold. */
  rebuild() {
    const { w, h, options: o } = this, gl = stage().gl;
    if (!w) return;
    if (!gl) {
      this.flat = document.createElement('canvas');
      this.flat.width = this.canvas.width;
      this.flat.height = this.canvas.height;
      const c = this.flat.getContext('2d')!;
      c.scale(this.flat.width / w, this.flat.height / h);
      c.fillStyle = '#2a2d2f';
      c.beginPath();
      c.roundRect(0, 0, w, h, o.round ?? 0);
      c.fill();
      c.lineCap = c.lineJoin = 'round';
      const add = (amount: number, _: number, draw: (c: CanvasRenderingContext2D) => void) => {
        c.save();
        c.fillStyle = c.strokeStyle = amount > 0 ? '#5a5f61' : '#1b1d1f';
        draw(c);
        c.restore();
      };
      o.relief({ add } as unknown as Relief, w, h);
      this.heat = new Heat(w, h, o.cell ?? 5);
      this.built = true;
      return o.ready?.(this);
    }
    const scale = Math.min(Math.min(devicePixelRatio || 1, 1.5), Math.sqrt(2.4e6 / (w * h)));
    const r = new Relief(w, h, scale);
    o.relief(r, w, h);
    this.reliefTexture ??= stage().texture();
    this.heatTexture ??= stage().texture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.reliefTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, r.w, r.h, 0, gl.RG, gl.FLOAT, r.pack());
    [this.reliefW, this.reliefH] = [r.w, r.h];
    this.heat = new Heat(w, h, o.cell ?? 5);
    this.built = true;
    this.still = 0;
    o.ready?.(this);
  }

  wake() {
    this.still = 0;
    stage().wake();
  }

  /** Run the simulation ahead without drawing. */
  skip(seconds: number) {
    let t = performance.now();
    for (let i = 0; i < seconds * 60; i++) {
      this.options.tick?.(this, (t += 1000 / 60));
      this.heat.step();
      this.sparks.step();
    }
    this.wake();
  }

  /** Returns whether another frame is wanted. */
  advance(now: number, dt: number): boolean {
    const o = this.options;
    this.carry = Math.min(this.carry + dt, 80);
    let steps = 0;
    while (this.carry >= 1000 / 60) {
      this.carry -= 1000 / 60;
      o.tick?.(this, now);
      this.heat.step();
      this.sparks.step();
      steps++;
    }
    this.lamp.on += (this.lamp.want - this.lamp.on) * Math.min(1, dt / 120);
    const moving = this.lively || this.sparks.count > 0 || this.heat.change > 0.002 * this.heat.w || Math.abs(this.lamp.want - this.lamp.on) > 0.01 || this.lamp.want > 0;
    this.still = moving ? 0 : this.still + 1;
    // Embers still flicker when nothing else is happening, at a gentler rate.
    const ember = !moving && this.heat.peak > 0.12 && !reducedMotion();
    if (moving || this.still < 4 || (ember && (this.idle = (this.idle + 1) % 3) === 0) || !steps) {
      stage().draw(this, now);
      o.overlay?.(this.ctx, this);
      this.sparks.draw(this.ctx);
    }
    return moving || this.still < 6 || ember;
  }

  destroy() {
    this.watch.disconnect();
    stage().remove(this);
    const gl = stage().gl;
    if (gl) gl.deleteTexture(this.reliefTexture), gl.deleteTexture(this.heatTexture);
  }
}
