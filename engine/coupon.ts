// Trust, measured. A workshop makes a few test pieces, someone measures them, and the scatter
// says which tolerance grades it can hold. No brand, no inspection visit, no paperwork.
//
// ISO 286 scales every tolerance by i(D), so features of different sizes speak the same
// language. In those units the shop has a bias mu and a spread sigma; the gauge adds its own
// error. A grid posterior over (mu, sigma) gives the yield at each grade, with honest doubt.

import { normCdf } from './num.ts';

/** ISO 286 tolerance unit in micrometres for a size in mm. */
export function unit(d: number): number {
  return 0.45 * Math.cbrt(d) + 0.001 * d;
}
export const GRADES = [6, 7, 8, 9, 10, 11, 12] as const;
export type Grade = (typeof GRADES)[number];
const WIDTH: Record<Grade, number> = { 6: 10, 7: 16, 8: 25, 9: 40, 10: 64, 11: 100, 12: 160 };
/** Full tolerance band in micrometres. */
export const band = (d: number, g: Grade) => WIDTH[g] * unit(d);

export const GAUGES = {
  caliper: { name: 'Vernier caliper, 0.02 mm', error: 18 },
  micrometer: { name: 'Micrometer, 0.01 mm', error: 4 },
  bore: { name: 'Dial bore gauge', error: 4 },
  cmm: { name: 'Coordinate measuring machine', error: 2 },
} as const;
export type Gauge = keyof typeof GAUGES;

export interface Reading {
  /** design size, mm */
  size: number;
  /** measured size, mm */
  got: number;
  gauge: Gauge;
}

export interface Verdict {
  n: number;
  /** posterior mean bias and spread, in ISO tolerance units */
  bias: number;
  spread: number;
  grades: { grade: Grade; expected: number; sure: number }[];
  /** finest grade with at least 90% good parts, at 90% confidence */
  holds: Grade | null;
  /** finest grade this gauge could ever certify at these sizes */
  gaugeLimit: Grade | null;
}

const SPREADS = Array.from({ length: 70 }, (_, i) => 0.4 * Math.pow(150, i / 69));

export function judge(readings: Reading[], need = 0.9, confidence = 0.9): Verdict {
  const data = readings.filter((r) => r.size > 0 && Number.isFinite(r.got)).map((r) => {
    const i = unit(r.size);
    return { y: ((r.got - r.size) * 1000) / i, noise: GAUGES[r.gauge].error / i };
  });
  const biases = Array.from({ length: 81 }, (_, i) => (i - 40) * 1.5);
  // Prior: spread flat in log scale, bias normal with a standard deviation of 20 units.
  const post: { mu: number; sigma: number; w: number }[] = [];
  let top = -Infinity;
  for (const sigma of SPREADS) for (const mu of biases) {
    let l = -0.5 * (mu / 20) ** 2;
    for (const { y, noise } of data) {
      const s2 = sigma * sigma + noise * noise;
      l -= 0.5 * Math.log(s2) + (0.5 * (y - mu) ** 2) / s2;
    }
    top = Math.max(top, l);
    post.push({ mu, sigma, w: l });
  }
  let sum = 0;
  for (const p of post) sum += p.w = Math.exp(p.w - top);
  const mean = (f: (p: { mu: number; sigma: number }) => number) => post.reduce((a, p) => a + p.w * f(p), 0) / sum;

  const grades = GRADES.map((grade) => {
    const h = WIDTH[grade] / 2;
    const yields = post.map((p) => ({ y: normCdf((h - p.mu) / p.sigma) - normCdf((-h - p.mu) / p.sigma), w: p.w }));
    const expected = yields.reduce((a, v) => a + v.w * v.y, 0) / sum;
    yields.sort((a, b) => a.y - b.y);
    let acc = 0, sure = 0;
    for (const v of yields) {
      acc += v.w;
      sure = v.y;
      if (acc >= (1 - confidence) * sum) break;
    }
    return { grade, expected, sure };
  });
  // A gauge must be at least four times finer than the band it judges.
  const noise = data.length ? Math.max(...data.map((d) => d.noise)) : Infinity;
  return {
    n: data.length, bias: mean((p) => p.mu), spread: mean((p) => p.sigma), grades,
    holds: data.length >= 5 ? (grades.find((g) => g.sure >= need && WIDTH[g.grade] >= 4 * noise)?.grade ?? null) : null,
    gaugeLimit: GRADES.find((g) => WIDTH[g] >= 4 * noise) ?? null,
  };
}

/** The test pieces. Any lathe can make T1 in under an hour from a scrap end of bar. */
export const COUPONS = {
  T1: {
    title: 'Turned test piece', stock: 'EN8 or mild steel bar, 40 mm diameter, 85 mm long', cap: 'turn',
    features: [
      { id: 'A', name: 'Diameter 36', size: 36, gauge: 'micrometer' },
      { id: 'B', name: 'Diameter 25', size: 25, gauge: 'micrometer' },
      { id: 'C', name: 'Diameter 16', size: 16, gauge: 'micrometer' },
      { id: 'D', name: 'Diameter 10', size: 10, gauge: 'micrometer' },
      { id: 'E', name: 'Bore 12', size: 12, gauge: 'bore' },
      { id: 'F', name: 'Shoulder length 60', size: 60, gauge: 'caliper' },
    ],
  },
  M1: {
    title: 'Milled test piece', stock: 'Mild steel flat, 65 x 45 x 25 mm', cap: 'mill',
    features: [
      { id: 'A', name: 'Length 60', size: 60, gauge: 'micrometer' },
      { id: 'B', name: 'Width 40', size: 40, gauge: 'micrometer' },
      { id: 'C', name: 'Height 20', size: 20, gauge: 'micrometer' },
      { id: 'D', name: 'Slot 12', size: 12, gauge: 'bore' },
      { id: 'E', name: 'Hole pitch 40', size: 40, gauge: 'caliper' },
      { id: 'F', name: 'Hole 10', size: 10, gauge: 'bore' },
    ],
  },
  S1: {
    title: 'Sheet test piece', stock: '2 mm CR sheet, 120 x 60 mm', cap: 'bend',
    features: [
      { id: 'A', name: 'Leg 50', size: 50, gauge: 'caliper' },
      { id: 'B', name: 'Leg 40', size: 40, gauge: 'caliper' },
      { id: 'C', name: 'Width 60', size: 60, gauge: 'caliper' },
      { id: 'D', name: 'Hole pitch 30', size: 30, gauge: 'caliper' },
      { id: 'E', name: 'Hole 8', size: 8, gauge: 'caliper' },
    ],
  },
} as const satisfies Record<string, { title: string; stock: string; cap: string; features: readonly { id: string; name: string; size: number; gauge: Gauge }[] }>;
export type CouponId = keyof typeof COUPONS;
