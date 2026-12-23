// Channels between districts: a spanning tree so nothing is cut off, plus each district's nearest
// neighbours so the metal has more than one way round.

import { km } from '../engine/num.ts';
import { world } from './data.ts';

export const channels: [number, number][] = (() => {
  const ds = world.districts, n = ds.length, d = (i: number, j: number) => km(ds[i], ds[j]);
  const links = new Map<string, [number, number]>(), add = (i: number, j: number) => links.set(i < j ? `${i}-${j}` : `${j}-${i}`, [i, j]);
  const near = new Float64Array(n).fill(Infinity), from = new Int32Array(n), done = new Uint8Array(n);
  near[0] = 0;
  for (let k = 0; k < n; k++) {
    let i = -1;
    for (let j = 0; j < n; j++) if (!done[j] && (i < 0 || near[j] < near[i])) i = j;
    done[i] = 1;
    if (k) add(i, from[i]);
    for (let j = 0; j < n; j++) if (!done[j] && d(i, j) < near[j]) (near[j] = d(i, j)), (from[j] = i);
  }
  for (let i = 0; i < n; i++) {
    const close = ds.map((_, j) => j).filter((j) => j !== i && d(i, j) < 330).sort((a, b) => d(i, a) - d(i, b));
    for (const j of close.slice(0, 2)) add(i, j);
  }
  return [...links.values()];
})();
