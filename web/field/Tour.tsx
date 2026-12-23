// The walkthrough: a made-up workshop, one spot lit at a time, one or two sentences each.
// The owner's own records are put aside while it runs and come back when it ends.

import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { read } from './Order.tsx';
import { endPretend, pretend, t, today, type Kit } from './store.ts';

const visit = (id: string, name: string, type: string, count: Record<string, number>, owes: [string, number][] = [], free = 0.5) =>
  ({ id, date: today(), district: 'howrah', name, phone: '', type, caps: Object.keys(count), count, free, owes: owes.map(([who, amount]) => ({ who, amount })), owed: [] });
const sample = (): Partial<Kit> => ({
  district: 'howrah',
  mine: { name: 'Sample Engineering', machines: { turn: 3, weld: 2, stamp: 1 }, workers: 8, cash: 50_000, free: 0.5, theirs: false, prices: {}, asked: [] },
  visits: [
    visit('s1', 'Sample Fabricators', 'fab', { shear: 1, weld: 3, bend: 1 }, [['Sample Coating', 60_000]]),
    visit('s2', 'Sample Coating', 'engg', { powder: 1, blast: 1 }, [['Sample Engineering', 45_000]]),
    visit('s3', 'Sample Engineering', 'engg', { turn: 3, weld: 2, stamp: 1 }, [['Sample Fabricators', 80_000]]),
  ],
});
const TENDER = 'Item: Tree Guard. Total Quantity 450. Delivery within 60 days.';

interface Step {
  at: string;
  find: string;
  say: [string, string, string];
}
const STEPS: Step[] = [
  { at: 'home', find: '.tiles', say: ['Forge helps a small workshop find work that pays. What follows is a made-up workshop. Your own records are put aside and come back at the end.', 'फ़ोर्ज छोटे कारख़ाने को कमाई वाला काम ढूँढने में मदद करता है। आगे एक नमूना कारख़ाना है। आपकी अपनी एंट्रियाँ अलग रखी हैं, अंत में लौट आएँगी।', 'ফোর্জ ছোট কারখানাকে লাভের কাজ খুঁজতে সাহায্য করে। এরপর একটি নমুনা কারখানা। আপনার নিজের এন্ট্রি আলাদা রাখা আছে, শেষে ফিরে আসবে।'] },
  { at: 'make', find: '#machines', say: ['Tap a machine once for each one you have. This workshop has three lathes, two welding sets and a press.', 'जितनी मशीनें हैं, उतनी बार दबाएँ। इस कारख़ाने में तीन लेथ, दो वेल्डिंग सेट और एक प्रेस है।', 'যতগুলো মেশিন আছে, ততবার চাপুন। এই কারখানায় তিনটি লেদ, দুটি ওয়েল্ডিং সেট আর একটি প্রেস আছে।'] },
  { at: 'make', find: '#means', say: ['Then say how many people work there and how much money can go in. Here it is eight people and ₹50,000.', 'फिर बताएँ कितने लोग हैं और कितना पैसा लग सकता है। यहाँ आठ लोग और ₹50,000 हैं।', 'তারপর বলুন কতজন কাজ করেন আর কত টাকা লাগানো যায়। এখানে আটজন আর ₹৫০,০০০।'] },
  { at: 'make', find: '#answer .best', say: ['This is what should earn the most, after wages and rent. The bar runs from a bad month to a good one.', 'मज़दूरी और किराये के बाद इसमें सबसे ज़्यादा कमाई होनी चाहिए। पट्टी बुरे महीने से अच्छे महीने तक जाती है।', 'মজুরি আর ভাড়ার পর এতেই সবচেয়ে বেশি আয় হওয়ার কথা। দাগটা খারাপ মাস থেকে ভালো মাস পর্যন্ত।'] },
  { at: 'make', find: '#theirs', say: ['Often money for steel is what holds a shop back, not machines. Asking the buyer to send the material can change everything.', 'अक्सर मशीन नहीं, लोहे का पैसा रोकता है। ख़रीदार से माल भेजने को कहें तो तस्वीर बदल सकती है।', 'প্রায়ই মেশিন নয়, লোহার টাকাই আটকায়। ক্রেতাকে মাল পাঠাতে বললে সব বদলে যেতে পারে।'] },
  { at: 'make', find: '#ask', say: ['Our prices are guesses. This is the one question to ask before spending anything. Type the answer in, and the list changes.', 'हमारे दाम अनुमान हैं। पैसा लगाने से पहले यही एक सवाल पूछें। जवाब भरें, सूची बदल जाएगी।', 'আমাদের দাম আন্দাজ। টাকা লাগানোর আগে এই একটা প্রশ্ন করুন। উত্তর লিখলে তালিকা বদলে যাবে।'] },
  { at: 'order', find: '#o-text', say: ['Got an order? Paste the tender or the WhatsApp message here. Forge reads what, how many and by when.', 'ऑर्डर मिला? टेंडर या WhatsApp संदेश यहाँ चिपकाएँ। क्या, कितने और कब तक, फ़ोर्ज पढ़ लेता है।', 'অর্ডার পেয়েছেন? টেন্ডার বা WhatsApp মেসেজ এখানে পেস্ট করুন। কী, কত আর কবে, ফোর্জ পড়ে নেয়।'] },
  { at: 'order', find: '#plan', say: ['It shares the work between the workshops you know, and tells you what to charge and how many days to promise.', 'काम आपके जाने हुए कारख़ानों में बँट जाता है। कितना दाम लें और कितने दिन कहें, यह भी पता चलता है।', 'কাজ আপনার চেনা কারখানাগুলোর মধ্যে ভাগ হয়ে যায়। কত দাম নেবেন আর কত দিন বলবেন, তাও জানা যায়।'] },
  { at: 'visit', find: 'form', say: ['Those workshops come from visits. Ten minutes each: their machines, how busy they are, who owes whom. Only with the owner’s yes.', 'वे कारख़ाने आपकी मुलाक़ातों से आते हैं। हर जगह दस मिनट: मशीनें, कितना काम है, किसका किस पर बक़ाया। मालिक की हाँ से ही।', 'ওই কারখানাগুলো আসে পরিদর্শন থেকে। প্রতিটিতে দশ মিনিট: মেশিন, কাজ কতটা, কে কার কাছে পাবেন। মালিক রাজি হলে তবেই।'] },
  { at: 'bills', find: '.answer', say: ['Here three workshops owe each other in a circle. This much can be crossed off without anyone paying cash.', 'यहाँ तीन कारख़ानों का एक-दूसरे पर घेरे में बक़ाया है। इतना बिना नक़द दिए कट सकता है।', 'এখানে তিনটি কারখানা একে অন্যের কাছে বৃত্তাকারে দেনায়। এতটা নগদ ছাড়াই কাটাকাটি হতে পারে।'] },
  { at: 'home', find: '.files', say: ['Everything stays on your phone and works without signal. Save a file now and then in case the phone is lost.', 'सब कुछ आपके फ़ोन में रहता है और बिना नेटवर्क चलता है। फ़ोन खो जाए, इसलिए कभी-कभी फ़ाइल सहेज लें।', 'সবকিছু আপনার ফোনেই থাকে আর নেটওয়ার্ক ছাড়াই চলে। ফোন হারালে যাতে অসুবিধা না হয়, মাঝে মাঝে ফাইল সেভ করুন।'] },
];

