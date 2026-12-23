import { signal, useSignal } from '@preact/signals';
import { MARGIN, planJob, within, type Job, type Maker } from '../../engine/job.ts';
import type { Item } from '../../engine/shop.ts';
import { readTender, type Wanted } from '../../engine/tender.ts';
import { book, world } from '../data.ts';
import { list } from '../format.ts';
import { Field, named, WhatsApp } from './parts.tsx';
import { daysTo, inDays, lang, makers, mine, newId, order, place, rs, showDate, t, today, workshop, type Custom, type Order } from './store.ts';

const set = (x: Partial<Order>) => (order.value = { ...order.value, ...x });
const cap = (k: number) => named(world.caps[k].name);
const joined = (xs: string[]) => (lang.value === 0 ? list(xs.map((x) => x[0].toLowerCase() + x.slice(1))) : xs.join(', '));
const each = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: n < 100 ? 1 : 0 })}`;
/** About twelve lots in an order: small enough to spread risk, big enough to be worth the trip. */
const lotFor = (n: number) => {
  const x = n / 12, s = x < 5 ? 1 : x < 50 ? 5 : x < 500 ? 50 : 100;
  return Math.max(1, Math.round(x / s) * s);
};
const rated = world.caps.filter((c) => book.rates[c.index]);

/** The thing to make: from the list, or as described by hand. */
function thing(o: Order): Item | undefined {
  if (o.item !== 'other') return book.items.find((i) => i.id === o.item);
  const steps = o.custom.steps.filter((s) => s.minutes > 0 && world.capIds.has(s.id)).map((s) => ({ cap: world.cap(s.id).index, minutes: s.minutes }));
  if (!steps.length) return;
  const none = { en: '', hi: '', bn: '' };
  return { id: 'other', name: { en: o.what, hi: o.what, bn: o.what }, buyers: none, price: [0, 0, 0], kg: o.custom.kg, material: o.custom.material, bought: o.custom.bought, steps, tooling: 0, month: [0, 0, 0], pays: 45, words: [] };
}

function ByHand({ c }: { c: Custom }) {
  const put = (x: Partial<Custom>) => set({ custom: { ...order.value.custom, ...x } }), rows = [...c.steps, { id: '', minutes: 0 }];
  return (
    <>
      <div class="grid">
        <Field id="c-mat" label={t('Material', 'माल', 'মাল')}>
          <select id="c-mat" value={c.material} onChange={(e) => put({ material: e.currentTarget.value })}>{[...book.materials].map(([id, m]) => <option value={id}>{named(m.name)}</option>)}</select>
        </Field>
        <Field id="c-kg" label={t('Kilos in one', 'एक में कितने किलो', 'একটিতে কত কিলো')}><input id="c-kg" type="number" inputMode="decimal" min="0" step="any" value={c.kg || ''} onInput={(e) => put({ kg: Number(e.currentTarget.value) })} /></Field>
        <Field id="c-buy" class="all-of" label={t('₹ of bought parts in one', 'एक में ख़रीदे पुर्ज़ों के ₹', 'একটিতে কেনা যন্ত্রাংশের ₹')}><input id="c-buy" type="number" inputMode="decimal" min="0" value={c.bought || ''} onInput={(e) => put({ bought: Number(e.currentTarget.value) })} /></Field>
      </div>
      <fieldset class="field">
        <legend>{t('Work on one, and minutes for each', 'एक पर कौन-सा काम, कितने मिनट', 'একটিতে কী কাজ, কত মিনিট')}</legend>
        {rows.map((r, i) => {
          const change = (x: Partial<typeof r>) => put({ steps: rows.map((s, j) => (j === i ? { ...s, ...x } : s)).filter((s) => s.id) });
          return (
            <div class="pair" key={i}>
              <select aria-label={t('Work', 'काम', 'কাজ')} value={r.id} onChange={(e) => change({ id: e.currentTarget.value, minutes: r.minutes || 5 })}><option value="">{t('Choose', 'चुनें', 'বেছে নিন')}</option>{rated.map((x) => <option value={x.id}>{named(x.name)}</option>)}</select>
              <input type="number" inputMode="decimal" min="0" step="any" disabled={!r.id} aria-label={t('Minutes', 'मिनट', 'মিনিট')} placeholder={t('min', 'मिनट', 'মিনিট')} value={r.minutes || ''} onInput={(e) => change({ minutes: Number(e.currentTarget.value) })} />
            </div>
          );
        })}
      </fieldset>
    </>
  );
}

/** What each workshop is asked to do, with a fair price a piece. */
function shares(job: Job): { maker: Maker; work: { cap: number; pieces: number; pay: number }[] }[] {
  const by = new Map<Maker, { cap: number; pieces: number; pay: number }[]>();
  for (const s of job.steps) for (const w of s.who) by.set(w.maker, [...(by.get(w.maker) ?? []), { cap: s.cap, pieces: w.pieces, pay: (s.minutes / 60) * book.rates[s.cap]!.jobwork }]);
  return [...by].map(([maker, work]) => ({ maker, work }));
}

function Plan({ it, o }: { it: Item; o: Order }) {
  const who = makers.value, lot = Math.max(1, o.lot), job = planJob(book, it, o.pieces, lot, who), days = o.due ? Math.floor((daysTo(o.due) * 6) / 7) : undefined, others = shares(job).filter((s) => who.indexOf(s.maker) > 0 || !workshop.value.machines.size);
  const able = job.missing.length === 0, late = able && days !== undefined && job.days[1] > days, most = late ? within(book, it, days, lot, who, o.pieces) : 0, can = most > 50 ? Math.floor(most / 10) * 10 : most;
  const usual = job.usual, cheap = usual > 0 && job.quote > usual * 1.1, costs: [string, number][] = [
    [t('Material', 'माल', 'মাল'), job.cost.material], [t('Machine work', 'मशीन का काम', 'মেশিনের কাজ'), job.cost.work], [t('Moving it about', 'ढुलाई', 'আনা-নেওয়া'), job.cost.moving],
    [t('Spoiled pieces', 'ख़राब पीस', 'নষ্ট পিস'), job.cost.spoiled], [t('Jigs and samples', 'जिग और नमूने', 'জিগ ও নমুনা'), job.cost.tooling], [t('Phone, travel, papers', 'फ़ोन, आना-जाना, काग़ज़', 'ফোন, যাতায়াত, কাগজপত্র'), job.cost.running], [t('Your share', 'आपका हिस्सा', 'আপনার অংশ'), job.quote * o.pieces - job.total],
  ];
  const what = o.what || named(it.name), ask = (s: ReturnType<typeof shares>[number]) => {
    const jobs = s.work.map((w) => `${cap(w.cap)}: ${w.pieces} (${each(w.pay)} ${t('each', 'हर पीस', 'প্রতি পিস')})`).join('\n');
    return t(
      `${s.maker.name}: can you take part in an order for ${o.pieces} × ${what}${o.due ? `, needed by ${showDate(o.due)}` : ''}?\n${jobs}\nWork comes in lots of ${lot}. Please reply yes, or tell me your price.`,
      `${s.maker.name}: क्या आप ${o.pieces} × ${what} के ऑर्डर में काम लेंगे${o.due ? `, ${showDate(o.due)} तक चाहिए` : ''}?\n${jobs}\nकाम ${lot}-${lot} के लॉट में आएगा। हाँ लिखें या अपना रेट बताएँ।`,
      `${s.maker.name}: ${o.pieces} × ${what}-এর অর্ডারে কাজ নেবেন${o.due ? `, ${showDate(o.due)}-এর মধ্যে চাই` : ''}?\n${jobs}\nকাজ ${lot}টির লটে আসবে। হ্যাঁ লিখুন অথবা নিজের রেট জানান।`,
    );
  };
  return (
    <section id="plan">
      <div class="screen">
        <h2>{t('The plan', 'योजना', 'পরিকল্পনা')}</h2>
        <p class="answer"><b>{each(job.quote)}</b> {t('each is a fair price to quote, plus GST.', 'हर पीस का दाम बताएँ, GST अलग।', 'প্রতি পিস দাম দিন, GST আলাদা।')} {able && <b>{t(`${job.days[0]} to ${job.days[1]} working days.`, `${job.days[0]} से ${job.days[1]} काम के दिन।`, `${job.days[0]} থেকে ${job.days[1]} কাজের দিন।`)}</b>}</p>
        {cheap && <p class="wrong">{t(`Buyers usually pay about ${each(usual)} for one. At this size and with this many trips you may be too dear.`, `ख़रीदार आम तौर पर एक का क़रीब ${each(usual)} देते हैं। इतने पीस और ढुलाई में आपका दाम ज़्यादा पड़ सकता है।`, `ক্রেতারা সাধারণত একটির জন্য প্রায় ${each(usual)} দেন। এই পরিমাণে আপনার দাম বেশি হয়ে যেতে পারে।`)}</p>}
        {!who.length && <p class="wrong">{t('We don’t know any workshops yet.', 'अभी कोई कारख़ाना दर्ज नहीं है।', 'এখনও কোনো কারখানা লেখা নেই।')} <a href="#make">{t('Add your own machines', 'अपनी मशीनें जोड़ें', 'নিজের মেশিন যোগ করুন')}</a> {t('or', 'या', 'অথবা')} <a href="#visit">{t('visit one', 'किसी कारख़ाने जाएँ', 'কোনো কারখানায় যান')}</a>.</p>}
        {who.length > 0 && !able && <p class="wrong">{t(`Nobody on your list does ${joined(job.missing.map(cap))}.`, `आपकी सूची में ${joined(job.missing.map(cap))} कोई नहीं करता।`, `আপনার তালিকায় ${joined(job.missing.map(cap))} কেউ করেন না।`)} <a href="#visit">{t('Visit someone who does', 'ऐसे किसी के पास जाएँ', 'করেন এমন কারও কাছে যান')}</a>.</p>}
        {late && <p class="wrong">{can > 0 ? t(`Too tight. These workshops can safely finish about ${can} by then. Offer that many, ask for more days, or add a workshop that does ${joined([cap(job.slowest!)])}.`, `समय कम है। तब तक ये कारख़ाने क़रीब ${can} ही पूरे कर पाएँगे। उतने का वादा करें, और दिन माँगें, या ${joined([cap(job.slowest!)])} वाला एक और कारख़ाना जोड़ें।`, `সময় কম। তার মধ্যে এই কারখানাগুলো প্রায় ${can}টি শেষ করতে পারবে। ততগুলোর কথা দিন, সময় বাড়াতে বলুন, অথবা ${joined([cap(job.slowest!)])} করে এমন আরেকটি কারখানা যোগ করুন।`) : t('There isn’t enough time for this order with these workshops.', 'इन कारख़ानों के साथ इस ऑर्डर का समय कम है।', 'এই কারখানাগুলো নিয়ে এই অর্ডারের সময় নেই।')}</p>}
        <h3 class="sub">{t('Who does what', 'कौन क्या करेगा', 'কে কী করবেন')}</h3>
        <table class="done who">
          <tbody>{job.steps.map((s) => <tr><th scope="row">{cap(s.cap)}{s.cap === job.slowest && job.steps.length > 1 && <small>{t('slowest step', 'सबसे धीमा काम', 'সবচেয়ে ধীর কাজ')}</small>}</th><td>{s.who.length ? s.who.map((w) => <div>{w.maker.name} <b>{w.pieces}</b></div>) : t('nobody yet', 'अभी कोई नहीं', 'এখনও কেউ নয়')}</td></tr>)}</tbody>
        </table>
        <details class="more">
          <summary>{t('Where the money goes', 'पैसा कहाँ जाता है', 'টাকা কোথায় যায়')}</summary>
          <table class="done sums"><tbody>{costs.map(([n, v]) => <tr><th scope="row">{n}</th><td>{rs(v)}</td></tr>)}<tr><th scope="row"><b>{t('Whole order', 'पूरा ऑर्डर', 'পুরো অর্ডার')}</b></th><td><b>{rs(job.quote * o.pieces)}</b></td></tr></tbody></table>
          <p class="small">{t(`Your share is ${Math.round(MARGIN * 100)}%. Material and work are at our usual rates. Get a real price for both before you promise anything.`, `आपका हिस्सा ${Math.round(MARGIN * 100)}% है। माल और काम हमारे अनुमानित रेट पर हैं। वादा करने से पहले दोनों का असली दाम लें।`, `আপনার অংশ ${Math.round(MARGIN * 100)}%। মাল ও কাজ আমাদের আন্দাজি রেটে। কথা দেওয়ার আগে দুটোরই আসল দাম নিন।`)}</p>
        </details>
        {others.length > 0 && (
          <>
            <h3 class="sub">{t('Ask them', 'उनसे पूछें', 'ওঁদের জিজ্ঞেস করুন')}</h3>
            <ul class="rows">{others.map((s) => <li><span><b>{s.maker.name}</b> {joined(s.work.map((w) => cap(w.cap)))}</span><WhatsApp quiet text={ask(s)} phone={s.maker.phone} short /></li>)}</ul>
          </>
        )}
        <Field id="o-name" class="from-name" label={t('Your name on the quotation', 'कोटेशन पर आपका नाम', 'কোটেশনে আপনার নাম')}><input id="o-name" value={mine.value.name} onInput={(e) => (mine.value = { ...mine.value, name: e.currentTarget.value })} /></Field>
        <button type="button" class="btn" onClick={() => print()}>{t('Print a quotation', 'कोटेशन छापें', 'কোটেশন ছাপুন')}</button>
      </div>
      <article class="paper">
        <h2>{t('Quotation', 'कोटेशन', 'কোটেশন')}</h2>
        <p>{mine.value.name || t('Name of workshop', 'कारख़ाने का नाम', 'কারখানার নাম')}, {world.district(place.value).name}<br />{showDate(today())}</p>
        <table>
          <tbody>
            <tr><th scope="row">{what}</th><td>{o.pieces} × {each(job.quote)}</td></tr>
            <tr><th scope="row">{t('Total before GST', 'कुल, GST से पहले', 'মোট, GST-র আগে')}</th><td>{rs(Math.round(job.quote) * o.pieces)}</td></tr>
            {able && <tr><th scope="row">{t('Delivery', 'डिलीवरी', 'ডেলিভারি')}</th><td>{t(`${job.days[1]} working days from order`, `ऑर्डर से ${job.days[1]} काम के दिन`, `অর্ডার থেকে ${job.days[1]} কাজের দিন`)}</td></tr>}
          </tbody>
        </table>
        <p>{t('GST is extra. Half in advance, or the buyer sends the material. The rest within 45 days of delivery. This price holds for 15 days.', 'GST अलग। आधा पैसा पहले, या ख़रीदार माल भेजे। बाक़ी डिलीवरी के 45 दिन के अंदर। यह दाम 15 दिन तक मान्य है।', 'GST আলাদা। অর্ধেক টাকা আগাম, অথবা ক্রেতা মাল পাঠাবেন। বাকি ডেলিভারির ৪৫ দিনের মধ্যে। এই দাম ১৫ দিন বহাল।')}</p>
        <p class="sign"><span>{t('Signature and stamp', 'दस्तख़त और मुहर', 'সই ও সিল')}</span></p>
      </article>
    </section>
  );
}

function Track({ o }: { o: Order }) {
  const shop = useSignal(''), sent = useSignal<{ text: string; phone?: string } | null>(null);
  const good = o.lots.reduce((a, l) => a + (l.good ?? 0), 0), out = o.lots.filter((l) => l.good === undefined).reduce((a, l) => a + l.pieces, 0);
  const left = Math.max(0, o.pieces - good), give = left > 0 && good + out < o.pieces * 1.05, size = Math.max(1, o.lot);
  const say = (l: { shop: string; pieces: number }) => t(
    `${l.shop}: please make ${l.pieces} × ${o.what}.${o.rate ? ` ${rs(o.rate)} for each good piece.` : ''}${o.due ? ` Needed by ${showDate(o.due)}.` : ''} More will follow as soon as these come back.`,
    `${l.shop}: कृपया ${l.pieces} × ${o.what} बनाएँ।${o.rate ? ` हर सही पीस के ${rs(o.rate)}।` : ''}${o.due ? ` ${showDate(o.due)} तक चाहिए।` : ''} ये लौटते ही और काम मिलेगा।`,
    `${l.shop}: অনুগ্রহ করে ${l.pieces} × ${o.what} বানান।${o.rate ? ` প্রতিটি ভালো পিসে ${rs(o.rate)}।` : ''}${o.due ? ` ${showDate(o.due)}-এর মধ্যে চাই।` : ''} এগুলো ফিরলেই আরও কাজ পাবেন।`,
  );
  const hand = (e: Event) => {
    e.preventDefault();
    const l = { id: newId(), shop: shop.value.trim(), pieces: size };
    set({ lots: [...o.lots, l] });
    sent.value = { text: say(l), phone: makers.value.find((m) => m.name === l.shop)?.phone };
    shop.value = '';
  };
  return (
    <section id="track" class="screen">
      <h2>{t('Hand it out and keep count', 'काम बाँटें और गिनती रखें', 'কাজ বিলি করুন ও হিসেব রাখুন')}</h2>
      <p class="hint">{t('Give each shop a small lot. When it comes back, give that shop the next one. Stop when you have enough.', 'हर जगह थोड़ा-थोड़ा काम दें। लौटने पर वहीं अगला दें। पूरा होते ही रुक जाएँ।', 'প্রতি কারখানায় অল্প অল্প কাজ দিন। ফিরলে সেখানেই পরেরটা দিন। পুরো হলেই থামুন।')}</p>
      <div class="grid">
        <Field id="o-lot" label={t('In each lot', 'एक बार में', 'একবারে')}><input id="o-lot" type="number" min="1" inputMode="numeric" value={o.lot || ''} onInput={(e) => set({ lot: Number(e.currentTarget.value) })} /></Field>
        <Field id="o-rate" label={t('₹ for a good piece', 'सही पीस के ₹', 'ভালো পিসে ₹')}><input id="o-rate" type="number" min="0" inputMode="decimal" value={o.rate || ''} onInput={(e) => set({ rate: Number(e.currentTarget.value) })} /></Field>
      </div>
      <p class="answer" role="status"><b>{good}</b> {t(`good pieces of ${o.pieces}`, `सही पीस, ${o.pieces} में से`, `ভালো পিস, ${o.pieces}-এর মধ্যে`)}{out > 0 && <>, {out} {t('still out', 'अभी बाहर', 'এখনও বাইরে')}</>}</p>
      <progress max={o.pieces || 1} value={Math.min(good, o.pieces)} aria-label={t('Good pieces', 'सही पीस', 'ভালো পিস')} />
      {give ? (
        <form class="hand" onSubmit={hand}>
          <Field id="o-shop" label={t(`Next ${size} go to`, `अगले ${size} किसको`, `পরের ${size}টি কাকে`)}><input id="o-shop" list="names" required value={shop.value} onInput={(e) => (shop.value = e.currentTarget.value)} /></Field>
          <button class="btn" disabled={!o.what}>{t('Give the lot', 'काम दें', 'কাজ দিন')}</button>
        </form>
      ) : <p><b>{left > 0 ? t('Enough is out. Wait for it to come back.', 'काफ़ी काम बाहर है। लौटने का इंतज़ार करें।', 'যথেষ্ট কাজ বাইরে আছে। ফেরার অপেক্ষা করুন।') : t('Done. Tell everyone to stop.', 'पूरा हुआ। सबको रुकने को कहें।', 'হয়ে গেছে। সবাইকে থামতে বলুন।')}</b></p>}
      {sent.value && <div class="message"><p>{sent.value.text}</p><WhatsApp {...sent.value} /></div>}
      <ul class="rows">
        {o.lots.toReversed().map((l) => (
          <li key={l.id}>
            <span><b>{l.shop}</b> {l.pieces}</span>
            <label class="back">{t('Good', 'सही', 'ভালো')} <input type="number" min="0" max={l.pieces} inputMode="numeric" value={l.good ?? ''} onInput={(e) => {
              const v = e.currentTarget.value;
              set({ lots: o.lots.map((x) => (x.id === l.id ? { ...x, good: v === '' ? undefined : Math.min(l.pieces, Math.max(0, Number(v))) } : x)) });
            }} /></label>
            <button type="button" class="link" onClick={() => set({ lots: o.lots.filter((x) => x.id !== l.id) })}>{t('Remove', 'हटाएँ', 'সরান')}</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

const PORTALS: [string, string][] = [['GeM', 'https://bidplus.gem.gov.in/all-bids'], ['CPPP', 'https://eprocure.gov.in/eprocure/app'], ['Railways (IREPS)', 'https://www.ireps.gov.in/']];

function Finding({ it }: { it?: Item }) {
  return (
    <details class="more" id="finding">
      <summary>{t('Where do I find orders?', 'ऑर्डर कहाँ मिलेंगे?', 'অর্ডার কোথায় পাব?')}</summary>
      {it?.buyers.en && <p>{t('Ask these first', 'पहले इनसे पूछें', 'আগে এঁদের জিজ্ঞেস করুন')}: {named(it.buyers)}.</p>}
      <p>{t('Government buyers list what they need here. Open one, search, and paste what you find above.', 'सरकारी ख़रीदार यहाँ बताते हैं कि क्या चाहिए। खोलें, खोजें, और जो मिले उसे ऊपर चिपकाएँ।', 'সরকারি ক্রেতারা কী চান তা এখানে লেখেন। খুলুন, খুঁজুন, যা পান উপরে পেস্ট করুন।')}</p>
      <p class="files">{PORTALS.map(([n, url]) => <a class="btn quiet" href={url} target="_blank" rel="noopener">{n}</a>)}</p>
      {it && it.words.length > 0 && <p>{t('Words to search for', 'खोजने के शब्द', 'খোঁজার শব্দ')}: <b>{it.words.join(', ')}</b></p>}
      <p class="small">{t('Small makers with Udyam registration, which is free, usually pay no bid deposit or tender fee on central government tenders. A quarter of what the centre buys is meant to come from small firms. Read each tender for its own rules.', 'उद्यम रजिस्ट्रेशन मुफ़्त है। इससे छोटे निर्माताओं को केंद्र सरकार के टेंडर में आम तौर पर बयाना राशि और टेंडर फ़ीस नहीं देनी पड़ती। केंद्र की एक-चौथाई ख़रीद छोटे उद्योगों से होनी है। हर टेंडर के अपने नियम पढ़ें।', 'উদ্যম রেজিস্ট্রেশন বিনামূল্যে। এতে ছোট নির্মাতাদের কেন্দ্রীয় টেন্ডারে সাধারণত বায়না বা টেন্ডার ফি লাগে না। কেন্দ্রের কেনাকাটার এক-চতুর্থাংশ ছোট শিল্প থেকে হওয়ার কথা। প্রতিটি টেন্ডারের নিজস্ব নিয়ম পড়ুন।')}</p>
    </details>
  );
}

const found = signal<Wanted | null>(null);
/** Take in a pasted tender or message and fill the form from it. */
export function read(text: string) {
  const w = readTender(text, book.items), best = w.items[0];
  found.value = text.trim() ? w : null;
  set({ text, ...(best && { item: best.id, what: named(best.name) }), ...(w.pieces && { pieces: w.pieces, lot: lotFor(w.pieces) }), ...(w.days && { due: inDays(w.days) }) });
}

export function OrderView() {
  const o = order.value, it = thing(o), w = o.text ? found.value : null;
  return (
    <>
      <div class="screen">
        <p class="hint">{t('Paste a tender or a customer’s message. We work out who can make it, how long it takes and what to charge.', 'टेंडर या ग्राहक का संदेश चिपकाएँ। हम बताएँगे कि कौन बना सकता है, कितने दिन लगेंगे और कितना दाम लें।', 'টেন্ডার বা ক্রেতার মেসেজ পেস্ট করুন। কে বানাতে পারবে, কত দিন লাগবে আর কত দাম নেবেন, আমরা বলে দেব।')}</p>
        <textarea id="o-text" aria-label={t('Tender or message', 'टेंडर या संदेश', 'টেন্ডার বা মেসেজ')} rows={3} placeholder={t('Need 450 tree guards within 45 days', '45 दिन में 450 ट्री गार्ड चाहिए', '৪৫ দিনের মধ্যে ৪৫০টি গাছের বেড়া চাই')} value={o.text} onInput={(e) => read(e.currentTarget.value)} />
        {w && <p class={w.items.length ? 'said' : 'wrong'} role="status">{w.items.length ? t('Read. Check these are right.', 'पढ़ लिया। नीचे देख लें कि सही है।', 'পড়া হয়েছে। নিচে মিলিয়ে দেখুন।') : t('We can’t tell what this is for. Choose it below.', 'समझ नहीं आया कि क्या चाहिए। नीचे चुनें।', 'কী চাওয়া হয়েছে বোঝা গেল না। নিচে বেছে নিন।')}{w.closes && ` ${t('Bids close', 'बोली की अंतिम तारीख़', 'দরপত্রের শেষ দিন')}: ${showDate(w.closes)}.`}{w.deposit ? ` ${t('Deposit', 'बयाना', 'বায়না')}: ${rs(w.deposit)}.` : ''}</p>}
        <div class="grid" id="job">
          <Field id="o-item" class="all-of" label={t('What to make', 'क्या बनाना है', 'কী বানাতে হবে')}>
            <select id="o-item" value={o.item} onChange={(e) => {
              const id = e.currentTarget.value, x = book.items.find((i) => i.id === id);
              set({ item: id, what: x ? named(x.name) : '' });
            }}>
              <option value="">{t('Choose', 'चुनें', 'বেছে নিন')}</option>
              <option value="other">{t('Something else', 'कुछ और', 'অন্য কিছু')}</option>
              {(w?.items.length ?? 0) > 1 && <optgroup label={t('From the message', 'संदेश से', 'মেসেজ থেকে')}>{w!.items.map((i) => <option value={i.id}>{named(i.name)}</option>)}</optgroup>}
              <optgroup label={t('All', 'सभी', 'সব')}>{book.items.filter((i) => !(w && w.items.length > 1 && w.items.includes(i))).map((i) => <option value={i.id}>{named(i.name)}</option>)}</optgroup>
            </select>
          </Field>
          {o.item === 'other' && <Field id="o-what" class="all-of" label={t('Its name', 'नाम', 'নাম')}><input id="o-what" value={o.what} onInput={(e) => set({ what: e.currentTarget.value })} /></Field>}
          <Field id="o-n" label={t('Pieces needed', 'कितने पीस', 'কত পিস')}><input id="o-n" type="number" min="1" inputMode="numeric" value={o.pieces || ''} onInput={(e) => {
            const n = Math.max(0, Math.floor(Number(e.currentTarget.value)));
            set({ pieces: n, ...(o.lots.length ? {} : { lot: lotFor(n) }) });
          }} /></Field>
          <Field id="o-due" label={t('Needed by', 'कब तक', 'কবের মধ্যে')}><input id="o-due" type="date" min={today()} value={o.due} onInput={(e) => set({ due: e.currentTarget.value })} /></Field>
        </div>
        {o.item === 'other' && <ByHand c={o.custom} />}
        <Finding it={it} />
      </div>
      {it && o.pieces > 0 && <Plan it={it} o={o} />}
      {o.what && o.pieces > 0 && <Track o={o} />}
      {(o.what || o.text) && <button type="button" class="link screen" onClick={() => confirm(t('Clear this order and start another?', 'यह ऑर्डर हटाकर नया शुरू करें?', 'এই অর্ডার মুছে নতুন শুরু করবেন?')) && ((found.value = null), set({ item: '', text: '', what: '', due: '', rate: 0, pieces: 200, lot: 20, lots: [] }))}>{t('Start a new order', 'नया ऑर्डर', 'নতুন অর্ডার')}</button>}
    </>
  );
}
