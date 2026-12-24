import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { ladder, setUp, worthChecking } from '../../engine/ladder.ts';
import type { Count } from '../../engine/twins.ts';
import { world } from '../data.ts';
import { Busy, Machines, named } from './parts.tsx';
import { chance, here, keep, newId, place, showDate, t, today, visits, type Visit } from './store.ts';

const fresh = (): Visit => ({ id: newId(), date: today(), district: place.value, name: '', phone: '', type: '', caps: [], count: {}, free: 0.5, owes: [], owed: [] });

/** The machines whose presence would change the plan most. */
function useNext() {
  const next = useSignal<number[]>([]);
  useEffect(() => {
    const wait = setTimeout(() => {
      const P = setUp(world, chance.value), L = ladder(P);
      next.value = worthChecking(P, L.rungs[Math.min(3, L.rungs.length - 1)].rate).filter((x) => x.gain > 0).slice(0, 5).map((x) => x.k);
    }, 60);
    return () => clearTimeout(wait);
  }, [chance.value]);
  return next.value;
}

function Money(p: { title: string; rows: Visit['owes']; set(rows: Visit['owes']): void }) {
  const rows = [...p.rows, { who: '', amount: 0 }];
  return (
    <fieldset class="field">
      <legend>{p.title}</legend>
      {rows.map((r, i) => {
        const put = (x: Partial<typeof r>) => p.set(rows.map((o, j) => (j === i ? { ...o, ...x } : o)).filter((o) => o.who || o.amount));
        return (
          <div class="pair" key={i}>
            <input list="names" aria-label={t('Name', 'नाम', 'নাম')} placeholder={t('Name', 'नाम', 'নাম')} value={r.who} onInput={(e) => put({ who: e.currentTarget.value })} />
            <input type="number" inputMode="numeric" min="0" aria-label={t('Rupees', 'रुपये', 'টাকা')} placeholder="₹" value={r.amount || ''} onInput={(e) => put({ amount: Number(e.currentTarget.value) })} />
          </div>
        );
      })}
    </fieldset>
  );
}

