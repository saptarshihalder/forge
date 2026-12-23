import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { ladder, setUp, worthChecking } from '../../engine/ladder.ts';
import { world } from '../data.ts';
import { Icon } from '../Icon.tsx';
import { chance, here, lang, newId, place, saveFile, addFile, showDate, t, today, visits, type Visit } from './store.ts';

const named = (n: { en: string; hi: string; bn: string }) => [n.en, n.hi, n.bn][lang.value];
const fresh = (): Visit => ({ id: newId(), date: today(), district: place.value, name: '', phone: '', type: '', caps: [], owes: [], owed: [] });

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
  const v = useSignal<Visit>(fresh()), more = useSignal(false), said = useSignal(''), next = useNext();
  const set = (x: Partial<Visit>) => ((v.value = { ...v.value, ...x }), (said.value = ''));
  const type = world.types.get(v.value.type), usual = (id: string) => ['core', 'common', 'some'].includes(type?.has.get(id) ?? '');
  const first = world.caps.filter((c) => (type ? usual(c.id) : ['machine', 'sheet'].includes(c.family)) || next.includes(c.index) || v.value.caps.includes(c.id));
  const chip = (c: (typeof world.caps)[number]) => (
    <label class="chip" key={c.id}>
      <input type="checkbox" checked={v.value.caps.includes(c.id)} onChange={(e) => set({ caps: e.currentTarget.checked ? [...v.value.caps, c.id] : v.value.caps.filter((x) => x !== c.id) })} />
      <span><Icon id={c.id} size={26} />{named(c.name)}</span>
    </label>
  );
  const save = (e: Event) => {
    e.preventDefault();
    visits.value = [...visits.value.filter((o) => o.id !== v.value.id), { ...v.value, name: v.value.name.trim(), district: place.value }];
    said.value = t(`Saved ${v.value.name}.`, `${v.value.name} सहेज लिया।`, `${v.value.name} সেভ হয়েছে।`);
    v.value = fresh();
    more.value = false;
    scrollTo({ top: 0 });
  };
  const load = async (e: { currentTarget: HTMLInputElement }) => {
    const input = e.currentTarget, file = input.files?.[0];
    if (!file) return;
    const n = addFile(await file.text());
    said.value = n === null ? t('That is not a field kit file.', 'यह फ़ील्ड किट की फ़ाइल नहीं है।', 'এটা ফিল্ড কিটের ফাইল নয়।') : t(`Added ${n} new records.`, `${n} नई एंट्री जुड़ीं।`, `${n}টি নতুন এন্ট্রি যোগ হয়েছে।`);
    input.value = '';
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
        <fieldset class="field">
          <legend>{t('What can they do here today?', 'यहाँ आज कौन-सा काम हो सकता है?', 'এখানে আজ কোন কাজ করা যায়?')}</legend>
          <div class="chips">{(more.value ? world.caps : first).map(chip)}</div>
          {!more.value && <button type="button" class="link" onClick={() => (more.value = true)}>{t('Show all 64', 'सभी 64 दिखाएँ', 'সব ৬৪টি দেখান')}</button>}
        </fieldset>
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
            <button type="button" class="link" onClick={() => confirm(t(`Delete ${x.name}?`, `${x.name} हटाएँ?`, `${x.name} মুছবেন?`)) && (visits.value = visits.value.filter((o) => o.id !== x.id))}>{t('Delete', 'हटाएँ', 'মুছুন')}</button>
          </li>
        ))}
      </ul>
      <div class="files">
        <button type="button" class="btn quiet" onClick={saveFile}>{t('Save to a file', 'फ़ाइल में सहेजें', 'ফাইলে সেভ করুন')}</button>
        <label class="btn quiet">{t('Add a colleague’s file', 'साथी की फ़ाइल जोड़ें', 'সঙ্গীর ফাইল যোগ করুন')}<input class="sr" type="file" accept=".json,application/json" onChange={load} /></label>
      </div>
    </>
  );
}

