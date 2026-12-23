import '@fontsource-variable/anek-latin/wdth.css';
import '@fontsource-variable/anek-devanagari/wdth.css';
import '@fontsource-variable/anek-bangla/wdth.css';
import { effect, signal } from '@preact/signals';
import { render } from 'preact';
import { DistrictSelect } from './DistrictSelect.tsx';
import { BillsView } from './Bills.tsx';
import { LetterView } from './Letter.tsx';
import { OrderView } from './Order.tsx';
import { lang, lost, names, t } from './store.ts';
import { TestView } from './Test.tsx';
import { VisitView } from './Visit.tsx';
import '../style.css';
import './field.css';

const TABS = ['visit', 'bills', 'test', 'order', 'letter'] as const;
type Tab = (typeof TABS)[number];
const VIEW = { visit: VisitView, bills: BillsView, test: TestView, order: OrderView, letter: LetterView };
const from = () => (TABS.includes(location.hash.slice(1) as Tab) ? (location.hash.slice(1) as Tab) : 'visit');
const tab = signal<Tab>(from());
addEventListener('hashchange', () => ((tab.value = from()), scrollTo({ top: 0 })));
effect(() => {
  document.documentElement.lang = ['en-IN', 'hi', 'bn'][lang.value];
});

function App() {
  const View = VIEW[tab.value];
  const label: Record<Tab, string> = {
    visit: t('Visit', 'जाँच-पड़ताल', 'পরিদর্শন'), bills: t('Bills', 'बिल', 'বিল'), test: t('Test', 'टेस्ट', 'টেস্ট'),
    order: t('Order', 'ऑर्डर', 'অর্ডার'), letter: t('Letter', 'चिट्ठी', 'চিঠি'),
  };
  return (
    <>
      <header class="bar screen">
        <div class="kit">
          <a class="home" href="index.html">Forge</a>
          <DistrictSelect />
          <select aria-label="Language" value={lang.value} onChange={(e) => (lang.value = Number(e.currentTarget.value))}>
            {['English', 'हिन्दी', 'বাংলা'].map((l, i) => <option value={i}>{l}</option>)}
          </select>
        </div>
        <nav class="kit">{TABS.map((x) => <a href={`#${x}`} aria-current={tab.value === x ? 'page' : undefined}>{label[x]}</a>)}</nav>
      </header>
      <main class="kit">
        <h1 class="screen">{label[tab.value]}</h1>
        {lost.value && <p class="wrong">{t('This browser is not keeping your records. Save to a file before you close it.', 'यह ब्राउज़र आपकी एंट्रियाँ नहीं रख रहा। बंद करने से पहले फ़ाइल में सहेजें।', 'এই ব্রাউজার আপনার এন্ট্রি রাখছে না। বন্ধ করার আগে ফাইলে সেভ করুন।')}</p>}
        <View />
        <p class="small screen foot-note">{t('Records stay on this phone. Nothing is sent anywhere unless you send it.', 'एंट्रियाँ इसी फ़ोन में रहती हैं। आपके भेजे बिना कुछ कहीं नहीं जाता।', 'এন্ট্রি এই ফোনেই থাকে। আপনি না পাঠালে কিছুই কোথাও যায় না।')}</p>
        <datalist id="names">{names.value.map((n) => <option value={n} />)}</datalist>
      </main>
    </>
  );
}

render(<App />, document.getElementById('app')!);

// Keep a copy for places without signal, with the fonts for all three languages.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then(async () => {
    const sw = await navigator.serviceWorker.ready;
    await Promise.allSettled([document.fonts.load("600 16px 'Anek Devanagari Variable'", 'क'), document.fonts.load("600 16px 'Anek Bangla Variable'", 'ক'), document.fonts.ready]);
    const files = performance.getEntriesByType('resource').map((r) => r.name).filter((u) => u.startsWith(location.origin));
    sw.active?.postMessage([location.pathname, ...new Set(files)]);
  }).catch(() => {});
}
