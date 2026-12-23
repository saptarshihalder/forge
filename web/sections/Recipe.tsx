// A product as text: one line per part, checked as you type.

import { computed, signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { parse, type Diagnostic, type Product } from '../../engine/lang.ts';
import { inline, route } from '../../engine/route.ts';
import { beliefs, world } from '../data.ts';
import { district, product } from '../state.ts';

const original = computed(() => (product.value ? world.product(product.value).source.trimEnd() : ''));
const edits = signal<{ of: string; text: string } | null>(null);
const text = computed(() => (edits.value?.of === product.value ? edits.value.text : original.value));
const write = (t: string) => (edits.value = { of: product.value, text: t });

const checked = computed(() => parse(text.value, world.capIds));
const broken = computed(() => checked.value.diagnostics.some((d) => d.level === 'error'));

let last: { of: string; p: Product } | undefined;
/** The product as last written without a mistake, so the picture stays while you type. */
const sound = computed(() => {
  if (!product.value) return null;
  if (!broken.value) last = { of: product.value, p: checked.value.product };
  else if (last?.of !== product.value) last = { of: product.value, p: world.product(product.value) };
  return last!.p;
});
/** The chosen product, routed. Null when none is chosen. */
export const linked = computed(() => {
  const p = sound.value, home = district.value.index;
  if (!p) return null;
  const plan = route(world, p, home, beliefs());
  return { p, plan, bring: inline(world, p, home, beliefs(), plan)[0] };
});
/** What the checker found, by the step it is about. */
export const faults = computed(() => {
  const out = new Map<number, Diagnostic>(), p = sound.value;
  if (!p) return out;
  const steps = [...p.parts.flatMap((x) => x.route), ...p.tests, ...p.ship], lines = text.value.split('\n');
  for (const d of checked.value.diagnostics) {
    const n = (lines[d.line - 1] ?? '').slice(0, d.col - 1).split(/[>,](?![^:]*:)/).length - 1, s = steps.filter((x) => x.line === d.line)[n];
    if (s) out.set(world.cap(s.any[0]).index, d);
  }
  return out;
});
export const firstError = computed(() => (product.value && checked.value.diagnostics.find((d) => d.level === 'error')) || null);

/** Change the first part where the change is a mistake the checker catches. */
const spoil = (change: (line: string) => string) => (s: string) => {
  const lines = s.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (!/^part .*:/.test(lines[i])) continue;
    const t = lines.with(i, change(lines[i])).join('\n');
    if (parse(t, world.capIds).diagnostics.length) return t;
  }
  return s;
};
const MISTAKES: [string, (s: string) => string][] = [
  ['Misspell a step', spoil((l) => l.replace(/(: .*?)\b(\w)(\w)(\w)/, '$1$2$4$3'))],
  ['Make it out of rubber', spoil((l) => l.replace(/( kg )[^:]+:/, '$1nitrile rubber:'))],
  ['Paint it, then weld it', spoil((l) => `${l} > powder > weld`)],
];

function paint(source: string, bad: Diagnostic[]) {
  return source.split('\n').map((line, i) => {
    const marks = bad.filter((d) => d.line === i + 1), out = [];
    const re = /(#.*$)|(^(?:product|part|buy)\b|^[a-z]+(?=:))|(\d[\d.]*)|([>|])|([^#\d>|]+?(?=[#\d>|]|$)|.)/g;
    let col = 0;
    for (const m of line.matchAll(re)) {
      const kind = m[1] ? 'c' : m[2] ? 'k' : m[3] ? 'n' : m[4] ? 'o' : '';
      // Split a token wherever an underline starts or stops.
      let rest = m[0];
      while (rest) {
        const at = col + 1, under = marks.find((d) => at >= d.col && at < d.col + d.len);
        const stop = under ? under.col + under.len - at : Math.min(...marks.filter((d) => d.col > at).map((d) => d.col - at), rest.length);
        const piece = rest.slice(0, Math.max(1, stop));
        out.push(<span class={`${kind} ${under ? under.level : ''}`}>{piece}</span>);
        rest = rest.slice(piece.length);
        col += piece.length;
      }
    }
    return <>{out}{'\n'}</>;
  });
}

export function Recipe() {
  useEffect(() => void import('@fontsource-variable/martian-mono/wdth.css'), []);
  const area = useRef<HTMLTextAreaElement>(null), { diagnostics } = checked.value;
  const go = (d: Diagnostic) => {
    const lines = text.value.split('\n'), start = lines.slice(0, d.line - 1).reduce((a, l) => a + l.length + 1, 0) + d.col - 1;
    area.current!.focus();
    area.current!.setSelectionRange(start, start + d.len);
  };
  return (
    <div class="editor">
      <div class="code">
        <pre aria-hidden="true">{paint(text.value, diagnostics)}</pre>
        <textarea
          ref={area} value={text.value} spellcheck={false} autocapitalize="off" autocomplete="off" aria-label="Product file"
          onInput={(e) => write(e.currentTarget.value)}
        />
      </div>
      <div class="faults" aria-live="polite">
        {diagnostics.length === 0 ? <p>No mistakes in {checked.value.product.parts.length} parts. Try making one:</p> : (
          <ul>
            {diagnostics.slice(0, 4).map((d) => (
              <li class={d.level}><button type="button" onClick={() => go(d)}><b>Line {d.line}:</b> {d.message}. {d.help}</button></li>
            ))}
          </ul>
        )}
        <p class="tries">
          {text.value === original.value
            ? MISTAKES.map(([name, f]) => <button type="button" class="link" onClick={() => write(f(original.value))}>{name}</button>)
            : <button type="button" class="link" onClick={() => (edits.value = null)}>Put it back</button>}
        </p>
      </div>
    </div>
  );
}
