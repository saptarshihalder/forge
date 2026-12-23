import { SEARCH, cost, value, type Problem } from '../engine/ladder.ts';
import { loadWorld } from '../engine/load.ts';
import { rng } from '../engine/num.ts';

export const world = loadWorld();

/** A small random problem that brute force can solve. */
export function smallProblem(seed: number, n = 10, products = 7): Problem {
  const r = rng(`small ${seed}`);
  const q = Float64Array.from({ length: n }, () => 0.02 + 0.97 * r());
  const price = Float64Array.from({ length: n }, () => 1 + 60 * r());
  const saving = new Float64Array(n), needs: number[][] = [];
  for (let k = 0; k < n; k++) {
    const js = k > 1 && r() < 0.5 ? [...new Set([r.int(k), r.int(k)])] : [];
    needs.push(js);
    if (js.length) saving[k] = price[k] * (0.3 + 0.5 * r());
  }
  const list = Array.from({ length: products }, (_, i) => ({
    id: `p${i}`, worth: 20 + 400 * r(), req: [...new Set(Array.from({ length: 2 + r.int(5) }, () => r.int(n)))],
  }));
  const usedBy: number[][] = Array.from({ length: n }, () => []), toolFor: number[][] = Array.from({ length: n }, () => []);
  list.forEach((p, i) => p.req.forEach((k) => usedBy[k].push(i)));
  needs.forEach((js, k) => js.forEach((j) => toolFor[j].push(k)));
  return { n, q, price, saving, needs, products: list, usedBy, toolFor };
}

export function bits(mask: number, n: number): Uint8Array {
  return Uint8Array.from({ length: n }, (_, i) => (mask >> i) & 1);
}

export function everySet(P: Problem): { set: Uint8Array; cost: number; value: number }[] {
  return Array.from({ length: 1 << P.n }, (_, m) => {
    const set = bits(m, P.n);
    return { set, cost: cost(P, set), value: value(P, set) };
  });
}

export const close = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol * (1 + Math.abs(a) + Math.abs(b));
export { SEARCH };
