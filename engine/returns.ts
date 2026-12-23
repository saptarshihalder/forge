// What a district or country plan really costs and really earns.
//
// The planner counts the missing machines. That is the key, not the house: to use what it
// unlocks, somebody must also pay for ordinary machines, sheds, steel and unpaid bills, find
// buyers, and accept that some sales are taken from another Indian factory. The ratios are from
// the Annual Survey of Industries 2023-24, metal products, electrical, machinery and vehicles
// together (NIC 25, 27, 28, 29). The shares sold, new and already owned are our guesses.

import type { World } from './world.ts';

export const ASI = {
  source: 'Annual Survey of Industries 2023-24, Statement 5A, NIC 25, 27, 28 and 29',
  /** each per rupee of yearly output */
  fixed: 0.193, stock: 0.143, added: 0.1875,
  /** emoluments per rupee of value added, all industries, 2024-25 */
  wages: 0.298,
  /** wages per worker, Rs lakh a year, 2024-25 */
  wage: 2.28,
};

export interface Scenario {
  name: 'low' | 'likely' | 'high';
  /** share of the possible extra sales that is really won */
  sold: number;
  /** share of those sales that is new to India rather than moved from another maker */
  fresh: number;
  /** value added per rupee of output */
  added: number;
  /** share of the ordinary machines the workshops already own */
  owned: number;
}
export const SCENARIOS: Scenario[] = [
  { name: 'low', sold: 0.1, fresh: 0.5, added: 0.15, owned: 0.2 },
  { name: 'likely', sold: 0.3, fresh: 0.7, added: ASI.added, owned: 0.5 },
  { name: 'high', sold: 0.6, fresh: 0.85, added: 0.22, owned: 0.7 },
];
export const YEARS = 10;
/** What the money could earn elsewhere, allowing for risk. */
export const RATE = 0.14;
const RAMP = [0.25, 0.6, 1];

export interface Returns {
  name: Scenario['name'];
  /** all in Rs lakh, a year unless said otherwise */
  sales: number;
  added: number;
  /** value added that India did not have before */
  fresh: number;
  wages: number;
  /** jobs those new wages would pay for */
  jobs: number;
  /** left after wages, before interest, wear and tax */
  surplus: number;
  /** once: the missing machines, ordinary machines and sheds, steel and unpaid bills */
  key: number;
  plant: number;
  stock: number;
  /** ten years of surplus less everything put in, in today's money */
  npv: number;
  /** years until the surplus has paid everything back, or Infinity */
  payback: number;
}

/** `sales` is the extra output a year if every line ran full and sold out; `key` the price of the missing machines. */
export function returns(sales: number, key: number, s: Scenario): Returns {
  const sold = sales * s.sold, added = sold * s.added, wages = added * ASI.wages, surplus = added - wages, plant = sold * ASI.fixed * (1 - s.owned), stock = sold * ASI.stock;
  const put = key + plant + stock;
  let npv = -put, back = -put, payback = Infinity;
  for (let y = 1; y <= YEARS; y++) {
    const cash = surplus * (RAMP[y - 1] ?? 1);
    npv += cash / (1 + RATE) ** y;
    if (payback === Infinity && back + cash >= 0) payback = y - 1 + -back / cash;
    back += cash;
  }
  // Stock is sold off at the end.
  npv += stock / (1 + RATE) ** YEARS;
  return { name: s.name, sales: sold, added, fresh: added * s.fresh, wages, jobs: (wages * s.fresh) / ASI.wage, surplus, key, plant, stock, npv, payback };
}

/** Low, likely and high together. */
export const outlook = (sales: number, key: number) => SCENARIOS.map((s) => returns(sales, key, s)) as [Returns, Returns, Returns];

/** Output a year, Rs lakh, if every product a place can make ran full and sold out. `chances` is one per product. */
export const output = (world: World, chances: ArrayLike<number>) => world.products.reduce((a, p, i) => a + (chances[i] * p.units * p.price) / 1e5, 0);
