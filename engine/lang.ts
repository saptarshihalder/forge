// The .forge language. A product is a program: parts are routes through capabilities, and the
// checker knows enough metallurgy to reject a route that would fail on the shop floor.

export type Sector = 'farm' | 'move' | 'home' | 'power' | 'shop' | 'civic';

/** One operation. `any` lists the alternatives that would do: `cast.cu | inject`. */
export interface Step {
  any: string[];
  line: number;
  col: number;
  len: number;
}

export interface Part {
  name: string;
  qty: number;
  /** kg per piece */
  mass: number;
  material: string;
  route: Step[];
  line: number;
}

export interface Product {
  id: string;
  name: { en: string; hi: string; bn: string };
  sector: Sector;
  hs: string;
  standard: string;
  /** One production line: units a year, rupees a unit, share of value added, people. */
  units: number;
  price: number;
  valueAdded: number;
  jobs: number;
  parts: Part[];
  bought: { qty: number; name: string }[];
  tests: Step[];
  ship: Step[];
  source: string;
}

export interface Diagnostic {
  level: 'error' | 'warning';
  line: number;
  col: number;
  len: number;
  message: string;
  help?: string;
}

const SECTORS: Sector[] = ['farm', 'move', 'home', 'power', 'shop', 'civic'];

export function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

function suggest(word: string, known: Iterable<string>): string | undefined {
  let best: string | undefined, d = Infinity;
  for (const k of known) {
    const e = editDistance(word, k) - (k.startsWith(word) || word.startsWith(k) ? 1.5 : 0);
    if (e < d) (d = e), (best = k);
  }
  return d <= Math.max(2, word.length / 3) ? best : undefined;
}

