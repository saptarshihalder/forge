// Money. Workshops owe each other in circles: A waits for B, B waits for C, C waits for A.
// Every circle can be cancelled today, with no cash and no bank.
//
// Take each firm's net position, which must not change, and find the smallest set of debts on
// the existing links that still delivers it. That is a minimum-cost flow; everything else
// cancels. The result is the most debt that can be removed by set-off alone.

export interface Debt {
  from: string;
  to: string;
  /** rupees; kept in whole paise internally */
  amount: number;
  ref?: string;
}

export interface Cleared {
  debts: (Debt & { cleared: number; left: number })[];
  before: number;
  after: number;
  firms: { name: string; owes: number; owed: number; cancelled: number }[];
}

interface Arc {
  to: number;
  cap: number;
  cost: number;
  back: number;
}

class Flow {
  readonly adj: Arc[][];
  constructor(n: number) {
    this.adj = Array.from({ length: n }, () => []);
  }
  arc(a: number, b: number, cap: number, cost: number): Arc {
    const fwd: Arc = { to: b, cap, cost, back: this.adj[b].length };
    this.adj[b].push({ to: a, cap: 0, cost: -cost, back: this.adj[a].length });
    this.adj[a].push(fwd);
    return fwd;
  }
  /** Push up to `limit` from s to t along cheapest paths. Stops early once a path costs `ceiling` or more. */
  send(s: number, t: number, limit = Infinity, ceiling = Infinity): { flow: number; cost: number } {
    const n = this.adj.length, dist = new Float64Array(n);
    let flow = 0, cost = 0;
    while (flow < limit) {
      // Bellman-Ford with a queue. Costs are small integers, so this settles quickly.
      dist.fill(Infinity);
      dist[s] = 0;
      const queue = [s], waiting = new Uint8Array(n);
      for (let h = 0; h < queue.length; h++) {
        const u = queue[h];
        waiting[u] = 0;
        for (const a of this.adj[u]) if (a.cap > 0 && dist[u] + a.cost < dist[a.to]) {
          dist[a.to] = dist[u] + a.cost;
          if (!waiting[a.to]) (waiting[a.to] = 1), queue.push(a.to);
        }
      }
      if (dist[t] >= ceiling || dist[t] === Infinity) break;
      // Fill every cheapest path at once.
      const it = new Int32Array(n), on = new Uint8Array(n);
      const push = (u: number, f: number): number => {
        if (u === t) return f;
        on[u] = 1;
        for (; it[u] < this.adj[u].length; it[u]++) {
          const a = this.adj[u][it[u]];
          if (a.cap <= 0 || on[a.to] || dist[u] + a.cost !== dist[a.to]) continue;
          const g = push(a.to, Math.min(f, a.cap));
          if (g > 0) {
            a.cap -= g;
            this.adj[a.to][a.back].cap += g;
            on[u] = 0;
            return g;
          }
        }
        on[u] = 0;
        return 0;
      };
      for (let g; flow < limit && (g = push(s, limit - flow)) > 0; ) (flow += g), (cost += g * dist[t]);
    }
    return { flow, cost };
  }
}

export function clear(debts: Debt[]): Cleared {
  const names = [...new Set(debts.flatMap((d) => [d.from, d.to]))], id = new Map(names.map((n, i) => [n, i]));
  const paise = debts.map((d) => Math.round(d.amount * 100));
  const net = new Float64Array(names.length);
  debts.forEach((d, i) => {
    net[id.get(d.from)!] += paise[i];
    net[id.get(d.to)!] -= paise[i];
  });
  const s = names.length, t = s + 1, g = new Flow(names.length + 2);
  const arcs = debts.map((d, i) => (d.from === d.to ? null : g.arc(id.get(d.from)!, id.get(d.to)!, paise[i], 1)));
  net.forEach((v, i) => (v > 0 ? g.arc(s, i, v, 0) : v < 0 && g.arc(i, t, -v, 0)));
  g.send(s, t);

  const out = debts.map((d, i) => {
    const left = arcs[i] ? paise[i] - arcs[i]!.cap : 0;
    return { ...d, left: left / 100, cleared: (paise[i] - left) / 100 };
  });
  const sum = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) * 100) / 100;
  return {
    debts: out, before: sum(out.map((d) => d.amount)), after: sum(out.map((d) => d.left)),
    firms: names.map((name) => ({
      name,
      owes: sum(out.filter((d) => d.from === name).map((d) => d.amount)),
      owed: sum(out.filter((d) => d.to === name).map((d) => d.amount)),
      cancelled: sum(out.filter((d) => d.from === name).map((d) => d.cleared)),
    })).sort((a, b) => b.cancelled - a.cancelled),
  };
}

