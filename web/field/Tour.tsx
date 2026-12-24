// The walkthrough: a made-up workshop, one spot lit at a time, one or two sentences each.
// The owner's own records are put aside while it runs and come back when it ends.

import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { opened } from './Compare.tsx';
import { read } from './Order.tsx';
import { pairUp } from '../../engine/twins.ts';
import { endPretend, inDays, pretend, t, today, type Kit } from './store.ts';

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
const HELP = (): Partial<Kit> => {
  // [kind, people before and after where they joined, the same for the twin, sales in thousands likewise]
  const made: [string, number, number, number, number, number, number, number, number][] = [
    ['fab', 8, 11, 9, 9, 240, 330, 260, 250], ['fab', 5, 6, 5, 5, 120, 118, 130, 150], ['engg', 12, 14, 10, 11, 400, 520, 310, 330], ['engg', 6, 6, 6, 5, 150, 170, 160, 120],
    ['engg', 4, 5, 4, 4, 90, 80, 85, 95], ['pumps', 10, 13, 11, 12, 350, 460, 380, 390], ['fab', 14, 16, 13, 13, 500, 540, 450, 480],
  ];
  const one = (id: string, name: string, type: string, a: number, a2: number, s: number, s2: number, joined?: string, twin?: string) =>
    ({ ...visit(id, name, type, {}), counts: [{ date: inDays(-125), people: a, sales: s * 1000 }, { date: inDays(-6), people: a2, sales: s2 * 1000 }], joined, twin });
  const sets = made.flatMap(([k, a, a2, b, b2, s, s2, r, r2], i) => [one(`j${i}`, `Sample ${i + 1}`, k, a, a2, s, s2, inDays(-110), `t${i}`), one(`t${i}`, `Sample ${i + 11}`, k, b, b2, r, r2)]);
  const first = (id: string, name: string, days: number, people: number) => ({ ...visit(id, name, 'fab', {}), counts: [{ date: inDays(days), people }] });
  return { district: 'howrah', visits: pairUp([...sets, { ...first('w1', 'Sample 8', -98, 7), joined: inDays(-95) }, first('w2', 'Sample 18', -97, 8), first('w3', 'Sample 20', -3, 6)]) };
};
const TENDER = 'Item: Tree Guard. Total Quantity 450. Delivery within 60 days.';

interface Step {
  at: string;
  find: string;
  /** a workshop to unfold on the comparison page */
  open?: string;
  say: [string, string, string];
}
const KIT: Step[] = [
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
  { at: 'home', find: '.tiles.four a:last-child', say: ['Once some workshops have joined, this checks whether it helped, by setting each beside a similar one that has not. It has its own short walkthrough.', 'कुछ कारख़ाने जुड़ जाएँ, तो यहाँ पता चलता है कि फ़ायदा हुआ या नहीं। हर एक को वैसे ही एक न जुड़े कारख़ाने से मिलाते हैं। इसका अपना छोटा परिचय है।', 'কিছু কারখানা যোগ দিলে এখানে দেখা যায় লাভ হল কি না। প্রতিটির পাশে তেমনই একটি রাখা হয় যেটি যোগ দেয়নি। এর নিজের ছোট পরিচয় আছে।'] },
  { at: 'home', find: '.files', say: ['Everything stays on your phone and works without signal. Save a file now and then in case the phone is lost.', 'सब कुछ आपके फ़ोन में रहता है और बिना नेटवर्क चलता है। फ़ोन खो जाए, इसलिए कभी-कभी फ़ाइल सहेज लें।', 'সবকিছু আপনার ফোনেই থাকে আর নেটওয়ার্ক ছাড়াই চলে। ফোন হারালে যাতে অসুবিধা না হয়, মাঝে মাঝে ফাইল সেভ করুন।'] },
];

