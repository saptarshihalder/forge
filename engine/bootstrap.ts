// Machines that make machines. Half the capabilities in Forge can be built from others, so a
// small set of bought tools can grow the rest. This finds that seed and the order to grow in.

import type { World } from './world.ts';

export interface Build {
  cap: number;
  /** 1 can be built from bought tools alone, 2 needs something from step 1, and so on */
  step: number;
  from: number[];
  buy: number;
  build: number;
}

export interface Bootstrap {
  /** tools to buy because nothing in the network makes them */
  seeds: number[];
  builds: Build[];
  seedCost: number;
  buildCost: number;
  /** what the built machines would have cost to buy */
  buyCost: number;
}

/** `have` lists capabilities already in the district. `want` defaults to everything that can be built. */
export function bootstrap(world: World, have: ReadonlySet<number> = new Set(), want?: number[]): Bootstrap {
  const { caps } = world;
  const seeds = new Set<number>(), step = new Map<number, number>(), builds: Build[] = [];
  const visit = (k: number, trail: number[]): number => {
    if (have.has(k)) return 0;
    const known = step.get(k);
    if (known !== undefined) return known;
    if (trail.includes(k)) throw new Error(`build recipes form a loop: ${[...trail, k].map((i) => caps[i].id).join(' > ')}`);
    const c = caps[k];
    if (c.build === undefined) {
      seeds.add(k);
      step.set(k, 0);
      return 0;
    }
    const from = c.needs.map((id) => world.cap(id).index);
    const s = 1 + Math.max(0, ...from.map((j) => visit(j, [...trail, k])));
    step.set(k, s);
    builds.push({ cap: k, step: s, from, buy: c.buy, build: c.build });
    return s;
  };
  for (const k of want ?? caps.filter((c) => c.build !== undefined).map((c) => c.index)) visit(k, []);
  const total = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  return {
    seeds: [...seeds].sort((a, b) => a - b),
    builds: builds.sort((a, b) => a.step - b.step || a.cap - b.cap),
    seedCost: total([...seeds].map((k) => Math.min(caps[k].buy, caps[k].borrow ?? Infinity))),
    buildCost: total(builds.map((b) => b.build)),
    buyCost: total(builds.map((b) => b.buy)),
  };
}