export const step = signal<number | null>(null);
export function startTour() {
  pretend({ ...sample(), order: undefined });
  step.value = 0;
}
function endTour(to: string) {
  step.value = null;
  endPretend();
  location.hash = to;
}

export function Tour() {
  const box = useRef<HTMLDivElement>(null), i = step.value;
  useEffect(() => {
    if (i === null) return;
    const s = STEPS[i];
    if (location.hash.slice(1) !== s.at) location.hash = s.at;
    if (s.at === 'order') read(TENDER);
    let lit: Element | null = null, tries = 0;
    const seek = setInterval(() => {
      const el = document.querySelector(`main[data-at="${s.at}"] ${s.find}`);
      if (!el && ++tries < 40) return;
      clearInterval(seek);
      if (!el) return;
      lit = el;
      el.classList.add('lit');
      // Leave the header above and the words below in view.
      const r = el.getBoundingClientRect(), room = innerHeight - (box.current?.offsetHeight ?? 220) - 70, top = scrollY + r.top - 70 - Math.max(0, (room - r.height) / 2);
      scrollTo({ top: Math.max(0, top), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }, 60);
    box.current?.querySelector<HTMLElement>('.next')?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => e.key === 'Escape' && endTour('home');
    addEventListener('keydown', key);
    return () => {
      clearInterval(seek);
      lit?.classList.remove('lit');
      removeEventListener('keydown', key);
    };
  }, [i]);
  if (i === null) return null;
  const last = i === STEPS.length - 1;
  return (
    <div class="tour" ref={box} role="dialog" aria-label={t('Walkthrough', 'परिचय', 'পরিচয়')}>
      <div class="kit">
        <p aria-live="polite">{t(...STEPS[i].say)}</p>
        <div class="tour-act">
          <span>{i + 1} / {STEPS.length}</span>
          {!last && <button type="button" class="link" onClick={() => endTour('home')}>{t('Stop', 'बंद करें', 'বন্ধ করুন')}</button>}
          {i > 0 && <button type="button" class="btn quiet" onClick={() => (step.value = i - 1)}>{t('Back', 'पीछे', 'পিছনে')}</button>}
          <button type="button" class="btn next" onClick={() => (last ? endTour('make') : (step.value = i + 1))}>{last ? t('Use my machines', 'अपनी मशीनें डालें', 'নিজের মেশিন দিন') : t('Next', 'आगे', 'পরে')}</button>
        </div>
      </div>
    </div>
  );
}
