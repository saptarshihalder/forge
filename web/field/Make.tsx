import { useSignal } from '@preact/signals';
import { useEffect, useMemo } from 'preact/hooks';
import { grow, type Add, type Stage } from '../../engine/grow.ts';
import { askFirst, choose, jobWork, whatToMake, type Ask, type Choice } from '../../engine/shop.ts';
import { book, world } from '../data.ts';
import { list, lower } from '../format.ts';
import { Busy, Count, Field, Machines, named, Pick, WhatsApp } from './parts.tsx';
import { lang, mine, near, order, t, workshop, type Mine } from './store.ts';

const N = book.items.length;
const COMMON = ['turn', 'weld', 'drill', 'shear', 'stamp', 'bend', 'mill', 'tube', 'tig', 'grind.surf', 'powder', 'wind', 'fit'];
/** Rounded the way people speak: nobody earns "₹3,302". */
export const about = (n: number) => {
  const a = Math.abs(n), s = a < 1000 ? 100 : a < 20_000 ? 500 : a < 100_000 ? 1000 : 10_000, x = Math.round(a / s) * s;
  return `${n < 0 && x ? '−' : ''}₹${x.toLocaleString('en-IN')}`;
};
const exact = (n: number) => `₹${(n < 10 ? Math.round(n * 10) / 10 : Math.round(n)).toLocaleString('en-IN')}`;
const cap = (k: number) => named(world.caps[k].name);
const joined = (xs: string[]) => (lang.value === 0 ? list(xs.map((x) => x[0].toLowerCase() + x.slice(1))) : xs.join(', '));

const set = (x: Partial<Mine>) => (mine.value = { ...mine.value, ...x });

const HOLDS = () => ({
  money: t('Money for material runs out first.', 'सबसे पहले माल का पैसा कम पड़ता है।', 'সবার আগে মালের টাকায় টান পড়ে।'),
  machines: t('Your machines are full first.', 'सबसे पहले मशीनें भर जाती हैं।', 'সবার আগে মেশিন ভরে যায়।'),
  people: t('You run out of hands first.', 'सबसे पहले लोग कम पड़ते हैं।', 'সবার আগে লোক কম পড়ে।'),
  orders: t('You could make more than we think you can sell.', 'जितना बिक सकता है, आप उससे ज़्यादा बना सकते हैं।', 'যত বিক্রি হতে পারে, আপনি তার চেয়ে বেশি বানাতে পারেন।'),
});

/** Low, likely and high on one line, with zero marked. */
function Span({ c }: { c: Choice }) {
  const [low, , high] = c.profit, a = Math.min(0, low), b = Math.max(high, c.now.profit), at = (v: number) => `${(100 * (v - a)) / (b - a || 1)}%`;
  return (
    <div class="span">
      <div class="track"><i style={`left:${at(low)};right:calc(100% - ${at(high)})`} /><b style={`left:${at(c.now.profit)}`} />{a < 0 && <u style={`left:${at(0)}`} />}</div>
      <p><span>{t('bad month', 'बुरा महीना', 'খারাপ মাস')} {about(low)}</span><span>{t('good month', 'अच्छा महीना', 'ভালো মাস')} {about(high)}</span></p>
    </div>
  );
}

