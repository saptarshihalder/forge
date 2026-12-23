import { useMemo } from 'preact/hooks';
import { Iron } from '../iron/Iron.tsx';
import type { PlateOptions } from '../iron/plate.ts';

// World Bank, manufacturing value added as a share of GDP, 2025.
const SHARES = [['China', 24.7], ['Vietnam', 24.5], ['India', 13.5]] as const;
const TOP = 25;

export function Gap() {
  const options = useMemo((): PlateOptions => {
    const bar = (i: number, w: number, h: number) => ({ x: 22, y: (h / 3) * i + h / 6, w: w - 44, r: Math.min(22, h / 9) });
    return {
      cell: 4, depth: 7, round: 14, pool: 1, haze: 4, near: 12, far: 60,
      relief(r, w, h) {
        r.add(-1.1, 4, (c) => SHARES.forEach((_, i) => {
          const b = bar(i, w, h);
          c.beginPath();
          c.roundRect(b.x, b.y - b.r, b.w, b.r * 2, b.r);
          c.fill();
        }));
      },
      ready(p) {
        const { heat, w, h } = p;
        heat.conduct = 0.1;
        heat.cool = 0.02;
        heat.flow.fill(0.1);
        SHARES.forEach(([, v], i) => {
          const b = bar(i, w, h), end = b.x + b.w * (v / TOP);
          for (let j = 0; j < heat.t.length; j++) {
            const x = ((j % heat.w) + 0.5) * heat.cell, y = (((j / heat.w) | 0) + 0.5) * heat.cell;
            if (Math.abs(y - b.y) > b.r - 1 || x < b.x + 2 || x > end) continue;
            heat.flow[j] = 1;
            heat.aim[j] = 0.8;
            heat.grip[j] = 0.0001;
          }
        });
      },
      tick(p, now) {
        // Fill from the left, once it can be seen.
        const s = (p as { began?: number }).began ??= now, { heat } = p, front = ((now - s) / 1400) * p.w;
        if (front > p.w * 1.2) return;
        for (let j = 0; j < heat.t.length; j++) if (heat.grip[j] && ((j % heat.w) + 0.5) * heat.cell < front) heat.grip[j] = 0.12;
        p.lively = front < p.w * 1.15;
      },
    };
  }, []);
  return (
    <section class="gap red">
      <div class="wrap gap-in">
        <div>
          <h2>China and Vietnam earn a quarter of their income in factories. India earns under a seventh.</h2>
          <p>
            The usual cure is one enormous new plant. But India already has the lathes, the furnaces and the people who know
            how to use them, spread over thousands of small workshops. Most can’t finish a product alone. Here is why.
          </p>
        </div>
        <figure class="bars">
          <div class="bars-plate"><Iron options={options} class="fill" /></div>
          <ul>
            {SHARES.map(([name, v]) => <li><span>{name}</span> <b>{v}%</b></li>)}
          </ul>
          <figcaption>Manufacturing as a share of GDP, 2025. World Bank.</figcaption>
        </figure>
      </div>
    </section>
  );
}
