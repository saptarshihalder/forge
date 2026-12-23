// The same files the engine reads from disk, bundled for the browser.

import capabilities from '../data/capabilities.tsv?raw';
import clusters from '../data/clusters.tsv?raw';
import districts from '../data/districts.tsv?raw';
import shoptypes from '../data/shoptypes.tsv?raw';
import items from '../data/items.tsv?raw';
import materials from '../data/materials.tsv?raw';
import rates from '../data/rates.tsv?raw';
import trade from '../data/trade.json';
import { believe } from '../engine/belief.ts';
import { buildBook } from '../engine/shop.ts';
import { buildWorld, type Trade } from '../engine/world.ts';

const files = import.meta.glob<string>('../data/products/*.forge', { query: '?raw', import: 'default', eager: true });

export const world = buildWorld({
  capabilities, clusters, districts, shoptypes, trade: trade as unknown as Trade,
  products: Object.fromEntries(Object.entries(files).map(([k, v]) => [k.split('/').pop()!, v])),
});

let all: Float64Array[] | undefined;
/** What every district probably has. Computed once, on first use. */
export const beliefs = () => (all ??= world.districts.map((d) => believe(world, d)));

/** What small shops can sell, with prices, times and hourly rates. */
export const book = buildBook(world, { items, rates, materials });
