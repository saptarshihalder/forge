// Exact minimisation of a submodular set function, with a certificate.
//
// Two stages. First shrink the problem with the diminishing-returns rule: an element that helps
// even when added to the smallest candidate set belongs in the answer, and one that hurts even
// when removed from the largest does not. Whatever is left goes to the Fujishige-Wolfe
// minimum-norm-point algorithm.
//
// The certificate: for any point x of the base polytope, F(S) >= sum of the negative parts of x,
// for every S. When our answer reaches that bound, nothing can beat it.

export interface SetFunction {
  n: number;
  /**
   * Start at the set `base`, add `order` one element at a time, and write each marginal change to
   * `out`. Returns the value at `base`.
   */
  chain(base: Uint8Array, order: ArrayLike<number>, out: Float64Array): number;
}

export interface Minimum {
  set: Uint8Array;
  value: number;
  /** value minus the proven lower bound. Zero, up to rounding, means provably optimal. */
  gap: number;
  /** elements the shrinking step could not settle */
  hard: number;
  iterations: number;
}

/**
 * Smallest value of F over sets between `low` and `high`. When several sets tie, returns the
 * largest of them, which is also unique.
 */
export function minimise(F: SetFunction, low?: Uint8Array, high?: Uint8Array): Minimum {
  const L = low ? low.slice() : new Uint8Array(F.n);
  const U = high ? high.slice() : new Uint8Array(F.n).fill(1);
  const one = new Float64Array(1);
  const free = () => {
    const out: number[] = [];
    for (let i = 0; i < F.n; i++) if (U[i] && !L[i]) out.push(i);
    return out;
  };

  for (let moved = true; moved; ) {
    moved = false;
    for (const i of free()) {
      const at = F.chain(L, [i], one), eps = 1e-10 * (1 + Math.abs(at));
      if (one[0] <= eps) {
        L[i] = 1;
        moved = true;
        continue;
      }
      U[i] = 0;
      F.chain(U, [i], one);
      if (one[0] > eps) moved = true;
      else U[i] = 1;
    }
  }

  const E = free(), m = E.length, scratch = new Float64Array(m);
  if (!m) return { set: L, value: F.chain(L, [], scratch), gap: 0, hard: 0, iterations: 0 };

  // Greedy vertex of the base polytope for a given order of the free elements.
  let base = 0;
  const vertex = (order: ArrayLike<number>): Float64Array => {
    base = F.chain(L, Array.from(order, (j) => E[j]), scratch);
    const v = new Float64Array(m);
    for (let i = 0; i < m; i++) v[order[i]] = scratch[i];
    return v;
  };

  const first = vertex(E.map((_, j) => j));
  const hull = new Hull(m, first);
  let x: Float64Array = first.slice();
  let best = { value: Infinity, order: Int32Array.from(E, (_, j) => j), size: 0 };
  let bound = -Infinity, iterations = 0, size = Math.abs(base);
  for (const v of first) size += Math.abs(v);
  const tol = 1e-10 * (1 + size);

  for (; iterations < 40 * m + 400; iterations++) {
    // The vertex that lies furthest towards the origin, and the best set among its prefixes.
    const order = Int32Array.from(E, (_, j) => j).sort((a, b) => x[a] - x[b] || a - b);
    const q = vertex(order);
    let sum = 0, min = 0, prefix = 0;
    for (let i = 0; i < m; i++) {
      sum += q[order[i]];
      if (sum <= min + tol) {
        min = Math.min(min, sum);
        prefix = i + 1;
      }
    }
    if (min < best.value - tol || (min <= best.value + tol && prefix > best.size))
      best = { value: Math.min(min, best.value), order, size: prefix };

    let negative = 0, xx = 0, xq = 0;
    for (let i = 0; i < m; i++) {
      if (x[i] < 0) negative += x[i];
      xx += x[i] * x[i];
      xq += x[i] * q[i];
    }
    bound = Math.max(bound, negative);
    // Settled when the bound meets the best set and every tie has been resolved.
    if (best.value - bound <= tol && xx - xq <= 1e-13 * xx) break;
    if (xx - xq <= 1e-15 * (xx + tol)) break;
    if (!hull.add(q)) break;
    x = hull.nearest();
  }

  const set = L.slice();
  for (let i = 0; i < best.size; i++) set[E[best.order[i]]] = 1;
  return { set, value: base + best.value, gap: Math.max(0, best.value - bound), hard: m, iterations };
}

