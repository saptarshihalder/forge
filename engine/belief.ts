// What does a district probably have? No registry says, so Forge keeps a belief and lets field
// visits correct it.
//
// Each kind of workshop owns each capability at some unknown rate r ~ Beta(a, b). With N such
// shops the chance that not one of them has it is E[(1-r)^N], which has a closed form. A survey
// of m shops that finds h owners moves the rate to Beta(a+h, b+m-h).

import { lgamma } from './num.ts';
import type { District, Letter, World } from './world.ts';

export const PRIOR: Record<Letter, number> = { core: 1.5, common: 0.6, some: 0.22, rare: 0.07 };
export const PRIOR_B = 2;
/** Workshops own surprising things. Anything not listed for a type still gets this much. */
export const PRIOR_UNLISTED = 0.004;

/** E[(1-r)^n] for r ~ Beta(a, b). */
export function chanceNone(a: number, b: number, n: number): number {
  if (n <= 0) return 1;
  return Math.exp(lgamma(b + n) + lgamma(a + b) - lgamma(b) - lgamma(a + b + n));
}

/** Results from walking into workshops: how many were visited, and how many had each capability. */
export interface Survey {
  type: string;
  visited: number;
  found: Record<string, number>;
}

/** Chance that each capability exists somewhere in the district, in capability order. */
export function believe(world: World, district: District, surveys: Survey[] = []): Float64Array {
  const none = new Float64Array(world.caps.length).fill(1);
  const visits = new Map<string, { m: number; found: Map<string, number> }>();
  for (const s of surveys) {
    const v = visits.get(s.type) ?? { m: 0, found: new Map<string, number>() };
    v.m += s.visited;
    for (const [c, n] of Object.entries(s.found)) v.found.set(c, (v.found.get(c) ?? 0) + n);
    visits.set(s.type, v);
  }
  const shops = [...district.shops];
  for (const type of visits.keys()) if (!shops.some((s) => s.type === type)) shops.push({ type, n: 0, tier: 'counted' });

  for (const { type, n } of shops) {
    const v = visits.get(type), left = Math.max(0, n - (v?.m ?? 0));
    for (const cap of world.caps) {
      const hits = v?.found.get(cap.id) ?? 0;
      if (hits > 0) {
        none[cap.index] = 0;
        continue;
      }
      const letter = world.types.get(type)?.has.get(cap.id);
      none[cap.index] *= chanceNone(letter ? PRIOR[letter] : PRIOR_UNLISTED, PRIOR_B + (v?.m ?? 0), left);
    }
  }
  return none.map((x) => Math.max(1e-6, 1 - x));
}
