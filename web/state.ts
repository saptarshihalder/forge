import { computed, effect, signal } from '@preact/signals';
import { setUp, type Curve } from '../engine/ladder.ts';
import type { Goal } from '../engine/world.ts';
import { beliefs, world } from './data.ts';
import { solve, STOPS, type Message, type Planned } from './solve.ts';

const asked = new URLSearchParams(location.search);
const pick = (key: string, ok: (v: string) => boolean, otherwise: string) => (ok(asked.get(key) ?? '') ? asked.get(key)! : otherwise);

export const home = signal(pick('at', (v) => world.districts.some((d) => d.id === v), 'howrah'));
export const goal = signal(pick('goal', (v) => ['value', 'jobs', 'imports'].includes(v), 'value') as Goal);
export const stop = signal(Math.max(0, STOPS.indexOf(Number(pick('lakh', (v) => STOPS.includes(Number(v)) && v !== '', '5')))));
/** Empty means all forty. */
export const product = signal(pick('make', (v) => world.products.some((p) => p.id === v) || (asked.has('make') && !v), 'cooker'));

export const district = computed(() => world.district(home.value));
export const budget = computed(() => STOPS[stop.value]);
export const chance = computed(() => beliefs()[district.value.index]);
export const problem = computed(() => setUp(world, chance.value, { goal: goal.value }));

export interface Solution {
  district: string;
  goal: Goal;
  rungs: { cost: number; value: number; added: number[] }[];
  popular: Curve;
  cheapest: Curve;
  plans: (Planned | undefined)[];
}
export const solution = signal<Solution | null>(null);
/** The plan for the chosen budget, or the nearest smaller one while the solver catches up. */
export const chosen = computed(() => {
  const s = solution.value;
  if (!s) return null;
  for (let i = stop.value; i >= 0; i--) if (s.plans[i]) return s.plans[i]!;
  return null;
});

let id = 0, worker: Worker | null | undefined;
function take(m: Message & { id: number }, d: string, g: Goal) {
  if (m.id !== id) return;
  if (m.kind === 'ladder') solution.value = { district: d, goal: g, rungs: m.rungs, popular: m.popular, cheapest: m.cheapest, plans: [] };
  else if (solution.value) {
    const plans = solution.value.plans.slice();
    plans[m.stop] = m.plan;
    solution.value = { ...solution.value, plans };
  }
}
/** Without a worker, solve here in small pieces. */
function here(d: string, g: Goal, mine: number) {
  const it = solve(d, g);
  const next = () => {
    const { value, done } = it.next();
    if (done || mine !== id) return;
    take({ id: mine, ...value }, d, g);
    setTimeout(next, 4);
  };
  setTimeout(next, 30);
}
effect(() => {
  const d = home.value, g = goal.value, mine = ++id;
  if (worker === undefined) {
    try {
      worker = new Worker(new URL('./solver.worker.ts', import.meta.url), { type: 'module' });
      worker.onerror = () => {
        worker = null;
        here(home.peek(), goal.peek(), id);
      };
    } catch {
      worker = null;
    }
  }
  if (!worker) return here(d, g, mine);
  worker.onmessage = ({ data }) => take(data, home.peek(), goal.peek());
  worker.postMessage({ id: mine, district: d, goal: g });
});

// A link to this page carries the choices with it.
effect(() => {
  const q = new URLSearchParams({ at: home.value, lakh: String(budget.value), goal: goal.value, make: product.value });
  if (id > 1 || location.search) try {
    history.replaceState(null, '', `?${q}${location.hash}`);
  } catch { /* some embeds forbid it */ }
});
