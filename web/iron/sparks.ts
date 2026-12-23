import { heatCss } from './glow.ts';

/** Sparks: they fly, fall, bounce once or twice, and die. Drawn as short streaks. */
export class Sparks {
  private x: number[] = [];
  private y: number[] = [];
  private vx: number[] = [];
  private vy: number[] = [];
  private life: number[] = [];

  get count() {
    return this.x.length;
  }

  burst(x: number, y: number, n: number, speed = 5) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * (0.25 + Math.random() ** 2 * 1.5);
      this.x.push(x), this.y.push(y), this.vx.push(Math.cos(a) * s), this.vy.push(Math.sin(a) * s - speed * 0.45), this.life.push(0.6 + 0.4 * Math.random());
    }
  }

  step() {
    for (let i = this.x.length - 1; i >= 0; i--) {
      this.x[i] += this.vx[i];
      this.y[i] += this.vy[i];
      this.vx[i] *= 0.965;
      this.vy[i] = this.vy[i] * 0.965 + 0.11;
      if ((this.life[i] -= 0.016) <= 0) for (const a of [this.x, this.y, this.vx, this.vy, this.life]) (a[i] = a[a.length - 1]), a.pop();
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    if (!this.count) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < this.x.length; i++) {
      const l = Math.max(0, this.life[i]);
      ctx.strokeStyle = heatCss(0.35 + 0.65 * l, Math.min(1, l * 2));
      ctx.lineWidth = 0.8 + 1.1 * l;
      ctx.beginPath();
      ctx.moveTo(this.x[i], this.y[i]);
      ctx.lineTo(this.x[i] - this.vx[i] * 2.2, this.y[i] - this.vy[i] * 2.2);
      ctx.stroke();
    }
    ctx.restore();
  }
}