/**
 * A growing and shrinking set of points, and the point of their convex hull nearest the origin.
 * Keeps the Cholesky factor R of (scale + p_i . p_j), so each change costs k^2, not k^3.
 */
class Hull {
  private points: Float64Array[] = [];
  private weights: number[] = [];
  private R: Float64Array;
  private readonly cap: number;
  private readonly scale: number;
  private readonly m: number;

  constructor(m: number, first: Float64Array) {
    this.m = m;
    this.cap = m + 3;
    this.R = new Float64Array(this.cap * this.cap);
    let s = 0;
    for (const v of first) s += v * v;
    this.scale = s || 1;
    this.add(first);
    this.weights = [1];
  }

  /** False when the point adds no new direction, which means the search has converged. */
  add(p: Float64Array): boolean {
    const { R, cap, m, points } = this, k = points.length;
    if (k >= m + 1) return false;
    let own = this.scale;
    for (let i = 0; i < m; i++) own += p[i] * p[i];
    let rest = own;
    for (let i = 0; i < k; i++) {
      let s = this.scale;
      const v = points[i];
      for (let j = 0; j < m; j++) s += v[j] * p[j];
      for (let j = 0; j < i; j++) s -= R[j * cap + i] * R[j * cap + k];
      s /= R[i * cap + i];
      R[i * cap + k] = s;
      rest -= s * s;
    }
    if (rest <= 1e-14 * own) return false;
    R[k * cap + k] = Math.sqrt(rest);
    points.push(p);
    this.weights.push(0);
    return true;
  }

  private remove(c: number) {
    const { R, cap } = this, k = this.points.length;
    this.points.splice(c, 1);
    this.weights.splice(c, 1);
    for (let j = c + 1; j < k; j++) for (let i = 0; i <= j; i++) R[i * cap + j - 1] = R[i * cap + j];
    // Rotate the leftover sub-diagonal away.
    for (let i = c; i < k - 1; i++) {
      const a = R[i * cap + i], b = R[(i + 1) * cap + i], h = Math.hypot(a, b);
      if (!h) continue;
      const cs = a / h, sn = b / h;
      for (let j = i; j < k - 1; j++) {
        const u = R[i * cap + j], v = R[(i + 1) * cap + j];
        R[i * cap + j] = cs * u + sn * v;
        R[(i + 1) * cap + j] = cs * v - sn * u;
      }
      R[(i + 1) * cap + i] = 0;
    }
  }

  /** Weights, summing to one, of the nearest point in the affine hull. */
  private affine(): Float64Array {
    const { R, cap } = this, k = this.points.length, a = new Float64Array(k);
    for (let i = 0; i < k; i++) {
      let s = 1;
      for (let j = 0; j < i; j++) s -= R[j * cap + i] * a[j];
      a[i] = s / R[i * cap + i];
    }
    for (let i = k - 1; i >= 0; i--) {
      let s = a[i];
      for (let j = i + 1; j < k; j++) s -= R[i * cap + j] * a[j];
      a[i] = s / R[i * cap + i];
    }
    let total = 0;
    for (const v of a) total += v;
    for (let i = 0; i < k; i++) a[i] /= total;
    return a;
  }

  nearest(): Float64Array {
    const eps = 1e-11;
    for (;;) {
      const a = this.affine(), w = this.weights;
      let theta = 1, drop = -1;
      for (let i = 0; i < a.length; i++)
        if (a[i] <= eps && w[i] > a[i]) {
          const t = w[i] / (w[i] - a[i]);
          if (t < theta) (theta = t), (drop = i);
        }
      for (let i = 0; i < a.length; i++) w[i] += theta * (a[i] - w[i]);
      if (drop < 0) break;
      for (let i = w.length - 1; i >= 0; i--) if ((i === drop || w[i] <= eps) && w.length > 1) this.remove(i);
    }
    const x = new Float64Array(this.m);
    let total = 0;
    for (const w of this.weights) total += w;
    this.points.forEach((p, k) => {
      const w = this.weights[k] / total;
      for (let i = 0; i < x.length; i++) x[i] += w * p[i];
    });
    return x;
  }
}
