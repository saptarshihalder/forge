// Small pieces shared by the screens.

import { useSignal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { world } from '../data.ts';
import { Icon } from '../Icon.tsx';
import { lang, t } from './store.ts';

export const named = (n: { en: string; hi: string; bn: string }) => [n.en, n.hi, n.bn][lang.value];

/** Tap a machine once for each one there is. */
export function Machines(p: { first: string[]; n: Record<string, number>; set(n: Record<string, number>): void }) {
  const more = useSignal(false), have = Object.keys(p.n).filter((c) => p.n[c] > 0);
  const shown = more.value ? world.caps : [...new Set([...p.first, ...have])].map((id) => world.cap(id));
  const put = (id: string, by: number) => p.set({ ...p.n, [id]: Math.max(0, (p.n[id] ?? 0) + by) });
  return (
    <>
      <div class="chips">
        {shown.map((c) => {
          const n = p.n[c.id] ?? 0, name = named(c.name);
          return (
            <div class={n ? 'chip on' : 'chip'} key={c.id}>
              <button type="button" onClick={() => put(c.id, 1)} aria-label={`${name}, ${n}. ${t('Add one', 'एक जोड़ें', 'একটি যোগ করুন')}`}><Icon id={c.id} size={26} />{name}{n > 0 && <b>{n}</b>}</button>
              {n > 0 && <button type="button" class="less" onClick={() => put(c.id, -1)} aria-label={`${name}. ${t('Take one away', 'एक घटाएँ', 'একটি কমান')}`}>−</button>}
            </div>
          );
        })}
      </div>
      {!more.value && <button type="button" class="link" onClick={() => (more.value = true)}>{t('Show every kind', 'सभी तरह की दिखाएँ', 'সব ধরনের দেখান')}</button>}
    </>
  );
}

export function Pick<T extends string | number | boolean>(p: { name: string; legend: string; options: [T, string][]; value: T; set(v: T): void }) {
  return (
    <fieldset class="field">
      <legend>{p.legend}</legend>
      <div class="pick">
        {p.options.map(([v, label]) => <label key={String(v)}><input type="radio" name={p.name} checked={p.value === v} onChange={() => p.set(v)} /><span>{label}</span></label>)}
      </div>
    </fieldset>
  );
}
/** How much room a workshop has for more work. */
export const Busy = (p: { name: string; legend: string; value: number; set(v: number): void }) => (
  <Pick {...p} options={[[0.8, t('Hardly', 'बहुत कम', 'খুব কম')], [0.5, t('Half', 'आधा', 'অর্ধেক')], [0.2, t('Nearly full', 'लगभग पूरा', 'প্রায় পুরো')]]} />
);

export function Count(p: { id: string; label: string; value: number; set(v: number): void }) {
  return (
    <div class="field">
      <label for={p.id}>{p.label}</label>
      <div class="count">
        <button type="button" aria-label={t('One fewer', 'एक कम', 'একজন কম')} onClick={() => p.set(Math.max(1, p.value - 1))}>−</button>
        <input id={p.id} type="number" min="1" inputMode="numeric" value={p.value} onInput={(e) => p.set(Math.max(1, Number(e.currentTarget.value) || 1))} />
        <button type="button" aria-label={t('One more', 'एक और', 'আরও একজন')} onClick={() => p.set(p.value + 1)}>+</button>
      </div>
    </div>
  );
}

export const Field = (p: { id: string; label: string; class?: string; children: ComponentChildren }) => (
  <div class={`field ${p.class ?? ''}`}><label for={p.id}>{p.label}</label>{p.children}</div>
);

/** Open WhatsApp with this text ready to send, to one person if their number is known. */
export function WhatsApp(p: { text: string; phone?: string; quiet?: boolean; short?: boolean }) {
  const n = (p.phone ?? '').replace(/\D/g, '').replace(/^0+/, ''), to = n.length === 10 ? `91${n}` : n.length > 10 ? n : '';
  return (
    <a class={p.quiet ? 'btn quiet' : 'btn'} target="_blank" rel="noopener" href={`https://wa.me/${to}?text=${encodeURIComponent(p.text)}`}>
      {p.short ? 'WhatsApp' : t('Send on WhatsApp', 'WhatsApp पर भेजें', 'WhatsApp-এ পাঠান')}
    </a>
  );
}