const COMPARE: Step[] = [
  { at: 'compare', find: '#why', say: ['Did joining help? A busy year lifts everyone, so growing is not enough. Set each workshop that joined beside a twin that did not. These ones are made up.', 'जुड़ने से फ़ायदा हुआ? अच्छे साल में सबका काम बढ़ता है, इसलिए सिर्फ़ बढ़ना काफ़ी नहीं। हर जुड़े कारख़ाने को एक न जुड़े जोड़ीदार से मिलाएँ। ये सब नमूने हैं।', 'যোগ দিয়ে লাভ হল? ভালো বছরে সবার কাজ বাড়ে, তাই শুধু বাড়াটা যথেষ্ট নয়। যোগ দেওয়া প্রতিটি কারখানাকে যোগ না দেওয়া এক জুড়ির পাশে রাখুন। এগুলো সবই নমুনা।'] },
  { at: 'visit', find: 'form .grid', say: ['It starts at the first visit. Ask how many people work there, owner included, and last month’s sales if they will say. Do this before anyone joins.', 'शुरुआत पहली मुलाक़ात से होती है। पूछें मालिक समेत कितने लोग काम करते हैं, और बताएँ तो पिछले महीने की बिक्री। यह किसी के जुड़ने से पहले करें।', 'শুরু প্রথম পরিদর্শন থেকেই। জিজ্ঞেস করুন মালিকসহ কতজন কাজ করেন, আর বললে গত মাসের বিক্রি। কেউ যোগ দেওয়ার আগেই এটা করুন।'] },
  { at: 'compare', find: '#w-w3 .hand', open: 'w3', say: ['When a workshop joins, open it here and press “They joined”. The kit picks the twin: same kind of work, about the same size. You can’t choose it, which keeps the choice fair.', 'कोई कारख़ाना जुड़े तो उसे यहाँ खोलें और “ये जुड़ गए” दबाएँ। जोड़ीदार ऐप चुनता है: वैसा ही काम, लगभग उतना ही बड़ा। आप नहीं चुन सकते, ताकि चुनाव निष्पक्ष रहे।', 'কোনো কারখানা যোগ দিলে এখানে সেটি খুলে “যোগ দিয়েছেন” চাপুন। জুড়ি অ্যাপই বাছে: একই ধরনের কাজ, প্রায় একই আকার। আপনি বাছতে পারবেন না, তাই বাছাই ন্যায্য থাকে।'] },
  { at: 'compare', find: '#w-w1', open: 'w1', say: ['After ninety days the kit says who to count again. Count both, in the same weeks. Write 0 if one has closed: leaving it out would make things look better than they are.', 'नब्बे दिन बाद ऐप बताता है किसे फिर गिनना है। दोनों को उन्हीं हफ़्तों में गिनें। बंद हो गया हो तो 0 लिखें। छोड़ देने से तस्वीर झूठी अच्छी दिखेगी।', 'নব্বই দিন পর অ্যাপ বলে দেয় কাকে আবার গুনতে হবে। দুজনকেই একই সময়ে গুনুন। বন্ধ হয়ে গেলে ০ লিখুন। বাদ দিলে ছবিটা মিথ্যে ভালো দেখাবে।'] },
  { at: 'compare', find: '#people', say: ['Here is the answer for people. The bar is where the truth probably lies. All of it is right of the dashed line, so those who joined did better.', 'यह लोगों का जवाब है। सच शायद इसी पट्टी के भीतर है। पूरी पट्टी टूटी रेखा के दाईं ओर है, यानी जुड़ने वालों का हाल बेहतर रहा।', 'এটা কর্মীদের উত্তর। সত্যিটা সম্ভবত এই দাগের মধ্যেই। পুরো দাগটা কাটা রেখার ডানদিকে, মানে যাঁরা যোগ দিয়েছেন তাঁরা ভালো করেছেন।'] },
  { at: 'compare', find: '#sales', say: ['For sales the bar crosses the dashed line. That is not a yes, even though the middle looks good. It says how many pairs would settle it.', 'बिक्री में पट्टी टूटी रेखा को पार करती है। बीच का अंक अच्छा दिखे, तब भी यह “हाँ” नहीं है। कितने जोड़ों से बात साफ़ होगी, यह भी लिखा है।', 'বিক্রিতে দাগটা কাটা রেখা পেরিয়ে গেছে। মাঝের সংখ্যা ভালো দেখালেও এটা “হ্যাঁ” নয়। কতগুলো জুড়ি হলে নিশ্চিত হওয়া যাবে, তাও লেখা আছে।'] },
  { at: 'compare', find: '#fair', say: ['One last thing: keen owners join first, and might have grown anyway. If you can’t take everyone at once, toss a coin for who goes first. That makes the test fair.', 'आख़िरी बात: जोशीले मालिक पहले जुड़ते हैं, वे वैसे भी बढ़ सकते थे। सबको एक साथ न ले सकें तो सिक्का उछालें कि पहले कौन। तभी तुलना निष्पक्ष होगी।', 'শেষ কথা: উৎসাহী মালিকরা আগে যোগ দেন, তাঁরা হয়তো এমনিতেই বাড়তেন। সবাইকে একসঙ্গে নিতে না পারলে টস করে ঠিক করুন কে আগে। তাতেই তুলনা ন্যায্য হয়।'] },
];
const TOURS = { kit: KIT, compare: COMPARE };

const which = signal<keyof typeof TOURS>('kit');
export const step = signal<number | null>(null);
export function startTour(name: keyof typeof TOURS) {
  pretend(name === 'kit' ? { ...sample(), order: undefined } : HELP());
  which.value = name;
  step.value = 0;
}
function endTour(to: string) {
  step.value = null;
  opened.value = '';
  endPretend();
  location.hash = to;
}

export function Tour() {
  const box = useRef<HTMLDivElement>(null), i = step.value, STEPS = TOURS[which.value], home = which.value === 'kit' ? 'home' : 'compare';
  useEffect(() => {
    if (i === null) return;
    const s = STEPS[i];
    if (location.hash.slice(1) !== s.at) location.hash = s.at;
    if (s.at === 'order') read(TENDER);
    opened.value = s.open ?? '';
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
    const key = (e: KeyboardEvent) => e.key === 'Escape' && endTour(home);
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
          {!last && <button type="button" class="link" onClick={() => endTour(home)}>{t('Stop', 'बंद करें', 'বন্ধ করুন')}</button>}
          {i > 0 && <button type="button" class="btn quiet" onClick={() => (step.value = i - 1)}>{t('Back', 'पीछे', 'পিছনে')}</button>}
          <button type="button" class="btn next" onClick={() => (last ? endTour(home === 'home' ? 'make' : home) : (step.value = i + 1))}>{last ? (home === 'home' ? t('Use my machines', 'अपनी मशीनें डालें', 'নিজের মেশিন দিন') : t('Start with mine', 'अपने से शुरू करें', 'নিজেরটা শুরু করুন')) : t('Next', 'आगे', 'পরে')}</button>
        </div>
      </div>
    </div>
  );
}
