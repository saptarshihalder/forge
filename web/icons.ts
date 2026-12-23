// Pictograms, drawn as strokes so they can be cast in relief. Capabilities sit on a 24 grid,
// products on a 48 grid. "h.01" with round caps is a dot. "@n" repeats a stroke n times around
// the centre.

const O = (x: number, y: number, r: number) => `M${x} ${y - r}a${r} ${r} 0 1 0 .01 0z`;

const CAPS: Record<string, string> = {
  'cast.fe': 'M3 5h10l-1.500 7.500h-7zM13 6l4 1.500V14M12.500 15H10v5h11v-5h-2.500',
  'cast.al': 'M10.500 4H4v16h6.500M13.500 4H20v16h-6.500M10.500 8a4 4 0 0 0 0 8M13.500 8a4 4 0 0 1 0 8M12 2v5',
  'die.al': 'M2 12h8M10 8.500v7M13 4h4v16h-4zM17 8h4v8h-4M10 12h3',
  'cast.cu': 'M3 12h11a4 4 0 0 1 4 4v3M3 8v8M10 12V7M6.500 5.500h7M18 21.500h.01',
  'cast.inv': 'M12 3v18M12 8L7 5M12 8l5-3M12 13l-5-3M12 13l5-3M12 18l-5-3M12 18l5-3M9 21h6',
  forge: 'M3 9h17c0 3-3 4.500-7 4.500V17h4v3H7v-3h4v-3.500C6 13.500 3 12 3 9zM8 5h8',
  sinter: `${O(12, 12, 9)}${O(12, 12, 3)}M6 12h.01M18 12h.01M12 6h.01M12 18h.01M8 8h.01M16 16h.01M8 16h.01M16 8h.01`,
  pattern: 'M12 5L6 21M12 5l6 16M8.500 14h7M12 2v3',
  shear: `${O(6, 6.5, 2.7)}${O(6, 17.5, 2.7)}M8 8.500L21 17M8 15.500L21 7`,
  profile: 'M8.500 3h7l-2 6h-3zM12 9v8M3 17h6M15 17h6M7 21l2-2M17 21l-2-2M12 21h.01',
  bend: 'M12 2v5M8.500 7h7L12 12zM3 9.500l9 8 9-8M5 21h14',
  stamp: 'M7 3h10v5H7zM12 8v5M8 13h8M3 17h6v3.500h6V17h6',
  draw: 'M3 8h4v9a3 3 0 0 0 3 3h4a3 3 0 0 0 3-3V8h4M12 2v11M9 10l3 3 3-3',
  tube: 'M4 20v-9a7 7 0 0 1 7-7h9v5h-9a2 2 0 0 0-2 2v9z',
  weld: 'M21 3l-9 9M10 8.500l5 5M7 17h.01M7 12.500V14M2.500 17H4M3.800 13.800l1 1M7 20v1.500M10 17h1.500M3.800 20.200l1-1',
  tig: 'M21 3l-6.500 5.500M14.500 8.500l-5 1-2.500 4.500 4 3 4-3.500zM8.500 16L7 18M3 21h18',
  turn: 'M3 5h4v14H3zM7 9h7v6H7zM14 10.500h7v3h-7M11 21.500l-1.500-4h3z',
  'turn.cnc': 'M2.500 5h4v14h-4zM6.500 9H12v6H6.500zM12 12h2.500M17 4h5v5h-5zM17.500 13h.01M21.500 13h.01M17.500 17h.01M21.500 17h.01M9.500 21.500L8 17.500h3z',
  mill: 'M10 2h4v7l-1 3h-2l-1-3zM10 5l4 2M3 14h6v3h6v-3h6v6.500H3z',
  drill: 'M9 2h6v4H9zM10.500 6v9l1.500 2.500 1.500-2.500V6M10.500 9l3 2M10.500 12l3 2M3 20.500h6M15 20.500h6',
  bore: `${O(13.5, 12, 8)}${O(13.5, 12, 4)}M2 12h11M13 10.500v3`,
  'grind.cyl': `${O(9, 8, 5.500)}M9 8h.01M3 16h18v4.500H3zM16.500 11l3 1.500M17 7l3.500 .5`,
  'grind.surf': `${O(12, 8.500, 6)}M12 8.500h.01M2.500 16.500h19v4h-19zM19 12l2.500-.500`,
  gear: `${O(12, 12, 5.500)}M12 12h.01@8M12 2.500v3.500`,
  tool: 'M4 3h16v6h-4.500a3.500 3.500 0 0 1-7 0H4zM4 21h16v-6h-4.500a3.500 3.500 0 0 0-7 0H4z',
  edm: 'M12 2v20M3.500 8h5.500v8H3.500zM15 8h5.500v8H15zM9 4.500l3-2.500 3 2.500',
  hone: 'M5 3h14v18H5zM5 10l8-7M5 18L19 6M11 21l8-7M5 6l14 12M11 3l8 7M5 14l8 7',
  slot: 'M9.500 7.500V3h5v4.500a7 7 0 1 1-5 0z',
  thread: 'M7 3h10v5H7zM9.500 8h5v12L13 21.500h-2L9.500 20zM9.500 11l5 1.500M9.500 14l5 1.500M9.500 17l5 1.500',
  spring: 'M6 3h12M6 21h12M17 3L7 6.600l10 3.600L7 13.800l10 3.600L7 21',
  balance: 'M2 11h20M8 6h8v10H8zM5 11l-2 9.500M5 11l2 9.500M19 11l-2 9.500M19 11l2 9.500',
  wire: 'M3 5h11a4.500 4.500 0 0 1 0 9H9a3 3 0 0 0 0 6h12',
  harden: 'M12 2.500c1 4 5.500 5.500 5.500 10.500a5.500 5.500 0 0 1-11 0c0-2 1-3.500 2.200-4.500.3 1.700 1 2.500 2 3C11.500 8.500 11 5.500 12 2.500zM5 21.500h14',
  carb: `${O(12, 12, 9.500)}${O(12, 12, 6.300)}M12 9c.6 1.700 2 2.300 2 3.900a2 2 0 0 1-4 0C10 11.300 11.400 10.700 12 9z`,
  induct: 'M10 2v20M14 2v20M5 7.500h14M5 12h14M5 16.500h14M19 7.500h3M19 16.500h3',
  blast: 'M2.500 8.500h6l4 2v3l-4 2h-6zM16 12h.01M19 9h.01M19 15h.01M22 12h.01M22 6h.01M22 18h.01',
  zinc: 'M3 9v11.500h18V9M3 13h4M17 13h4M12 3v6M8.500 9h7v7.500h-7zM6 3h12',
  galv: 'M3 13v7.500h18V13M3 17h18M12 2v3M12 5a2.500 2.500 0 1 1-2.500 2.500M8.500 11h7v6',
  powder: 'M2.500 6.500H12v4H7.500l-1 7H3zM16 8.500h.01M19 6h.01M19 11h.01M22 3.500h.01M22 8.500h.01M22 13.500h.01',
  chrome: 'M12 2.500l2.300 7.200 7.200 2.300-7.200 2.300L12 21.500l-2.300-7.200L2.500 12l7.200-2.300z',
  lam: `${O(12, 12, 9.500)}${O(12, 12, 3.500)}@8M12 3v3.500`,
  wind: 'M4 3h4v18H4zM16 3h4v18h-4zM8 7l8-1.500M8 11l8-1.500M8 15l8-1.500M8 19l8-1.500',
  varnish: 'M12 2.500c2 3.500 5 6 5 9.500a5 5 0 0 1-10 0c0-3.500 3-6 5-9.500zM4 21h16',
  magnet: 'M4.500 3.500h5V12a2.500 2.500 0 0 0 5 0V3.500h5V12a7.500 7.500 0 0 1-15 0zM4.500 8h5M14.500 8h5',
  panel: 'M4 2.500h16v19H4zM8 7h3.500v4H8zM15 7h1.500M15 11h1.500M8 15h8.500M8 18.500h5',
  harness: 'M2.500 5H8a4 4 0 0 1 4 4v5.500a3 3 0 0 0 3 3h2M2.500 12H12M2.500 19H8a4 4 0 0 0 4-4M17 14h4.500v7H17z',
  pack: 'M2.500 6.500H19v11H2.500zM19 10h2.500v4H19M11.500 8.500L8.500 12.500h4.500l-3 3.500',
  braze: 'M2.500 15h19M2.500 20h19M12 15v5M12 2.500c1 3 3.200 3.700 3.200 6.300a3.200 3.200 0 0 1-6.400 0C8.800 6.200 11 5.500 12 2.500z',
  pcb: 'M2.500 4.500h19v15h-19zM6.500 8.500h.01M6.500 15.500h.01M6.500 8.500h5l3.500 3.500v3.500h2.500M6.500 15.500h4M17.500 8.500h.01',
  smt: 'M7 7h10v10H7zM9.500 3v4M14.500 3v4M9.500 17v4M14.500 17v4M3 9.500h4M3 14.500h4M17 9.500h4M17 14.500h4M10.500 10.500h.01',
  code: 'M8 6l-6 6 6 6M16 6l6 6-6 6M14 4l-4 16',
  inject: 'M2.500 13H14l3 2-3 2H2.500zM6 13L4 5h7.500l-2 8M18.500 9h3v12h-3zM17 15h1.500',
  extrude: 'M3 6.500h6.500v11H3zM9.500 9.500H21v5H9.500M5 2.500h2.500v4M5 2.500v4',
  rubber: `${O(12, 12, 9)}${O(12, 12, 5)}`,
  frp: 'M4 4h16v16H4zM4 9.300h16M4 14.600h16M9.300 4v16M14.600 4v16',
  foam: `${O(8, 9, 4.500)}${O(17, 6.500, 2.800)}${O(16.500, 16, 4.300)}${O(8, 18.500, 2.200)}`,
  fit: 'M14.500 6a4 4 0 0 1 5-2.500L17 6.300l.7 1.500 1.500.7L22 6a4 4 0 0 1-5.500 5L8 19.500a2.100 2.100 0 0 1-3-3L13.500 8a4 4 0 0 1 1-2z',
  gauge: 'M2.500 4h19v4.500h-19zM3 8.500V20l3.500-4.500v-7M11 8.500v7l3.500 4.500V8.500M18 4v1.500',
  'test.p': `${O(12, 11, 8.500)}M12 11l4-4M12 19.500V22M8.500 22h7M7 11h.01M12 6h.01`,
  'test.e': 'M12 2l8.500 3v6c0 5-3.500 9-8.500 11-5-2-8.500-6-8.500-11V5zM13.500 6.500l-4.500 6h5.500l-3.500 5',
  'test.r': 'M4 3v17.500h17.500M7.500 16C9 9 12.500 7 19 7M19 7h.01M12 9.500h.01',
  gas: '@6M12 12V2.500M9.300 4.500L12 7.200l2.700-2.700',
  ndt: `${O(10.500, 10, 7.500)}M16 15.500l5.500 6M10.500 6L9 9l3 1.500-1.500 3.500`,
  cert: `${O(12, 9, 6.500)}M8.500 14.500L7 22l5-2.500 5 2.500-1.500-7.500M9.300 9l2 2 3.500-3.800`,
};