function Sums({ c }: { c: Choice }) {
  const e = c.now.each, left = e.price - e.material - e.sent - e.wages - e.running - e.over;
  const rows: [string, number][] = [
    [mine.value.theirs ? t('Spoiled material', 'ख़राब हुआ माल', 'নষ্ট মাল') : t('Material', 'माल', 'মাল'), e.material], [t('Work you send out', 'बाहर का काम', 'বাইরের কাজ'), e.sent], [t('Wages', 'मज़दूरी', 'মজুরি'), e.wages],
    [t('Power, tools, repairs', 'बिजली, टूल, मरम्मत', 'বিদ্যুৎ, টুল, মেরামত'), e.running], [t('Rent, phone, delivery', 'किराया, फ़ोन, ढुलाई', 'ভাড়া, ফোন, পৌঁছানো'), e.over],
  ];
  return (
    <details class="more">
      <summary>{t('Show the sums', 'हिसाब दिखाएँ', 'হিসেব দেখান')}</summary>
      <table class="done sums">
        <tbody>
          <tr><th scope="row">{mine.value.theirs ? t('They pay you for one', 'एक के काम का', 'একটির কাজের জন্য') : t('Price of one', 'एक का दाम', 'একটির দাম')}</th><td>{exact(e.price)}</td></tr>
          {rows.filter(([, v]) => v >= 0.05).map(([n, v]) => <tr><th scope="row">{n}</th><td>−{exact(v)}</td></tr>)}
          <tr><th scope="row"><b>{t('Left for you', 'आपका बचा', 'আপনার থাকে')}</b></th><td><b>{exact(left)}</b></td></tr>
        </tbody>
      </table>
      <p class="small">
        {t(
          `You pay back what you put in after about ${Math.max(1, Math.ceil(c.payback))} month${Math.ceil(c.payback) > 1 ? 's' : ''} of normal work. ${about(c.now.tied)} stays tied up in material and unpaid bills. An hour of your machines earns ${exact(c.now.profit / Math.max(1, c.now.hours))} this way, against about ${exact(jobWork(book, workshop.value))} as plain job work. Our prices and times are estimates. Put in your own price above.`,
          `सामान्य काम के क़रीब ${Math.max(1, Math.ceil(c.payback))} महीने में लगाया पैसा लौट आता है। ${about(c.now.tied)} माल और बक़ाया बिलों में फँसा रहता है। इस तरह मशीन का एक घंटा ${exact(c.now.profit / Math.max(1, c.now.hours))} कमाता है, सादे जॉब वर्क में क़रीब ${exact(jobWork(book, workshop.value))}। हमारे दाम और समय अनुमान हैं। ऊपर अपना दाम भरें।`,
          `স্বাভাবিক কাজের প্রায় ${Math.max(1, Math.ceil(c.payback))} মাসে লাগানো টাকা ফেরত আসে। ${about(c.now.tied)} মাল আর বাকি বিলে আটকে থাকে। এভাবে মেশিনের এক ঘণ্টা ${exact(c.now.profit / Math.max(1, c.now.hours))} আয় করে, সাধারণ জব ওয়ার্কে প্রায় ${exact(jobWork(book, workshop.value))}। আমাদের দাম ও সময় আন্দাজ। উপরে নিজের দাম লিখুন।`,
        )}
      </p>
    </details>
  );
}

