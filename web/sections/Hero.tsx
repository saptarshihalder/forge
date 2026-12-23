import { useMemo, useRef } from 'preact/hooks';
import { requirements } from '../../engine/lang.ts';
import { beliefs, world } from '../data.ts';
import { Iron } from '../iron/Iron.tsx';
import { reducedMotion, type Plate, type PlateOptions } from '../iron/plate.ts';
import { Pour } from '../iron/pour.ts';
import type { Relief } from '../iron/relief.ts';
import { borders, country, fit, place, type Fit } from '../map.ts';
import { channels } from '../network.ts';

/** Expected number of the 40 products each district could make today. */
export const ready = () => beliefs().map((q) => world.products.reduce((a, p) =>
  a + requirements(p).reduce((b, any) => b * Math.max(...any.map((id) => q[world.cap(id).index])), 1), 0));

const LABELS: [string, number, number, CanvasTextAlign][] = [
  ['howrah', 12, 16, 'left'], ['ludhiana', -10, -9, 'right'], ['rajkot', 2, 22, 'center'], ['coimbatore', -11, 5, 'right'],
  ['belagavi', -12, 5, 'right'], ['bhopal', 10, -8, 'left'], ['hyderabad', 12, 4, 'left'], ['kanpur', 11, -6, 'left'], ['kamrup', 0, -12, 'center'],
];

