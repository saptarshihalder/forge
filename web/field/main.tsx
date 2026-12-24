import '@fontsource-variable/anek-latin/wdth.css';
import '@fontsource-variable/anek-devanagari/wdth.css';
import '@fontsource-variable/anek-bangla/wdth.css';
import { effect, signal } from '@preact/signals';
import { render } from 'preact';
import { CompareView } from './Compare.tsx';
import { DistrictSelect } from './DistrictSelect.tsx';
import { BillsView } from './Bills.tsx';
import { helped, HomeView } from './Home.tsx';
import { LetterView } from './Letter.tsx';
import { MakeView } from './Make.tsx';
import { OrderView } from './Order.tsx';
import { demo, lang, lost, names, t } from './store.ts';
import { TestView } from './Test.tsx';
import { startTour, step, Tour } from './Tour.tsx';
import { VisitView } from './Visit.tsx';
import '../style.css';
import './field.css';

const VIEW = { home: () => <HomeView tour={() => startTour('kit')} />, make: MakeView, order: OrderView, visit: VisitView, bills: BillsView, test: TestView, letter: LetterView, compare: () => <CompareView tour={() => startTour('compare')} /> };
type Page = keyof typeof VIEW;
const from = () => (Object.hasOwn(VIEW, location.hash.slice(1)) ? (location.hash.slice(1) as Page) : 'home');
const at = signal<Page>(from());
addEventListener('hashchange', () => {
  at.value = from();
  scrollTo({ top: 0, behavior: 'instant' });
});
if (location.hash === '#tour') startTour('kit');
if (location.hash === '#tour-compare') startTour('compare');
effect(() => {
  document.documentElement.lang = ['en-IN', 'hi', 'bn'][lang.value];
});

function App() {
  const page = at.value, View = VIEW[page], touring = step.value !== null;
  const title: Record<Page, string> = {
    home: t('Find work that pays', 'कमाई वाला काम ढूँढें', 'লাভের কাজ খুঁজুন'), make: t('What should I make?', 'मैं क्या बनाऊँ?', 'আমি কী বানাব?'), order: t('Plan an order', 'ऑर्डर की योजना', 'অর্ডারের পরিকল্পনা'),
    visit: t('Visit a workshop', 'कारख़ाने जाएँ', 'কারখানায় যান'), bills: t('Cancel bills', 'बिल आपस में काटें', 'বিল কাটাকাটি'), test: t('Test a workshop', 'कारख़ाने की जाँच', 'কারখানার পরীক্ষা'), letter: t('Write to the DIC', 'DIC को चिट्ठी', 'DIC-কে চিঠি'), compare: helped(),
  };
  return (
    <>
      <header class="bar screen" inert={touring}>
        <div class="kit">
          {page === 'home' ? <a class="home" href="index.html">Forge</a> : <a class="home" href="#home"><span aria-hidden="true">‹ </span>{t('Home', 'होम', 'হোম')}</a>}
          <DistrictSelect />
          <select aria-label="Language" value={lang.value} onChange={(e) => (lang.value = Number(e.currentTarget.value))}>
            {['English', 'हिन्दी', 'বাংলা'].map((l, i) => <option value={i}>{l}</option>)}
          </select>
        </div>
      </header>
      <main class="kit" data-at={page} inert={touring}>
        <h1 class="screen">{title[page]}</h1>
        {demo.value && <p class="said">{t('Example only', 'सिर्फ़ नमूना', 'শুধু নমুনা')}</p>}
        {lost.value && <p class="wrong">{t('This browser is not keeping your records. Save to a file before you close it.', 'यह ब्राउज़र आपकी एंट्रियाँ नहीं रख रहा। बंद करने से पहले फ़ाइल में सहेजें।', 'এই ব্রাউজার আপনার এন্ট্রি রাখছে না। বন্ধ করার আগে ফাইলে সেভ করুন।')}</p>}
        <View />
        <p class="small screen foot-note">{t('Records stay on this phone. Nothing is sent anywhere unless you send it.', 'एंट्रियाँ इसी फ़ोन में रहती हैं। आपके भेजे बिना कुछ कहीं नहीं जाता।', 'এন্ট্রি এই ফোনেই থাকে। আপনি না পাঠালে কিছুই কোথাও যায় না।')}</p>
        <datalist id="names">{names.value.map((n) => <option value={n} />)}</datalist>
      </main>
      <Tour />
    </>
  );
}

render(<App />, document.getElementById('app')!);

// Keep a copy for places without signal, with the fonts for all three languages.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then(async () => {
    const sw = await navigator.serviceWorker.ready;
    await Promise.allSettled([document.fonts.load("600 16px 'Anek Devanagari Variable'", 'क'), document.fonts.load("600 16px 'Anek Bangla Variable'", 'ক'), document.fonts.ready]);
    const icons = [...document.querySelectorAll<HTMLLinkElement>('link[rel~=icon], link[rel=manifest]')].map((l) => l.href);
    const files = performance.getEntriesByType('resource').map((r) => r.name).filter((u) => u.startsWith(location.origin));
    sw.active?.postMessage([location.pathname, ...new Set([...files, ...icons])]);
  }).catch(() => {});
}