const PRODUCTS: Record<string, string> = {
  'air-cooler': `M9 7h30v31H9zM14 42h.01M34 42h.01${O(24, 22.5, 10)}M24 22.500h.01@3M24 22.500l3-7.500`,
  battery: 'M6 13h32v22H6zM38 20h4v8h-4M13 19v10M21 19v10M29 19v10',
  bicycle: `${O(12, 31, 8.500)}${O(36, 31, 8.500)}M12 31l7-14h12l5 14M19 17l6 14H12M25 31l6-14M29 11h5l-3 6M15 13h7M19 17l-1-4`,
  blower: `M43 9H24a15 15 0 1 0 15 15v-7h4z${O(24, 24, 6)}M14 36l-3 6M34 36l3 6`,
  'brake-disc': `${O(24, 24, 19)}${O(24, 24, 6)}@8M24 11.500h.01`,
  'chaff-cutter': `${O(29, 23, 15)}M29 23h.01M29 23c5-4 6-9 3-14M29 23c-5 4-6 9-3 14M3 18h11v9H3zM20 40h18`,
  compressor: 'M11 23h26a7 7 0 0 1 0 14H11a7 7 0 0 1 0-14zM12 37v5M36 37v5M13 23v-7h10v7M15 10h6v6h-6zM28 23v-6h10v6',
  cooker: 'M9 21h26v14a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4zM6 21h32M12 21c0-5 4-8 10-8s10 3 10 8M22 13V7M18 7h8M35 25h9v4h-9',
  'drip-kit': 'M3 13h42M12 13v7M24 13v7M36 13v7M12 26c2 3.500 4 5.500 4 8a4 4 0 0 1-8 0c0-2.500 2-4.500 4-8zM24 26c2 3.500 4 5.500 4 8a4 4 0 0 1-8 0c0-2.500 2-4.500 4-8zM36 26c2 3.500 4 5.500 4 8a4 4 0 0 1-8 0c0-2.500 2-4.500 4-8z',
  drone: 'M17 19h14v10H17zM17 20L9 13M31 20l8-7M17 28l-8 8M31 28l8 8M3 13h12M33 13h12M3 36h12M33 36h12',
  'e-bike': `${O(11, 34, 7.500)}${O(37, 34, 7.500)}M11 34l7-12h12l7 12M18 22l7 12H11M25 34l5-12M28 16h5l-3 6M14 18h7M18 22v-4M26 2l-5 7h7l-5 7`,
  'e-rickshaw': `M5 12h30l8 13v9H5zM25 12v22M5 24h38${O(13, 36, 4.500)}${O(36, 36, 4.500)}`,
  'ev-charger': 'M9 5h20v38H9zM6 43h26M14 10h10v8H14zM21 22l-5 7h6l-4 7M29 21h4a3 3 0 0 1 3 3v8a3.500 3.500 0 0 0 7 0V15l-5-5',
  fan: `${O(24, 24, 5)}@3M21.500 19.500C16 12 18 4 25 3c5 4 6 11 2 16.500`,
  freezer: 'M5 16h38v25H5zM5 16l4-8h30l4 8M19 21h10M24 26v11M19 28.500l10 6M29 28.500l-10 6',
  'gate-valve': 'M4 22v18M44 22v18M4 26h11l4 4h10l4-4h11M4 36h11l4 3h10l4-3h11M20 30v-9h8v9M24 21V10M13 9h22M13 6.500v5M35 6.500v5',
  'hand-pump': 'M16 43V17h10v26M10 43h22M13 17h16M21 17v-6M21 11l21 6v7M26 24h9v6',
  'hospital-bed': `M5 10v29M43 20v19M5 33h38M9 33v-7h22a8 8 0 0 1 8 7${O(14, 19, 3.500)}`,
  jack: 'M11 43h26v-7H11zM16 36V21h16v15M20 21V8h8v13M16 8h16M32 31l12-8',
  lathe: 'M3 30h42v6H3zM8 36v7M40 36v7M5 13h13v17H5zM18 17h5v9h-5zM23 21.500h9M32 18h9v12h-9zM27 30v-5',
  lock: `M8 5h24v38H8zM32 13h11M32 26h6v7h-6z${O(20, 17, 5)}${O(20, 30, 2.500)}M20 32.500v5`,
  manhole: `${O(24, 24, 20)}${O(24, 24, 14)}@4M24 12v24`,
  mixer: 'M13 43h22l-3-14H16zM16 29L12 8h24l-4 21M13.500 15h21M36 11h6v9h-7.500M24 36h.01M9 8h30',
  motor: 'M8 14h27v21H8zM35 24.500h9M14 14v21M21 14v21M28 14v21M11 35v6h21v-6M16 14V9h11v5',
  'pump-mono': `M3 16h18v19H3zM9 16v19M15 16v19M21 26h4${O(35, 26, 10)}${O(35, 26, 3)}M35 16V7M30 7h10M6 35v6M18 35v6`,
  'pump-sub': 'M17 9h14v31a4 4 0 0 1-4 4h-6a4 4 0 0 1-4-4zM24 9V3M17 18h14M17 26h14M4 14c3-2.500 5-2.500 8 0M36 14c3-2.500 5-2.500 8 0M4 22c3-2.500 5-2.500 8 0M36 22c3-2.500 5-2.500 8 0',
  reducer: `M8 9h32v29H8zM3 23.500h5M40 23.500h5M5 38h38v5H5z${O(24, 23.500, 6)}M24 23.500h.01`,
  'seed-drill': 'M5 7h38l-4 12H9zM12 19v14l4 4M20 19v14l4 4M28 19v14l4 4M36 19v14l4 4M4 43h40',
  sewing: 'M6 40h38v-7H6zM38 33V11H13a5 5 0 0 0-5 5v7h8v-3h12v13M12 23v7M38 16h6v7h-6',
  'solar-pump': 'M5 7h28l4 19H9zM19 7l3 19M7 16.500h28M23 26v10M15 36h16M41 27c2.500 4 4 6 4 9a4 4 0 0 1-8 0c0-3 1.500-5 4-9z',
  'solar-structure': 'M3 25L36 6l6 7L9 32zM14 15.500l6 7M25 9l6 7M13 30v12M34 18v24M8 42h10M29 42h10',
  spanner: 'M29 12a8 8 0 0 1 10-5l-5 5.600 1.400 3 3 1.400L44 12a8 8 0 0 1-11 10L16 39a4.200 4.200 0 0 1-6-6L27 16a8 8 0 0 1 2-4z',
  stove: 'M4 23h40v14H4zM8 37v5M40 37v5M14 30h.01M34 30h.01M7 23v-5h14v5M27 23v-5h14v5M14 12v2M34 12v2M10 13v1M18 13v1M30 13v1M38 13v1',
  'street-light': 'M13 44V14a8 8 0 0 1 8-8h7M8 44h10M28 3h16v7H28zM31 15l-3 7M36 15v8M41 15l3 7',
  'toy-car': `M4 31v-8l7-2 6-9h14l7 9 6 2v8zM16 21h20M25 12v9${O(14, 33, 4.500)}${O(35, 33, 4.500)}`,
  transformer: 'M9 17h30v23H9zM16 17v23M24 17v23M32 17v23M15 17V8M24 17V8M33 17V8M11 8h8M20 8h8M29 8h8M7 40v3M41 40v3',
  vise: 'M4 13h15v13H4zM28 13h12v13H28zM19 19.500h9M40 19.500h5M45 13v13M10 26v9h24v-9M6 35h34v7H6z',
  weeder: `M12 9h16v13H12zM28 12l15-6M28 18l13-2M20 22v4${O(20, 34, 6)}M20 34h.01M20 42v3M9 34h3M28 34h3M12.200 26.200l2 2M25.800 39.800l2 2M12.200 41.800l2-2M25.800 28.200l2-2`,
  'welding-inverter': `M6 15h36v23H6zM15 15v-5h18v5M12 21h11v8H12z${O(33, 25, 3.500)}M12 34h.01M18 34h.01M11 38v4M37 38v4M33 33h.01`,
  wheelchair: `${O(20, 31, 11.500)}M12 5h6v16h16l5 15h5M18 14h13M20 31h.01${O(38, 40, 2.500)}`,
};