function Card({ c, best }: { c: Choice; best?: boolean }) {
  const own = mine.value.prices[c.item.id], n = Math.round(c.now.pieces), ten = Math.round(c.ahead * 10);
  return (
    <article class={best ? 'card best' : 'card'}>
      {best && <h3>{named(c.item.name)}</h3>}
      <p class="earn"><b>{about(c.now.profit)}</b> {t('a month, after wages', 'महीना, मज़दूरी देकर', 'মাসে, মজুরি দিয়ে')}</p>
      <Span c={c} />
      <p>
        {t(`Make about ${n} a month.`, `महीने में क़रीब ${n} बनाएँ।`, `মাসে প্রায় ${n}টি বানান।`)}{' '}
        {c.out.length > 0 && <>{t(`Send out the ${joined(c.out.map(cap))}`, `${joined(c.out.map(cap))} बाहर करवाएँ`, `${joined(c.out.map(cap))} বাইরে করান`)}{c.nearby < 0.8 ? t(` (${Math.round(c.nearby * 100)}% likely to be nearby)`, ` (पास में होने की संभावना ${Math.round(c.nearby * 100)}%)`, ` (কাছাকাছি থাকার সম্ভাবনা ${Math.round(c.nearby * 100)}%)`) : ''}{t('. ', '। ', '। ')}</>}
        {c.buys.length > 0 && <>{t(`Buy a small or used machine for ${joined(c.buys.map(cap))}. `, `${joined(c.buys.map(cap))} के लिए छोटी या पुरानी मशीन लें। `, `${joined(c.buys.map(cap))}-এর জন্য ছোট বা পুরনো মেশিন কিনুন। `)}</>}
        {t(`${about(c.setUp)} to start.`, `शुरू करने में ${about(c.setUp)}।`, `শুরু করতে ${about(c.setUp)}।`)}
      </p>
      <p>{ten >= 10 ? t('It paid for itself within a year in nearly all our trials.', 'लगभग हर परीक्षण में एक साल के अंदर पैसा वसूल हुआ।', 'প্রায় সব পরীক্ষায় এক বছরের মধ্যে টাকা উঠে এসেছে।') : t(`It paid for itself within a year in ${ten} of 10 trials.`, `10 में से ${ten} परीक्षणों में एक साल के अंदर पैसा वसूल हुआ।`, `১০টির মধ্যে ${ten}টি পরীক্ষায় এক বছরের মধ্যে টাকা উঠে এসেছে।`)} {HOLDS()[c.now.limit]}</p>
      <p class="small">{t('Who buys it', 'कौन ख़रीदता है', 'কে কেনে')}: {named(c.item.buyers)}.</p>
      <Field id={`price-${c.item.id}`} label={t('What does a buyer near you pay for one?', 'आपके पास का ख़रीदार एक का कितना देता है?', 'আপনার কাছের ক্রেতা একটির জন্য কত দেন?')}>
        <input id={`price-${c.item.id}`} type="number" inputMode="decimal" min="0" placeholder={`₹${c.item.price[1]}, ${t('our guess', 'हमारा अनुमान', 'আমাদের আন্দাজ')}`} value={own ?? ''} onChange={(e) => {
          const { [c.item.id]: _, ...rest } = mine.value.prices, v = Number(e.currentTarget.value);
          set({ prices: v > 0 ? { ...rest, [c.item.id]: v } : rest });
        }} />
      </Field>
      <Sums c={c} />
      <button type="button" class={best ? 'btn' : 'btn quiet'} onClick={() => {
        order.value = { ...order.value, item: c.item.id, what: named(c.item.name), pieces: Math.max(1, n), text: '' };
        location.hash = 'order';
      }}>{t('Plan an order for this', 'इसका ऑर्डर बनाएँ', 'এর অর্ডার সাজান')}</button>
    </article>
  );
}

