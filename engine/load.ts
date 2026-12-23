// Reads /data from disk. Node only; the browser bundles the same files instead.

import { readFileSync, readdirSync } from 'node:fs';
import { buildBook, type Book } from './shop.ts';
import { buildWorld, type World } from './world.ts';

const DATA = new URL('../data/', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, DATA), 'utf8');

export function loadWorld(): World {
  return buildWorld({
    capabilities: read('capabilities.tsv'),
    shoptypes: read('shoptypes.tsv'),
    districts: read('districts.tsv'),
    clusters: read('clusters.tsv'),
    trade: JSON.parse(read('trade.json')),
    products: Object.fromEntries(
      readdirSync(new URL('products/', DATA)).filter((f) => f.endsWith('.forge')).map((f) => [f, read(`products/${f}`)]),
    ),
  });
}

export const loadBook = (world: World): Book => buildBook(world, { items: read('items.tsv'), rates: read('rates.tsv'), materials: read('materials.tsv') });