function build(spec: string, grid: number): Path2D {
  const out = new Path2D();
  const [plain, ...spun] = spec.split('@');
  if (plain) out.addPath(new Path2D(plain));
  for (const s of spun) {
    const n = parseInt(s, 10), d = s.slice(String(n).length);
    for (let i = 0; i < n; i++) out.addPath(new Path2D(d), new DOMMatrix().translateSelf(grid / 2, grid / 2).rotateSelf((360 / n) * i).translateSelf(-grid / 2, -grid / 2));
  }
  return out;
}

const made = new Map<string, Path2D>();
const get = (table: Record<string, string>, grid: number) => (id: string): Path2D => {
  let p = made.get(id);
  if (!p) made.set(id, (p = build(table[id] ?? 'M8 8h8v8H8z', grid)));
  return p;
};
export const capIcon = get(CAPS, 24);
export const productIcon = get(PRODUCTS, 48);

/** The same drawings for ordinary markup. */
export function iconSpec(kind: 'cap' | 'product', id: string): { grid: number; paths: { d: string; turns: number }[] } {
  const spec = (kind === 'cap' ? CAPS : PRODUCTS)[id] ?? '', [plain, ...spun] = spec.split('@');
  return { grid: kind === 'cap' ? 24 : 48, paths: [{ d: plain, turns: 1 }, ...spun.map((s) => ({ d: s.replace(/^\d+/, ''), turns: parseInt(s, 10) }))].filter((p) => p.d) };
}