/** The question whose answer is worth most. */
function AskThis({ a }: { a: Ask }) {
  const it = named(a.item.name), n = Math.round(a.flip!), other = a.instead ? named(a.instead.name) : '';
  const [q, then] = a.about === 'price'
    ? [t(`Ask two buyers what they pay for this: ${lower(it)}.`, `दो ख़रीदारों से पूछें: ${it} का एक का दाम क्या देते हैं?`, `দুজন ক্রেতাকে জিজ্ঞেস করুন: একটি ${it}-এর জন্য কত দেন?`),
       a.instead ? t(`Below ₹${n}, make ${lower(other)} instead.`, `₹${n} से कम हो तो ${other} बनाएँ।`, `₹${n}-এর কম হলে ${other} বানান।`) : t(`Above ₹${n}, it becomes your best choice.`, `₹${n} से ज़्यादा हो तो यही सबसे अच्छा है।`, `₹${n}-এর বেশি হলে এটাই সবচেয়ে ভালো।`)]
    : a.about === 'month'
      ? [t(`Ask buyers how many they need in a month: ${lower(it)}.`, `ख़रीदारों से पूछें, महीने में कितने चाहिए: ${it}।`, `ক্রেতাদের জিজ্ঞেস করুন, মাসে কতগুলো লাগে: ${it}।`),
         a.instead ? t(`Below ${n} a month, make ${lower(other)} instead.`, `महीने में ${n} से कम हो तो ${other} बनाएँ।`, `মাসে ${n}-এর কম হলে ${other} বানান।`) : t(`Above ${n} a month, it becomes your best choice.`, `महीने में ${n} से ज़्यादा हो तो यही सबसे अच्छा है।`, `মাসে ${n}-এর বেশি হলে এটাই সবচেয়ে ভালো।`)]
      : [t(`Make one and time it: ${lower(it)}.`, `एक ${it} बनाकर समय नापें।`, `একটি ${it} বানিয়ে সময় মাপুন।`),
         t(`If it takes much over ${n} minutes of your own work, look at the next choice.`, `अपना काम ${n} मिनट से बहुत ज़्यादा लगे तो अगला विकल्प देखें।`, `নিজের কাজ ${n} মিনিটের অনেক বেশি লাগলে পরেরটা দেখুন।`)];
  return (
    <section class="ask" id="ask">
      <h2>{t('Before you spend anything', 'पैसा लगाने से पहले', 'টাকা লাগানোর আগে')}</h2>
      <p class="answer">{q}</p>
      <p>{then} {t(`Of all the things we are unsure of, this one matters most. Knowing it is worth about ${about(a.worth)} a year to you.`, `जितनी बातें पक्की नहीं हैं, उनमें यह सबसे ज़रूरी है। इसे जानना आपके लिए साल के क़रीब ${about(a.worth)} के बराबर है।`, `যা যা নিশ্চিত নয়, তার মধ্যে এটাই সবচেয়ে জরুরি। এটা জানা আপনার কাছে বছরে প্রায় ${about(a.worth)}-এর সমান।`)}</p>
      <button type="button" class="link" onClick={() => set({ asked: [...mine.value.asked, `${a.item.id}/${a.about}`] })}>{t('Done, what next?', 'पूछ लिया, आगे?', 'জিজ্ঞেস করেছি, এরপর?')}</button>
    </section>
  );
}

const added = (a: Add) => 'stock' in a ? t(`Put ${about(a.stock)} more into material`, `माल में ${about(a.stock)} और लगाएँ`, `মালে আরও ${about(a.stock)} লাগান`)
  : 'line' in a ? t('Make another thing alongside', 'साथ में एक और चीज़ बनाएँ', 'সঙ্গে আরও একটি জিনিস বানান')
    : a.built ? t(`Build your own machine: ${cap(a.cap).toLowerCase()}`, `अपनी मशीन ख़ुद बनाएँ: ${cap(a.cap)}`, `নিজের মেশিন নিজে বানান: ${cap(a.cap)}`) : t(`Buy a machine: ${cap(a.cap).toLowerCase()}`, `मशीन ख़रीदें: ${cap(a.cap)}`, `মেশিন কিনুন: ${cap(a.cap)}`);

function Growth({ path }: { path: Stage[] }) {
  if (path.length < 2) return null;
  const top = path[path.length - 1].profit;
  return (
    <section id="growth">
      <h2>{t('Where it could lead', 'यह कहाँ तक जा सकता है', 'এটা কত দূর যেতে পারে')}</h2>
      <p>{t('Put 60 paise of every rupee you earn back in. This order gets you furthest in three years.', 'हर रुपये की कमाई से 60 पैसे वापस लगाएँ। तीन साल में यह क्रम सबसे आगे ले जाता है।', 'আয়ের প্রতি টাকা থেকে ৬০ পয়সা আবার লাগান। তিন বছরে এই ক্রমই সবচেয়ে দূরে নিয়ে যায়।')}</p>
      <ol class="growth">
        {path.map((s) => (
          <li>
            <span>{s.at === 0 ? t('Now', 'अभी', 'এখন') : t(`Month ${Math.round(s.at)}`, `महीना ${Math.round(s.at)}`, `মাস ${Math.round(s.at)}`)}</span>
            <div><b>{s.add ? added(s.add) : named(s.items[0].name)}</b><i style={`width:${Math.max(4, (100 * s.profit) / top)}%`} /><small><b>{about(s.profit)}</b> {t('a month', 'महीना', 'মাসে')}{s.add && <>. {s.items.map((x, i) => (i ? lower(named(x.name)) : named(x.name))).join(' + ')}</>}</small></div>
          </li>
        ))}
      </ol>
      <p class="small">{t('A direction, not a forecast. It assumes the buyers are there and nothing goes badly wrong.', 'यह दिशा है, भविष्यवाणी नहीं। मान लिया है कि ख़रीदार मिलेंगे और कुछ बड़ा नहीं बिगड़ेगा।', 'এটা দিশা, ভবিষ্যদ্বাণী নয়। ধরে নেওয়া হয়েছে ক্রেতা মিলবে আর বড় কিছু বিগড়াবে না।')}</p>
    </section>
  );
}