export function parse(source: string, known: ReadonlySet<string>): { product: Product; diagnostics: Diagnostic[] } {
  const diagnostics: Diagnostic[] = [];
  const err = (line: number, col: number, len: number, message: string, help?: string): void => {
    diagnostics.push({ level: 'error', line, col, len: Math.max(1, len), message, help });
  };

  const p: Product = {
    id: '', name: { en: '', hi: '', bn: '' }, sector: 'shop', hs: '', standard: '',
    units: 0, price: 0, valueAdded: 0, jobs: 0, parts: [], bought: [], tests: [], ship: [], source,
  };
  const seen = new Map<string, number>();

  const op = (text: string, line: number, col: number): Step | undefined => {
    const any: string[] = [];
    let at = col, ok = true;
    for (const raw of text.split('|')) {
      const id = raw.trim(), c = at + (raw.length - raw.trimStart().length);
      at += raw.length + 1;
      if (!id) {
        err(line, c, 1, 'expected an operation here', 'Write a capability such as turn, cast.fe or powder.');
        ok = false;
      } else if (!known.has(id)) {
        const s = suggest(id, known);
        err(line, c, id.length, `unknown operation "${id}"`, s ? `Did you mean ${s}?` : 'See data/capabilities.tsv for all 64.');
        ok = false;
      } else any.push(id);
    }
    return ok && any.length ? { any, line, col: col + (text.length - text.trimStart().length), len: text.trim().length } : undefined;
  };
  const ops = (text: string, sep: string, line: number, col: number): Step[] => {
    const out: Step[] = [];
    for (const piece of text.split(sep)) {
      const s = op(piece, line, col);
      if (s) out.push(s);
      col += piece.length + sep.length;
    }
    return out;
  };

  source.split('\n').forEach((full, i): void => {
    const line = i + 1;
    const text = full.replace(/#.*$/, '').trimEnd();
    if (!text.trim()) return;
    let m: RegExpExecArray | null;

    if ((m = /^product\s+(\S+)/.exec(text))) {
      if (p.id) err(line, 1, text.length, 'a file holds one product', 'Start a new file for the second one.');
      p.id = m[1];
    } else if (/^part\b/.test(text)) {
      const colon = text.indexOf(':');
      if (colon < 0) return err(line, 1, text.length, 'this part has no route', 'Add ": turn > drill" after the material.');
      m = /^part\s+(.+?),\s*(\d+)\s*x\s*([\d.]+)\s*kg\s+(.+?)\s*$/.exec(text.slice(0, colon));
      if (!m) return err(line, 1, colon, 'cannot read this part', 'Write it as: part shaft, 1 x 0.8 kg EN8 steel: turn > grind.cyl');
      if (p.parts.some((q) => q.name === m![1])) err(line, 6, m[1].length, `part "${m[1]}" is defined twice`);
      p.parts.push({ name: m[1], qty: +m[2], mass: +m[3], material: m[4], line, route: ops(text.slice(colon + 1), '>', line, colon + 2) });
    } else if ((m = /^buy\s+(\d+)\s*x\s*(.+)$/.exec(text))) {
      p.bought.push({ qty: +m[1], name: m[2].trim() });
    } else if ((m = /^([a-z]+):\s*(.*)$/.exec(text))) {
      const [, key, value] = m, col = text.indexOf(value, key.length + 1) + 1;
      if (seen.has(key)) err(line, 1, key.length, `"${key}" is already set on line ${seen.get(key)}`);
      seen.set(key, line);
      if (key === 'name') p.name.en = value;
      else if (key === 'hi' || key === 'bn') p.name[key] = value;
      else if (key === 'standard') p.standard = value;
      else if (key === 'trade') {
        p.hs = value.trim();
        if (!/^\d{6}$/.test(p.hs)) err(line, col, value.length, 'trade needs one six-digit HS code');
      } else if (key === 'sector') {
        if (SECTORS.includes(value as Sector)) p.sector = value as Sector;
        else err(line, col, value.length, `unknown sector "${value}"`, `Use one of: ${SECTORS.join(', ')}.`);
      } else if (key === 'line') {
        const l = /^(\d+) a year at Rs (\d+), value added (\d+)%, (\d+) jobs$/.exec(value.trim());
        if (!l) return err(line, col, value.length, 'cannot read this line', 'Write it as: line: 30000 a year at Rs 3200, value added 32%, 70 jobs');
        [p.units, p.price, p.valueAdded, p.jobs] = [+l[1], +l[2], +l[3] / 100, +l[4]];
      } else if (key === 'test') p.tests = ops(value, ',', line, col);
      else if (key === 'ship') p.ship = ops(value, ',', line, col);
      else {
        const s = suggest(key, ['name', 'hi', 'bn', 'sector', 'trade', 'standard', 'line', 'test', 'ship']);
        err(line, 1, key.length, `unknown field "${key}"`, s && `Did you mean ${s}?`);
      }
    } else {
      const word = text.trim().split(/\s/)[0];
      const s = suggest(word, ['product', 'part', 'buy']);
      err(line, 1, word.length, `cannot read "${word}"`, s ? `Did you mean ${s}?` : 'A line starts with product, part, buy, or a field such as test:');
    }
  });

  if (!p.id) err(1, 1, 1, 'the file must start with: product <id>');
  if (!p.parts.length) err(1, 1, 1, 'a product needs at least one part');
  if (!p.units && !diagnostics.some((d) => /line/.test(d.message))) err(1, 1, 1, 'missing "line:", so the product has no size or price');
  for (const part of p.parts) checkPart(part, diagnostics);
  return { product: p, diagnostics };
}

// ---------------------------------------------------------------- what matter allows

type Matter = 'cast iron' | 'steel' | 'aluminium' | 'copper alloy' | 'zinc alloy' | 'plastic' | 'rubber' | 'other';

export function matter(material: string): Set<Matter> {
  const m = material.toLowerCase(), out = new Set<Matter>();
  if (/(grey|ductile|cast) iron|^iron\b/.test(m)) out.add('cast iron');
  if (/steel|en\d+|refrigerant/.test(m) || /seamless tube|spring wire/.test(m)) out.add('steel');
  if (/alumin/.test(m)) out.add('aluminium');
  if (/brass|bronze|gunmetal|copper|refrigerant/.test(m)) out.add('copper alloy');
  if (/zinc alloy/.test(m)) out.add('zinc alloy');
  if (/abs|nylon|polyprop|lldpe|pvc|phenolic|noryl|polycarb|polyeth|plastic/.test(m)) out.add('plastic');
  if (/rubber|epdm|polyurethane/.test(m)) out.add('rubber');
  if (!out.size) out.add('other');
  return out;
}

/** "other" is any material Forge does not recognise; it is only refused where the step is unmistakable. */
const NEEDS: Record<string, { ok: Matter[]; why: string }> = {
  'cast.fe': { ok: ['cast iron'], why: 'cast.fe pours iron' },
  'cast.al': { ok: ['aluminium'], why: 'cast.al pours aluminium' },
  'die.al': { ok: ['aluminium', 'zinc alloy'], why: 'die.al injects aluminium or zinc' },
  'cast.cu': { ok: ['copper alloy', 'zinc alloy'], why: 'cast.cu pours brass, bronze and gunmetal' },
  forge: { ok: ['steel', 'copper alloy', 'aluminium', 'cast iron'], why: 'forge needs a metal that flows when hot' },
  inject: { ok: ['plastic', 'copper alloy', 'aluminium', 'other'], why: 'inject moulds plastic' },
  extrude: { ok: ['plastic'], why: 'extrude pushes plastic' },
  rubber: { ok: ['rubber', 'cast iron', 'plastic'], why: 'rubber moulds elastomers' },
  harden: { ok: ['steel'], why: 'harden works on steel' },
  carb: { ok: ['steel'], why: 'carb works on steel' },
  induct: { ok: ['steel', 'cast iron'], why: 'induct works on steel and iron' },
  galv: { ok: ['steel', 'cast iron'], why: 'galv coats steel and iron' },
  weld: { ok: ['steel', 'cast iron', 'aluminium', 'other'], why: 'weld joins metal' },
  tig: { ok: ['steel', 'aluminium', 'copper alloy', 'other'], why: 'tig joins metal' },
  bend: { ok: ['steel', 'aluminium', 'copper alloy', 'other'], why: 'bend folds sheet metal' },
  tube: { ok: ['steel', 'aluminium', 'copper alloy', 'other'], why: 'tube bends metal tube' },
  stamp: { ok: ['steel', 'aluminium', 'copper alloy', 'other'], why: 'stamp cuts sheet metal' },
  draw: { ok: ['steel', 'aluminium', 'copper alloy', 'other'], why: 'draw stretches sheet metal' },
  profile: { ok: ['steel', 'aluminium', 'copper alloy', 'other'], why: 'profile cuts metal plate' },
  shear: { ok: ['steel', 'aluminium', 'copper alloy', 'other'], why: 'shear cuts metal' },
  mill: { ok: ['steel', 'cast iron', 'aluminium', 'copper alloy', 'plastic', 'zinc alloy', 'other'], why: 'mill cuts metal and hard plastic' },
  turn: { ok: ['steel', 'cast iron', 'aluminium', 'copper alloy', 'plastic', 'zinc alloy', 'other'], why: 'turn cuts metal and hard plastic' },
  'turn.cnc': { ok: ['steel', 'cast iron', 'aluminium', 'copper alloy', 'plastic', 'zinc alloy', 'other'], why: 'turn.cnc cuts metal and hard plastic' },
};

// [earlier, later, message, help]: true whenever `later` runs after `earlier` on the same part.
const ORDER: [string[], string[], string, string][] = [
  [['harden', 'carb', 'induct'], ['turn', 'turn.cnc', 'mill', 'drill', 'gear', 'slot'], 'cutting steel after it has been hardened', 'An ordinary tool will burn. Cut first, harden, then grind to size.'],
  [['grind.cyl', 'grind.surf', 'hone'], ['harden', 'carb', 'weld', 'forge'], 'heating a surface that is already finished', 'Heat moves metal by more than the grinder took off. Grind last.'],
  [['powder', 'chrome', 'zinc', 'galv'], ['weld', 'braze', 'harden', 'forge', 'blast'], 'heating or blasting over a finished coating', 'The coating burns off, and zinc fumes are toxic. Coat last.'],
  [['powder', 'galv'], ['drill', 'turn', 'mill', 'profile', 'shear'], 'cutting through a finished coating', 'Bare steel at the cut will rust. Cut first, then coat.'],
  [['varnish'], ['wind'], 'winding after varnishing', 'Varnish locks the coil. Wind first.'],
];

function checkPart(part: Part, out: Diagnostic[]) {
  const kinds = matter(part.material);
  part.route.forEach((step, i) => {
    const fits = step.any.filter((id) => !NEEDS[id] || NEEDS[id].ok.some((k) => kinds.has(k)));
    if (!fits.length) {
      const rule = NEEDS[step.any[0]];
      out.push({ level: 'error', line: step.line, col: step.col, len: step.len, message: `${rule.why}, but ${part.name} is ${part.material}`, help: `It would work on ${rule.ok.filter((k) => k !== 'other').join(' or ')}.` });
    }
    if (/grey iron|ductile/.test(part.material) && step.any.length === 1 && step.any[0] === 'forge')
      out.push({ level: 'error', line: step.line, col: step.col, len: step.len, message: `${part.name} is cast iron, which cracks under a hammer`, help: 'Pour it with cast.fe, or change the material to steel.' });
    if (/structural|mild/.test(part.material) && step.any.length === 1 && step.any[0] === 'harden')
      out.push({ level: 'warning', line: step.line, col: step.col, len: step.len, message: `${part.material} has too little carbon to harden`, help: 'Use a medium-carbon steel such as EN8, or case-harden with carb.' });
    for (const before of part.route.slice(0, i))
      for (const [a, b, message, help] of ORDER)
        if (before.any.every((x) => a.includes(x)) && step.any.every((x) => b.includes(x)))
          out.push({ level: 'warning', line: step.line, col: step.col, len: step.len, message: `${message} (${before.any.join(' | ')} comes first)`, help });
  });
}

/** Every capability the product touches, each as its list of alternatives. */
export function requirements(p: Product): string[][] {
  const seen = new Set<string>(), out: string[][] = [];
  for (const s of [...p.parts.flatMap((x) => x.route), ...p.tests, ...p.ship]) {
    const key = [...s.any].sort().join('|');
    if (!seen.has(key)) seen.add(key), out.push(s.any);
  }
  return out;
}

export function format(d: Diagnostic, source: string, file = 'input.forge'): string {
  const line = source.split('\n')[d.line - 1] ?? '', gutter = String(d.line).length;
  return [
    `${d.level}: ${d.message}`,
    `${' '.repeat(gutter)}--> ${file}:${d.line}:${d.col}`,
    `${d.line} | ${line}`,
    `${' '.repeat(gutter)} | ${' '.repeat(d.col - 1)}${'^'.repeat(d.len)}${d.help ? ' ' + d.help : ''}`,
  ].join('\n');
}
