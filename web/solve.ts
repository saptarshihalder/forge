// Works through one district: its ladder first, then the best plan at every stop on the slider.

import { ladder, plan, ruleOfThumb, setUp, type Curve } from '../engine/ladder.ts';
import type { Goal } from '../engine/world.ts';
import { beliefs, world } from './data.ts';

/** Slider stops, Rs lakh: twenty thousand rupees to five crore. */
export const STOPS = [0, 0.2, 0.3, 0.5, 0.7, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 125, 150, 200, 250, 300, 400, 500];

export interface Planned {
  set: Uint8Array;
  cost: number;
  value: number;
  ceiling: number;
}
export type Message =
  | { kind: 'ladder'; rungs: { cost: number; value: number; added: number[] }[]; popular: Curve; cheapest: Curve }
  | { kind: 'plan'; stop: number; plan: Planned };

export function* solve(district: string, goal: Goal): Generator<Message> {
  const P = setUp(world, beliefs()[world.district(district).index], { goal });
  const L = ladder(P);
  yield {
    kind: 'ladder', rungs: L.rungs.map(({ cost, value, added }) => ({ cost, value, added })),
    popular: ruleOfThumb(P, 'popular'), cheapest: ruleOfThumb(P, 'cheapest'),
  };
  let before: Uint8Array | undefined;
  for (let stop = 0; stop < STOPS.length; stop++) {
    const p = plan(P, L, STOPS[stop], { starts: 12, seeds: before ? [before] : [] });
    before = p.set;
    yield { kind: 'plan', stop, plan: { set: p.set, cost: p.cost, value: p.value, ceiling: p.ceiling } };
  }
}