export function Hero() {
  const plate = useRef<Plate | null>(null), flow = useRef<Pour | null>(null);
  const wrap = useRef<HTMLElement>(null), cast = useRef<HTMLDivElement>(null), map = useRef<HTMLDivElement>(null);
  const options = useMemo((): PlateOptions => {
    let f: Fit = { x: 0, y: 0, s: 1 }, type = { x: 0, y: 0, size: 10 }, pour: Pour, spots: [number, number][] = [], began = 0;
    const rest = ready(), top = Math.max(...rest);
    const box = (el: HTMLElement) => {
      const a = wrap.current!.getBoundingClientRect(), b = el.getBoundingClientRect();
      return { x: b.left - a.left, y: b.top - a.top, w: b.width, h: b.height };
    };
    const letters = (ctx: CanvasRenderingContext2D) => {
      ctx.font = `800 expanded ${type.size}px 'Anek Latin Variable'`;
      ctx.textBaseline = 'alphabetic';
      ctx.fillText('FORGE', type.x, type.y);
    };
    const runners = (width: number) => (ctx: CanvasRenderingContext2D) => {
      ctx.lineWidth = width;
      ctx.beginPath();
      for (const [i, j] of channels) ctx.moveTo(...spots[i]), ctx.lineTo(...spots[j]);
      ctx.stroke();
      // The spill: one channel leaves the country and feeds the letters.
      const m = ctx.measureText.bind(ctx);
      ctx.font = `800 expanded ${type.size}px 'Anek Latin Variable'`;
      const wide = m('FORGE').width, gate = type.y + type.size * 0.1;
      const beside = f.x > type.x + wide;
      const [sx, sy] = spots[world.district(beside ? 'jamnagar' : 'thiruvananthapuram').index];
      ctx.lineWidth = width * 1.25;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      if (beside) ctx.bezierCurveTo(sx - 60, sy, type.x + wide + 50, gate, type.x + wide - type.size * 0.1, gate);
      else ctx.bezierCurveTo(sx, sy + 40, type.x + wide * 0.5, gate + 26, type.x + wide * 0.5, gate);
      ctx.moveTo(type.x + wide - type.size * 0.1, gate);
      ctx.lineTo(type.x + type.size * 0.1, gate);
      let x = type.x;
      for (const c of 'FORGE') {
        const cw = m(c).width, at = x + (c === 'F' ? type.size * 0.16 : c === 'R' ? type.size * 0.16 : cw * 0.5);
        ctx.moveTo(at, gate);
        ctx.lineTo(at, type.y - type.size * 0.08);
        x += cw;
      }
      ctx.stroke();
    };
    return {
      cell: 4.5, depth: 7, pool: 1, haze: 7, near: 15, far: 90,
      relief(r: Relief, w, h) {
        const b = box(map.current!), c = box(cast.current!);
        f = fit(b.x, b.y, b.w, b.h);
        spots = world.districts.map((d) => place(f, d.lon, d.lat));
        const probe = document.createElement('canvas').getContext('2d')!;
        probe.font = `800 expanded 100px 'Anek Latin Variable'`;
        type = { size: Math.min((c.w / probe.measureText('FORGE').width) * 100, c.h * 1.32), x: c.x, y: 0 };
        type.y = c.y + c.h * 0.5 + type.size * 0.34;
        type.x -= type.size * 0.055;
        r.add(1, 3.4, (ctx) => (ctx.beginPath(), country(ctx, f), ctx.fill('nonzero')));
        r.add(-0.22, 1, (ctx) => ((ctx.lineWidth = 1.1), ctx.beginPath(), borders(ctx, f), ctx.stroke()));
        r.add(-0.75, 1.6, runners(3.4));
        r.add(-1.3, 3, letters);
        r.add(0.5, 1.6, (ctx) => {
          ctx.beginPath();
          spots.forEach(([x, y], i) => (ctx.moveTo(x, y), ctx.arc(x, y, 3 + 4.2 * Math.sqrt(rest[i] / top), 0, 7)));
          ctx.fill();
        });
        // A foundry's border: a raised lip with bolts at the corners.
        if (w > 900) {
          r.add(0.8, 2, (ctx) => ((ctx.lineWidth = 5), ctx.beginPath(), ctx.roundRect(16, 16, w - 32, h - 32, 22), ctx.stroke()));
          r.add(1.1, 4, (ctx) => {
            ctx.beginPath();
            for (const [x, y] of [[44, 44], [w - 44, 44], [44, h - 44], [w - 44, h - 44]]) ctx.moveTo(x, y), ctx.arc(x, y, 9, 0, 7);
            ctx.fill();
          });
        }
      },
      ready(p: Plate) {
        const { heat } = p;
        heat.conduct = 0.1;
        heat.cool = 0.02;
        pour = new Pour(heat, (ctx) => (runners(Math.max(3.4, heat.cell * 1.15))(ctx), letters(ctx)));
        spots.forEach(([x, y], i) => {
          const s = Math.sqrt(rest[i] / top);
          heat.disc(x, y, 3 + 5 * s, (c, d) => ((heat.aim[c] = (0.42 + 0.42 * s) * (1 - 0.2 * d)), (heat.grip[c] = s > 0.1 ? 0.4 : 0)));
        });
        flow.current = pour;
        const typeMask = new Pour(heat, letters);
        typeMask.bed.forEach((v, i) => v && ((heat.aim[i] = 0.6), (heat.grip[i] = 0)));
        pour.onReach = (i) => typeMask.bed[i] && (heat.grip[i] = 0.16);
        began = 0;
        if (reducedMotion()) {
          typeMask.bed.forEach((v, i) => v && (heat.grip[i] = 0.16));
          for (let i = 0; i < 200; i++) heat.step();
        }
      },
      tick(p, now) {
        began ||= now;
        if (!reducedMotion() && began > 0 && now - began > 700) {
          const [x, y] = spots[world.district('howrah').index];
          p.sparks.burst(x, y, 60, 5);
          p.heat.strike(x, y, 16, 1);
          pour.start(x, y, 6000, 420);
          began = -1;
        }
        pour.step();
        p.lively = pour.running;
      },
      overlay(ctx) {
        if (f.s < 420) return;
        ctx.font = "500 13px 'Anek Latin Variable'";
        ctx.lineWidth = 4;
        ctx.lineJoin = 'round';
        for (const [id, dx, dy, align] of LABELS) {
          const d = world.district(id), [x, y] = spots[d.index];
          ctx.textAlign = align;
          const name = id === 'kamrup' ? 'Guwahati' : id === 'kanpur' ? 'Kanpur' : d.name;
          ctx.strokeStyle = 'rgb(24 26 28 / 0.8)';
          ctx.strokeText(name, x + dx, y + dy);
          ctx.fillStyle = '#eceeea';
          ctx.fillText(name, x + dx, y + dy);
        }
      },
    };
  }, []);

  const strike = (e: PointerEvent) => {
    const p = plate.current;
    if (!p || (e.target as HTMLElement).closest('a,button,p,h1')) return;
    const r = p.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    p.heat.strike(x, y, 20, 1);
    p.sparks.burst(x, y, 46, 5.5);
    flow.current?.start(x, y, 500, 420);
    p.wake();
  };

  return (
    <section class="hero" ref={wrap} onPointerDown={strike}>
      <Iron options={options} onPlate={(p) => (plate.current = p)} class="fill" />
      <div class="hero-in">
        <div class="hero-copy">
          <div class="cast" ref={cast} role="img" aria-label="Forge" />
          <h1>India already has the factory. It’s in pieces.</h1>
          <p>
            A lathe in Howrah, a foundry in Belagavi, a winding shop in Coimbatore. Forge works out what they could make
            together, which missing machine would unlock the most, and where the first rupee should go.
          </p>
          <p class="hero-act">
            <a class="btn" href="field.html#make">What can my workshop make?</a>
            <a class="btn quiet" href="#product">See how it works</a>
          </p>
        </div>
        <div class="hero-map" ref={map} />
      </div>
    </section>
  );
}
