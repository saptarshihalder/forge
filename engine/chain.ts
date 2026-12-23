// Industry as a Markov chain. The states are the 64 capabilities. From each one, a part moves to
// whatever step comes next, with the odds seen across the products being made. At every step it
// may also stop, because nobody within reach can do the work.
//
// That makes an absorbing chain, and one linear solve answers two questions: of all the parts
// that set out, how many arrive, and where do the rest stop?

import type { Product, Step } from './lang.ts';
import type { Capability, World } from './world.ts';

export interface Chain {
  n: number;
  /** chance a part begins at each capability */
  start: Float64Array;
  /** next[i * n + j]: chance that j follows i */
  next: Float64Array;
  /** chance that i is the last step */
  end: Float64Array;
  /** average place in the journey, 0 at the first step and 1 at the last */
  when: Float64Array;
}

/** The whole journey of each part: its own steps, then assembly, tests and paperwork. */
export function journeys(p: Product): Step[][] {
  const fit = p.ship.filter((s) => s.any.includes('fit')), rest = p.ship.filter((s) => !s.any.includes('fit'));
  return p.parts.map((part) => [...part.route, ...fit, ...p.tests, ...rest]);
}

/**
 * Every product counts equally, and so does every part within it. Where a step has alternatives,
 * `share` says how to split between them; by default evenly.
 */
export function chainOf(world: World, products: Product[], share?: (caps: number[]) => number[]): Chain {
  const n = world.caps.length, start = new Float64Array(n), next = new Float64Array(n * n), end = new Float64Array(n), when = new Float64Array(n), seen = new Float64Array(n);
  for (const p of products) {
    const all = journeys(p).filter((j) => j.length);
    for (const j of all) {
      const w = 1 / (products.length * all.length);
      const at = j.map((s) => {
        const caps = s.any.map((id) => world.cap(id).index), f = share?.(caps) ?? caps.map(() => 1 / caps.length);
        return caps.map((k, i) => [k, f[i]] as const).filter(([, x]) => x > 0);
      });
      at.forEach((here, i) => {
        for (const [k, f] of here) {
          seen[k] += w * f;
          when[k] += w * f * (at.length > 1 ? i / (at.length - 1) : 0.5);
          if (i === 0) start[k] += w * f;
          if (i === at.length - 1) end[k] += w * f;
          else for (const [m, g] of at[i + 1]) next[k * n + m] += w * f * g;
        }
      });
    }
  }
  for (let i = 0; i < n; i++) {
    if (!seen[i]) continue;
    when[i] /= seen[i];
    end[i] /= seen[i];
    for (let j = 0; j < n; j++) next[i * n + j] /= seen[i];
  }
  return { n, start, next, end, when };
}

export interface Walk {
  /** share of parts that finish */
  finish: number;
  /** expected arrivals at each capability, per part that sets out */
  visits: Float64Array;
  /** share of parts that stop at each capability */
  stuck: Float64Array;
}

/** `q[i]` is the chance that step i can be done. */
export function walk(c: Chain, q: ArrayLike<number>): Walk {
  // Arrivals: v[j] = start[j] + sum over i of v[i] q[i] next[i, j].
  const { n } = c, a = new Float64Array(n * (n + 1));
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) a[j * (n + 1) + i] = (i === j ? 1 : 0) - q[i] * c.next[i * n + j];
    a[j * (n + 1) + n] = c.start[j];
  }
  const visits = solve(a, n), stuck = visits.map((v, i) => v * (1 - q[i]));
  return { finish: visits.reduce((s, v, i) => s + v * q[i] * c.end[i], 0), visits, stuck };
}

/** Share of parts that would finish if one step were made certain, for every step. */
export function ifCertain(c: Chain, q: ArrayLike<number>): Float64Array {
  return Float64Array.from({ length: c.n }, (_, k) => walk(c, Float64Array.from(q, (x, i) => (i === k ? 1 : x))).finish);
}

/** Gaussian elimination with partial pivoting on an n by n+1 table. */
function solve(a: Float64Array, n: number): Float64Array {
  const w = n + 1;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r * w + c]) > Math.abs(a[p * w + c])) p = r;
    if (p !== c) for (let k = c; k < w; k++) [a[c * w + k], a[p * w + k]] = [a[p * w + k], a[c * w + k]];
    for (let r = c + 1; r < n; r++) {
      const f = a[r * w + c] / a[c * w + c];
      if (f) for (let k = c; k < w; k++) a[r * w + k] -= f * a[c * w + k];
    }
  }
  const x = new Float64Array(n);
  for (let r = n - 1; r >= 0; r--) {
    let s = a[r * w + n];
    for (let k = r + 1; k < n; k++) s -= a[r * w + k] * x[k];
    x[r] = s / a[r * w + r];
  }
  return x;
}

/** Six plain stages. All but a few moves between steps go forward through them. */
export const STAGES = ['shape', 'cut', 'coat', 'wire', 'fit', 'test'] as const;
export type Stage = (typeof STAGES)[number];

/** Steps that belong with a different stage than the rest of their family. */
const MOVED: Record<string, Stage> = {
  fit: 'fit', gas: 'fit', pcb: 'wire', smt: 'wire', code: 'wire', harden: 'cut', carb: 'cut', induct: 'cut',
  tool: 'shape', wire: 'shape', spring: 'shape', lam: 'shape', braze: 'shape',
};
const HOME: Record<string, Stage> = { pour: 'shape', sheet: 'shape', board: 'shape', machine: 'cut', precise: 'cut', skin: 'coat', copper: 'wire', prove: 'test' };
export const stageOf = (c: Pick<Capability, 'id' | 'family'>): Stage => MOVED[c.id] ?? HOME[c.family];

/** Whole numbers out of 100 that still add to 100: how many stop at each stage, and how many finish. */
export function outOf100(shares: number[]): number[] {
  const whole = shares.map((x) => Math.floor(100 * x + 1e-9)), spare = 100 - whole.reduce((a, b) => a + b, 0);
  shares.map((x, i) => [100 * x - whole[i], i]).sort((a, b) => b[0] - a[0]).slice(0, spare).forEach(([, i]) => whole[i]++);
  return whole;
}