export function MakeView() {
  const m = mine.value, w = workshop.value, q = near.value, any = w.machines.size > 0;
  const list = useMemo(() => (any ? whatToMake(world, book, w, q) : []), [w, q]), other = useMemo(() => (any ? whatToMake(world, book, { ...w, theirs: !w.theirs }, q) : []), [w, q]);
  const best = list[0], asks = useMemo(() => askFirst(list, new Set([...m.asked, ...Object.keys(m.prices).map((i) => `${i}/price`)])), [list, m.asked, m.prices]);
  const path = useSignal<Stage[]>([]);
  useEffect(() => {
    path.value = [];
    if (!best) return;
    const wait = setTimeout(() => (path.value = grow(world, book, w, q, best)), 30);
    return () => clearTimeout(wait);
  }, [list]);
  // Prices the owner typed that made the item a loser: say so instead of letting it vanish.
  const dropped = Object.keys(m.prices).map((id) => book.items.find((i) => i.id === id)).filter((i) => i && any && !list.some((c) => c.item === i) && !choose(world, book, i, w, q));
  const gain = !m.theirs && other[0] && other[0].now.profit > 1.5 * Math.max(1, best?.now.profit ?? 0);
  return (
    <>
      <p class="hint">{t(`Tell us what you have. We go through ${N} things small workshops sell and work out what each would earn you.`, `आपके पास क्या है, बताएँ। हम छोटे कारख़ानों की ${N} चीज़ें देखकर हिसाब लगाते हैं कि किससे कितनी कमाई होगी।`, `আপনার কী আছে বলুন। ছোট কারখানার ${N}টি জিনিস দেখে আমরা হিসেব করি কোনটায় কত আয় হবে।`)}</p>
      <form onSubmit={(e) => (e.preventDefault(), document.getElementById('answer')?.scrollIntoView({ behavior: 'smooth' }))}>
        <fieldset class="field" id="machines">
          <legend>{t('Your machines. Tap once for each.', 'आपकी मशीनें। हर मशीन के लिए एक बार दबाएँ।', 'আপনার মেশিন। প্রতিটির জন্য একবার চাপুন।')}</legend>
          <Machines first={COMMON} n={m.machines} set={(machines) => set({ machines })} />
        </fieldset>
        <div class="grid" id="means">
          <Count id="m-people" label={t('People who work there', 'काम करने वाले', 'কাজের লোক')} value={m.workers} set={(workers) => set({ workers })} />
          <Field id="m-cash" label={t('Money you can put in', 'कितना पैसा लगा सकते हैं', 'কত টাকা লাগাতে পারেন')}>
            <input id="m-cash" type="number" inputMode="numeric" min="0" step="1000" value={m.cash || ''} onInput={(e) => set({ cash: Math.max(0, Number(e.currentTarget.value)) })} />
          </Field>
        </div>
        <Busy name="m-busy" legend={t('How busy are you now?', 'अभी कितना काम है?', 'এখন কাজ কতটা?')} value={m.free} set={(free) => set({ free })} />
        <Pick name="m-steel" legend={t('Who pays for the material?', 'माल का पैसा कौन देगा?', 'মালের টাকা কে দেবে?')} value={m.theirs} set={(theirs) => set({ theirs })} options={[[false, t('We do', 'हम', 'আমরা')], [true, t('The buyer sends it', 'ख़रीदार भेजेगा', 'ক্রেতা পাঠাবেন')]]} />
        <button class="btn" disabled={!any}>{any ? t('What should I make?', 'मैं क्या बनाऊँ?', 'আমি কী বানাব?') : t('Add a machine first', 'पहले एक मशीन जोड़ें', 'আগে একটি মেশিন যোগ করুন')}</button>
      </form>

      {any && (
        <div id="answer" class="result" aria-live="polite">
          <h2>{best ? t('Your best choice', 'आपके लिए सबसे अच्छा', 'আপনার জন্য সবচেয়ে ভালো') : t('Nothing here pays with this money', 'इतने पैसे में यहाँ कुछ फ़ायदे का नहीं', 'এই টাকায় এখানে কিছুই লাভের নয়')}</h2>
          {best && <Card c={best} best key={best.item.id} />}
          {dropped.map((i) => <p class="wrong">{t(`At ₹${m.prices[i!.id]}, ${lower(named(i!.name))} would lose you money.`, `₹${m.prices[i!.id]} में ${named(i!.name)} से घाटा होगा।`, `₹${m.prices[i!.id]}-এ ${named(i!.name)}-এ লোকসান হবে।`)} <button type="button" class="link" onClick={() => {
            const { [i!.id]: _, ...rest } = m.prices;
            set({ prices: rest });
          }}>{t('Clear that price', 'यह दाम हटाएँ', 'এই দাম মুছুন')}</button></p>)}
          {gain && (
            <div class="tip" id="theirs">
              <p><b>{t(`If the buyer sends the material, ${about(other[0].now.profit)} a month.`, `ख़रीदार माल भेजे तो ${about(other[0].now.profit)} महीना।`, `ক্রেতা মাল পাঠালে মাসে ${about(other[0].now.profit)}।`)}</b> {t('Your money stops being stuck in steel and unpaid bills. Ask for it, or ask for half in advance.', 'तब आपका पैसा लोहे और बक़ाया बिलों में नहीं फँसता। यही माँगें, या आधा पैसा पहले लें।', 'তখন আপনার টাকা লোহা আর বাকি বিলে আটকে থাকে না। এটাই চান, অথবা অর্ধেক টাকা আগাম নিন।')}</p>
              <button type="button" class="link" onClick={() => set({ theirs: true })}>{t('Show me that', 'वही दिखाएँ', 'সেটাই দেখান')}</button>
            </div>
          )}
          {asks[0] && <AskThis a={asks[0]} />}
          {list.length > 1 && (
            <section id="others">
              <h2>{t('Other good choices', 'और अच्छे विकल्प', 'আরও ভালো বিকল্প')}</h2>
              <p class="small">{t('In order of what a year should leave you, counting the risk.', 'क्रम इससे है कि जोखिम गिनकर साल में कितना बचेगा।', 'ঝুঁকি ধরে বছরে কত থাকবে, সেই ক্রমে।')}</p>
              {list.slice(1, 6).map((c) => (
                <details class="other" key={c.item.id}>
                  <summary><span>{named(c.item.name)}</span><b>{about(c.now.profit)}</b></summary>
                  <Card c={c} />
                </details>
              ))}
            </section>
          )}
          <Growth path={path.value} />
          {best && <div class="files"><WhatsApp quiet text={`${t('What my workshop could make', 'मेरा कारख़ाना क्या बना सकता है', 'আমার কারখানা কী বানাতে পারে')}:\n${list.slice(0, 5).map((c, i) => `${i + 1}. ${named(c.item.name)}: ${about(c.now.profit)} ${t('a month', 'महीना', 'মাসে')}`).join('\n')}\n${t('Estimates. Check prices first.', 'अनुमान है। पहले दाम जाँचें।', 'আন্দাজ। আগে দাম যাচাই করুন।')}\nhttps://saptarshihalder.github.io/forge/field.html`} /></div>}
        </div>
      )}
    </>
  );
}