/**
 * What is left after clearing runs in chains, so cash placed at the head of a chain pays off
 * every link behind it. Given `cash` to lend, how much debt can it settle, and who gets it?
 */
export function bridge(cleared: Cleared, cash: number): { settled: number; used: number; loans: { firm: string; amount: number }[] } {
  const rest = cleared.debts.filter((d) => d.left > 0 && d.from !== d.to);
  const names = [...new Set(rest.flatMap((d) => [d.from, d.to]))], id = new Map(names.map((n, i) => [n, i]));
  const s = names.length, t = s + 1, g = new Flow(names.length + 2);
  for (const d of rest) g.arc(id.get(d.from)!, id.get(d.to)!, Math.round(d.left * 100), -1);
  const doors = names.map((_, i) => {
    g.arc(i, t, Infinity, 0);
    return g.arc(s, i, 1e15, 0);
  });
  const r = g.send(s, t, Math.round(cash * 100), 0);
  return {
    settled: -r.cost / 100, used: r.flow / 100,
    loans: doors.map((d, i) => ({ firm: names[i], amount: (1e15 - d.cap) / 100 })).filter((l) => l.amount > 0).sort((a, b) => b.amount - a.amount),
  };
}

/** One side's word on what is owed. */
export interface Claim extends Debt {
  by: 'debtor' | 'creditor';
}
export interface Agreed extends Debt {
  /** who has confirmed it; when the two sides differ, the smaller figure counts */
  said: 'both' | 'debtor' | 'creditor' | 'differ';
}

const same = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

/** Both ends of a bill will often report it. Count it once, at the figure both accept. */
export function agree(claims: Claim[]): Agreed[] {
  const spelt = new Map<string, string>(), pairs = new Map<string, { from: string; to: string; debtor?: number; creditor?: number }>();
  const known = (n: string) => spelt.get(same(n)) ?? (spelt.set(same(n), n.trim()), n.trim());
  for (const c of claims) {
    if (!same(c.from) || !same(c.to) || same(c.from) === same(c.to) || !(c.amount > 0)) continue;
    const id = `${same(c.from)}\n${same(c.to)}`, p = pairs.get(id) ?? { from: known(c.from), to: known(c.to) };
    p[c.by] = (p[c.by] ?? 0) + c.amount;
    pairs.set(id, p);
  }
  return [...pairs.values()].map(({ from, to, debtor, creditor }) => ({
    from, to, amount: Math.min(debtor ?? Infinity, creditor ?? Infinity),
    said: debtor === undefined ? 'creditor' : creditor === undefined ? 'debtor' : debtor === creditor ? 'both' : 'differ',
  }));
}

/** Firms joined by cancelled bills. Each group must sign together, or not at all. */
export function circles(c: Cleared): string[][] {
  const next = new Map<string, Set<string>>();
  const join = (a: string, b: string) => next.set(a, (next.get(a) ?? new Set()).add(b));
  for (const d of c.debts) if (d.cleared > 0) join(d.from, d.to), join(d.to, d.from);
  const seen = new Set<string>(), out: string[][] = [];
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const group = [start];
    seen.add(start);
    for (const f of group) for (const g of next.get(f)!) if (!seen.has(g)) seen.add(g), group.push(g);
    out.push(group);
  }
  return out;
}

/** debtor, creditor, amount[, bill number]. A header row is optional; Rs, commas and quotes are fine. */
export function parseDebts(csv: string): { debts: Debt[]; errors: string[] } {
  const debts: Debt[] = [], errors: string[] = [];
  csv.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const cells = (line.match(/("([^"]|"")*"|[^,\t]*)([,\t]|$)/g) ?? []).map((c) => c.replace(/[,\t]$/, '').replace(/^"|"$/g, '').replace(/""/g, '"').trim());
    const amount = Number((cells[2] ?? '').replace(/(rs\.?|₹|,|\s)/gi, ''));
    if (cells.length < 3 || !cells[0] || !cells[1] || !(amount > 0)) {
      if (i > 0 || /\d/.test(cells[2] ?? '')) errors.push(`Line ${i + 1}: expected "who owes, to whom, amount".`);
      return;
    }
    if (cells[0] === cells[1]) return void errors.push(`Line ${i + 1}: ${cells[0]} cannot owe itself.`);
    debts.push({ from: cells[0], to: cells[1], amount, ref: cells[3] || undefined });
  });
  return { debts, errors };
}