export function VisitView() {
  const v = useSignal<Visit>(fresh()), said = useSignal(''), next = useNext();
  const set = (x: Partial<Visit>) => ((v.value = { ...v.value, ...x }), (said.value = ''));
  const type = world.types.get(v.value.type), usual = (id: string) => ['core', 'common', 'some'].includes(type?.has.get(id) ?? '');
  const first = world.caps.filter((c) => (type ? usual(c.id) : ['machine', 'sheet'].includes(c.family)) || next.includes(c.index) || v.value.caps.includes(c.id));
  // The first count is part of the visit; later ones are made on the comparison page.
  const [count1, ...later] = v.value.counts ?? [];
  const count = (x: { people?: number; sales?: number }) => {
    set({ counts: [{ ...(count1 ?? { date: today() }), ...x } as Count, ...later] });
  };
  const num = (s: string) => (s === '' ? undefined : Number(s));
  const save = (e: Event) => {
    e.preventDefault();
    keep([...visits.value.filter((o) => o.id !== v.value.id), { ...v.value, name: v.value.name.trim(), district: place.value, counts: v.value.counts?.filter((c) => c.people !== undefined) }]);
    said.value = t(`Saved ${v.value.name}.`, `${v.value.name} सहेज लिया।`, `${v.value.name} সেভ হয়েছে।`);
    v.value = fresh();
    scrollTo({ top: 0 });
  };
  return (
    <>
      <p class="said" role="status">{said.value}</p>
      {next.length > 0 && (
        <p class="hint">
          <b>{t('Ask about these first:', 'पहले इनके बारे में पूछें:', 'আগে এগুলোর কথা জিজ্ঞেস করুন:')}</b> {next.map((k) => named(world.caps[k].name)).join(', ')}.
        </p>
      )}
      <form onSubmit={save}>
        <div class="field"><label for="v-name">{t('Workshop', 'कारख़ाने का नाम', 'কারখানার নাম')}</label><input id="v-name" required value={v.value.name} onInput={(e) => set({ name: e.currentTarget.value })} /></div>
        <div class="field"><label for="v-phone">{t('Phone, if they want to give it', 'फ़ोन, अगर देना चाहें', 'ফোন, যদি দিতে চান')}</label><input id="v-phone" type="tel" value={v.value.phone} onInput={(e) => set({ phone: e.currentTarget.value })} /></div>
        <div class="field">
          <label for="v-type">{t('Kind of work', 'किस तरह का काम', 'কী ধরনের কাজ')}</label>
          <select id="v-type" required value={v.value.type} onChange={(e) => set({ type: e.currentTarget.value })}>
            <option value="">{t('Choose', 'चुनें', 'বেছে নিন')}</option>
            {[...world.types.values()].map((x) => <option value={x.id}>{named({ en: x.name, hi: x.hi, bn: x.bn })}</option>)}
          </select>
        </div>
        <div class="grid">
          <div class="field"><label for="v-people">{t('People working here, owner too', 'मालिक समेत कितने लोग', 'মালিকসহ কতজন কাজ করেন')}</label><input id="v-people" type="number" inputMode="numeric" min="1" required={count1?.sales !== undefined} value={count1?.people ?? ''} onInput={(e) => count({ people: num(e.currentTarget.value) })} /></div>
          <div class="field"><label for="v-sales">{t('Sales last month, if they will say', 'पिछले महीने की बिक्री, अगर बताएँ', 'গত মাসের বিক্রি, যদি বলেন')}</label><input id="v-sales" type="number" inputMode="numeric" min="0" placeholder="₹" value={count1?.sales ?? ''} onInput={(e) => count({ sales: num(e.currentTarget.value) })} /></div>
        </div>
        <fieldset class="field">
          <legend>{t('What machines are here? Tap once for each.', 'यहाँ कौन-सी मशीनें हैं? हर एक के लिए एक बार दबाएँ।', 'এখানে কী কী মেশিন আছে? প্রতিটির জন্য একবার চাপুন।')}</legend>
          <Machines first={first.map((c) => c.id)} n={Object.fromEntries(v.value.caps.map((c) => [c, v.value.count?.[c] ?? 1]))} set={(n) => set({ caps: Object.keys(n).filter((c) => n[c] > 0), count: n })} />
        </fieldset>
        <Busy name="v-busy" legend={t('How busy are they?', 'इनके पास कितना काम है?', 'এঁদের কাজ কতটা?')} value={v.value.free ?? 0.5} set={(free) => set({ free })} />
        <Money title={t('Whom do they owe?', 'इन्हें किसको पैसे देने हैं?', 'এঁরা কাকে টাকা দেবেন?')} rows={v.value.owes} set={(owes) => set({ owes })} />
        <Money title={t('Who owes them?', 'इन्हें किससे पैसे लेने हैं?', 'এঁরা কার কাছে টাকা পাবেন?')} rows={v.value.owed} set={(owed) => set({ owed })} />
        <label class="yes"><input type="checkbox" required checked={false} key={v.value.id} /> <span>{t('The owner agrees that we write this down.', 'मालिक इसे लिखने के लिए राज़ी हैं।', 'মালিক এটা লিখে রাখতে রাজি।')}</span></label>
        <button class="btn">{t('Save this visit', 'यह एंट्री सहेजें', 'এই এন্ট্রি সেভ করুন')}</button>
      </form>
      <h2>{t(`${here.value.length} visited`, `${here.value.length} जगह गए`, `${here.value.length} জায়গায় যাওয়া হয়েছে`)}</h2>
      <ul class="rows">
        {here.value.toReversed().map((x) => (
          <li key={x.id}>
            <span><b>{x.name}</b> {showDate(x.date)}</span>
            <button type="button" class="link" onClick={() => ((v.value = x), scrollTo({ top: 0 }))}>{t('Change', 'बदलें', 'বদলান')}</button>
            <button type="button" class="link" onClick={() => confirm(t(`Delete ${x.name}?`, `${x.name} हटाएँ?`, `${x.name} মুছবেন?`)) && keep(visits.value.filter((o) => o.id !== x.id))}>{t('Delete', 'हटाएँ', 'মুছুন')}</button>
          </li>
        ))}
      </ul>
    </>
  );
}

