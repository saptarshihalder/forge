import { signal, useSignal } from '@preact/signals';
import { Icon } from '../Icon.tsx';
import { addFile, here, mine, order, saveFile, t } from './store.ts';

/** Chrome offers to install the page; we keep the offer until the button is pressed. */
const offer = signal<(Event & { prompt(): void }) | null>(null);
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  offer.value = e as Event & { prompt(): void };
});
addEventListener('appinstalled', () => (offer.value = null));
const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const apple = /iPhone|iPad/.test(navigator.userAgent);

const Tile = (p: { to: string; icon: string; name: string; what: string; big?: boolean }) => (
  <a class={p.big ? 'tile big' : 'tile'} href={`#${p.to}`}><Icon id={p.icon} size={p.big ? 44 : 34} /><span><b>{p.name}</b>{p.what}</span></a>
);

/** "Did it help?" */
export const helped = () => t('Did it help?', 'क्या फ़ायदा हुआ?', 'কাজে লাগল কি?');

export function HomeView({ tour }: { tour(): void }) {
  const said = useSignal(''), any = Object.values(mine.value.machines).some((n) => n > 0), lots = order.value.lots.filter((l) => l.good === undefined).length, joined = here.value.filter((v) => v.joined).length;
  const load = async (e: { currentTarget: HTMLInputElement }) => {
    const input = e.currentTarget, file = input.files?.[0];
    if (!file) return;
    const n = addFile(await file.text());
    said.value = n === null ? t('That is not a Forge file.', 'यह फ़ोर्ज की फ़ाइल नहीं है।', 'এটা ফোর্জের ফাইল নয়।') : t(`Added ${n} new records.`, `${n} नई एंट्री जुड़ीं।`, `${n}টি নতুন এন্ট্রি যোগ হয়েছে।`);
    input.value = '';
  };
  return (
    <>
      <button type="button" class="show-me" onClick={tour}><b>{t('New here? Show me how', 'पहली बार? मुझे दिखाएँ', 'প্রথমবার? আমাকে দেখান')}</b><span>{t('Two minutes, with a made-up workshop', 'दो मिनट, एक नमूना कारख़ाने के साथ', 'দুই মিনিট, একটি নমুনা কারখানা দিয়ে')}</span></button>
      <h2>{t('For your workshop', 'आपके कारख़ाने के लिए', 'আপনার কারখানার জন্য')}</h2>
      <div class="tiles">
        <Tile big to="make" icon="turn" name={t('What should I make?', 'मैं क्या बनाऊँ?', 'আমি কী বানাব?')} what={any ? t('See your answer', 'अपना जवाब देखें', 'আপনার উত্তর দেখুন') : t('Tell us your machines, see what pays', 'अपनी मशीनें बताएँ, देखें किसमें कमाई है', 'মেশিনের কথা বলুন, দেখুন কোনটায় আয়')} />
        <Tile big to="order" icon="gauge" name={t('Plan an order', 'ऑर्डर की योजना', 'অর্ডারের পরিকল্পনা')} what={lots ? t(`${lots} lot${lots > 1 ? 's' : ''} still out`, `${lots} लॉट अभी बाहर`, `${lots}টি লট এখনও বাইরে`) : t('Price, days, and who does what', 'दाम, दिन, और कौन क्या करेगा', 'দাম, দিন, আর কে কী করবেন')} />
      </div>
      <h2>{t('For your district', 'आपके ज़िले के लिए', 'আপনার জেলার জন্য')}</h2>
      <div class="tiles four">
        <Tile to="visit" icon="fit" name={t('Visit a workshop', 'कारख़ाने जाएँ', 'কারখানায় যান')} what={here.value.length ? t(`${here.value.length} done`, `${here.value.length} हो गए`, `${here.value.length}টি হয়েছে`) : t('Write down what they have', 'उनके पास क्या है, लिखें', 'ওঁদের কী আছে, লিখুন')} />
        <Tile to="bills" icon="cert" name={t('Cancel bills', 'बिल आपस में काटें', 'বিল কাটাকাটি')} what={t('Debts that run in a circle', 'घेरे में घूमते बक़ाये', 'বৃত্তে ঘোরা বকেয়া')} />
        <Tile to="test" icon="bore" name={t('Test a workshop', 'कारख़ाने की जाँच', 'কারখানার পরীক্ষা')} what={t('Two small pieces of steel', 'लोहे के दो छोटे टुकड़े', 'লোহার দুটি ছোট টুকরো')} />
        <Tile to="letter" icon="code" name={t('Write to the DIC', 'DIC को चिट्ठी', 'DIC-কে চিঠি')} what={t('Ask for shared machines', 'साझा मशीनें माँगें', 'যৌথ মেশিন চান')} />
        <Tile to="compare" icon="balance" name={helped()} what={joined ? t(`${joined} joined`, `${joined} जुड़े`, `${joined}টি যোগ দিয়েছে`) : t('Workshops that joined, beside similar ones that did not', 'जुड़े हुए कारख़ाने, और वैसे ही जो नहीं जुड़े', 'যাঁরা যোগ দিয়েছেন, আর তেমনই যাঁরা দেননি')} />
      </div>
      <h2>{t('Keep it safe', 'सँभालकर रखें', 'যত্নে রাখুন')}</h2>
      <p class="said" role="status">{said.value}</p>
      <div class="files">
        <button type="button" class="btn quiet" onClick={saveFile}>{t('Save to a file', 'फ़ाइल में सहेजें', 'ফাইলে সেভ করুন')}</button>
        <label class="btn quiet">{t('Open a saved file', 'सहेजी फ़ाइल खोलें', 'সেভ করা ফাইল খুলুন')}<input class="sr" type="file" accept=".json,application/json" onChange={load} /></label>
        {offer.value && <button type="button" class="btn" onClick={() => offer.value!.prompt()}>{t('Put it on this phone', 'इस फ़ोन पर रखें', 'এই ফোনে রাখুন')}</button>}
      </div>
      {!installed && !offer.value && <p class="small">{apple ? t('To keep it like an app: tap Share, then Add to Home Screen.', 'ऐप की तरह रखने के लिए: Share दबाएँ, फिर Add to Home Screen।', 'অ্যাপের মতো রাখতে: Share চাপুন, তারপর Add to Home Screen।') : t('To keep it like an app: open the browser menu, then Add to Home screen.', 'ऐप की तरह रखने के लिए: ब्राउज़र का मेनू खोलें, फिर Add to Home screen।', 'অ্যাপের মতো রাখতে: ব্রাউজারের মেনু খুলুন, তারপর Add to Home screen।')}</p>}
      <p class="small">{t('A colleague’s file adds their visits and tests to yours. Nothing is counted twice.', 'साथी की फ़ाइल खोलने पर उनकी एंट्रियाँ आपकी में जुड़ जाती हैं। कुछ भी दो बार नहीं गिना जाता।', 'সঙ্গীর ফাইল খুললে তাঁর এন্ট্রি আপনারটায় যোগ হয়। কিছুই দুবার গোনা হয় না।')}</p>
    </>
  );
}
