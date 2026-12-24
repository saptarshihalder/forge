// Did it help? Workshops that joined, each beside a similar one that has not.

import { computed, signal, useSignal } from '@preact/signals';
import { before, compare, enough, FEWEST, gap, pairs, spread, TIMES, type Count, type Found, type Pair } from '../../engine/twins.ts';
import { world } from '../data.ts';
import { named } from './parts.tsx';
import { here, keep, place, rs, showDate, t, today, visits, type Visit } from './store.ts';

/** The workshop unfolded in the list. */
export const opened = signal('');

type What = 'people' | 'sales';
const all = computed(() => pairs(here.value, today()));
const gaps = (what: What) => all.value.flatMap((p) => gap(p, what) ?? []);
/** Finished pairs for people, for the letter. */
export const result = computed(() => compare(gaps('people')));
const signed = (n: number) => { const r = Math.round(n); return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r)}`; };
const stop = () => t('.', '।', '।');
const work = (id: string) => { const k = world.types.get(id); return k ? named({ en: k.name, hi: k.hi, bn: k.bn }) : ''; };

const says = (f: Found) => !f.range ? t('Too few pairs yet', 'अभी जोड़े कम हैं', 'এখনও জুড়ি কম')
  : f.range[0] > 0 ? t('Those who joined did better', 'जुड़ने वालों का हाल बेहतर रहा', 'যাঁরা যোগ দিয়েছেন তাঁরা ভালো করেছেন')
    : f.range[1] < 0 ? t('Those who joined did worse', 'जुड़ने वालों का हाल ख़राब रहा', 'যাঁরা যোগ দিয়েছেন তাঁরা খারাপ করেছেন')
      : t('Too close to call', 'अभी कहना मुश्किल है', 'এখনও বলা কঠিন');
/** The figure in words, for the screen and for paper. */
const plain = (f: Found, what: What) => {
  const n = signed(f.typical);
  return what === 'people' ? t(`${n} people for every 100 at the start, compared with their twins`, `शुरू के हर 100 लोगों पर ${n}, अपने जोड़ीदारों के मुक़ाबले`, `শুরুর প্রতি ১০০ জনে ${n}, জুড়িদের তুলনায়`)
    : t(`${n} rupees of sales for every ₹100 at the start, compared with their twins`, `शुरू की हर ₹100 बिक्री पर ${n} रुपये, अपने जोड़ीदारों के मुक़ाबले`, `শুরুর প্রতি ₹১০০ বিক্রিতে ${n} টাকা, জুড়িদের তুলনায়`);
};
const likely = (f: Found) => f.range && t(`Probably between ${signed(f.range[0])} and ${signed(f.range[1])}.`, `शायद ${signed(f.range[0])} और ${signed(f.range[1])} के बीच।`, `সম্ভবত ${signed(f.range[0])} আর ${signed(f.range[1])}-এর মধ্যে।`);
const tally = (f: Found) => t(
  `${f.better} of ${f.pairs} did better than their twin${f.same ? `, ${f.same} the same` : ''}.`,
  `${f.pairs} में से ${f.better} अपने जोड़ीदार से आगे रहे${f.same ? `, ${f.same} बराबर` : ''}।`,
  `${f.pairs}টির মধ্যে ${f.better}টি জুড়ির চেয়ে এগিয়ে${f.same ? `, ${f.same}টি সমান` : ''}।`,
);

function Answer({ what }: { what: What }) {
  const g = gaps(what);
  if (!g.length) return null;
  const f = compare(g), title = what === 'people' ? t('People working', 'काम करने वाले', 'কর্মী') : t('Sales in a month', 'महीने की बिक्री', 'মাসের বিক্রি'), more = FEWEST - g.length;
  if (!f.range) return (
    <article class="card best" id={what}>
      <p>{title}</p><h3>{says(f)}</h3>
      <p>{t(`${g.length} counted twice. ${more} more before there is an answer.`, `${g.length} जोड़े दो बार गिने गए। जवाब के लिए ${more} और चाहिए।`, `${g.length}টি জুড়ি দুবার গোনা হয়েছে। উত্তরের জন্য আরও ${more}টি চাই।`)}</p>
    </article>
  );
  const [low, high] = f.range, a = Math.min(low, 0), b = Math.max(high, 0), pad = (b - a) * 0.04 || 1, at = (v: number) => `${(100 * (v - a + pad)) / (b - a + 2 * pad)}%`;
  const need = low <= 0 && high >= 0 ? enough(spread(g)) : 0;
  return (
    <article class="card best" id={what}>
      <p>{title}</p><h3>{says(f)}</h3>
      <p>{plain(f, what)}{stop()}</p>
      <div class="span">
        <div class="track"><i style={`left:${at(low)};right:calc(100% - ${at(high)})`} /><b style={`left:${at(f.typical)}`} /><u style={`left:${at(0)}`} /></div>
        <p><span>{t('at worst', 'कम से कम', 'কম হলে')} {signed(low)}</span><span>{t('at best', 'ज़्यादा से ज़्यादा', 'বেশি হলে')} {signed(high)}</span></p>
      </div>
      <p>{tally(f)}{need > g.length && <> {t(`About ${need} pairs would show a gap of 20 clearly.`, `20 का फ़र्क़ साफ़ दिखने के लिए लगभग ${need} जोड़े चाहिए।`, `২০-র তফাত পরিষ্কার দেখতে প্রায় ${need}টি জুড়ি লাগবে।`)}</>}</p>
    </article>
  );
}

const inPair = (id: string) => all.value.find((p) => p.twin?.id === id && ['waiting', 'due', 'done'].includes(p.state));
/** What to do about a workshop next, and how soon it matters: smaller comes first. */
function status(v: Visit): [string, number] {
  const p = all.value.find((x) => x.shop.id === v.id), of = inPair(v.id);
  const again = t('Count again now', 'अब फिर गिनें', 'এখন আবার গুনুন'), from = (d: string) => t(`Count again from ${showDate(d)}`, `${showDate(d)} से फिर गिनें`, `${showDate(d)} থেকে আবার গুনুন`);
  if (p) {
    const n = p.counts[0]?.people ?? 0;
    if (p.state === 'done') return [t('Joined. Counted twice', 'जुड़े हैं। दो बार गिने गए', 'যোগ দিয়েছেন। দুবার গোনা হয়েছে'), 4];
    if (p.state === 'missed') return [t('Joined. No twin was counted in time, so left out', 'जुड़े हैं। समय पर कोई जोड़ीदार नहीं गिना गया, इसलिए बाहर', 'যোগ দিয়েছেন। সময়ে কোনো জুড়ি গোনা হয়নি, তাই বাদ'), 4];
    if (p.state === 'uncounted') return [t('Joined before the first count, so left out', 'पहली गिनती से पहले जुड़े, इसलिए बाहर', 'প্রথম গোনার আগেই যোগ দিয়েছেন, তাই বাদ'), 4];
    if (p.state === 'alone') return [t(`Needs a twin: visit one more, ${work(v.type).toLowerCase()}, ${Math.ceil(n / TIMES)} to ${n * TIMES} people`, `जोड़ीदार चाहिए: ऐसा एक और कारख़ाना देखें, ${work(v.type)}, ${Math.ceil(n / TIMES)} से ${n * TIMES} लोग`, `জুড়ি চাই: এমন আরও একটি কারখানায় যান, ${work(v.type)}, ${Math.ceil(n / TIMES)} থেকে ${n * TIMES} জন`), 1];
    if (p.state === 'due' && !p.counts[1]) return [again, 0];
    return [p.state === 'due' ? t('Joined. Waiting for its twin’s count', 'जुड़े हैं। जोड़ीदार की गिनती बाक़ी', 'যোগ দিয়েছেন। জুড়ির গোনা বাকি') : from(p.due), 3];
  }
  if (of) return of.state === 'due' && !of.counts[3] ? [again, 0] : [of.counts[3] ? t('Twin. Counted twice', 'जोड़ीदार। दो बार गिना गया', 'জুড়ি। দুবার গোনা হয়েছে') : from(of.due), of.state === 'done' ? 5 : 3];
  if (!v.counts?.length) return [t('Not counted yet', 'अभी गिना नहीं', 'এখনও গোনা হয়নি'), 2];
  return [t('Not joined', 'जुड़े नहीं हैं', 'যোগ দেননি'), 6];
}

function Shop({ v }: { v: Visit }) {
  const people = useSignal(''), sales = useSignal(''), day = useSignal(today()), counts = v.counts ?? [], of = inPair(v.id), twin = visits.value.find((x) => x.id === v.twin);
  const put = (x: Partial<Visit>) => keep(visits.value.map((o) => (o.id === v.id ? { ...o, ...x } : o)));
  const save = (e: Event) => {
    e.preventDefault();
    const c: Count = { date: today(), people: Number(people.value), ...(sales.value !== '' && { sales: Number(sales.value) }) };
    put({ counts: [...counts.filter((x) => x.date !== c.date), c] });
    people.value = sales.value = '';
  };
  return (
    <details class="other" id={`w-${v.id}`} open={opened.value === v.id} onToggle={(e) => { if (e.currentTarget.open) opened.value = v.id; else if (opened.value === v.id) opened.value = ''; }}>
      <summary><span><b>{v.name}</b>{status(v)[0]}</span></summary>
      {counts.length > 0 && (
        <table class="who"><tbody>{counts.map((c) => (
          <tr key={c.date}><th scope="row">{showDate(c.date)}</th><td>{c.people ? t(`${c.people} people`, `${c.people} लोग`, `${c.people} জন`) : t('Closed', 'बंद', 'বন্ধ')}{c.sales !== undefined && <>, {rs(c.sales)}</>}</td></tr>
        ))}</tbody></table>
      )}
      <form onSubmit={save}>
        <div class="grid">
          <div class="field"><label for={`p-${v.id}`}>{t('People working there today', 'आज वहाँ कितने लोग हैं', 'আজ ওখানে কতজন কাজ করেন')}</label><input id={`p-${v.id}`} type="number" inputMode="numeric" min={counts.length ? 0 : 1} required value={people.value} onInput={(e) => (people.value = e.currentTarget.value)} /></div>
          <div class="field"><label for={`s-${v.id}`}>{t('Sales last month, if they will say', 'पिछले महीने की बिक्री, अगर बताएँ', 'গত মাসের বিক্রি, যদি বলেন')}</label><input id={`s-${v.id}`} type="number" inputMode="numeric" min="0" placeholder="₹" value={sales.value} onInput={(e) => (sales.value = e.currentTarget.value)} /></div>
        </div>
        <p class="small">{t('Count the owner too.', 'मालिक को भी गिनें।', 'মালিককেও গুনুন।')} {counts.length > 0 && t('Write 0 if it has closed.', 'बंद हो गया हो तो 0 लिखें।', 'বন্ধ হয়ে গেলে ০ লিখুন।')}</p>
        <button class="btn">{t('Save this count', 'यह गिनती सहेजें', 'এই গোনা সেভ করুন')}</button>
      </form>
      {v.joined ? (
        <p>
          {t(`Joined on ${showDate(v.joined)}.`, `${showDate(v.joined)} को जुड़े।`, `${showDate(v.joined)}-এ যোগ দিয়েছেন।`)} {twin && <>{t('Twin:', 'जोड़ीदार:', 'জুড়ি:')} <b>{twin.name}</b>. </>}
          <button type="button" class="link" onClick={() => put({ joined: undefined })}>{t('They did not join', 'ये नहीं जुड़े', 'যোগ দেননি')}</button>
        </p>
      ) : counts.length > 0 && (
        <>
          {of && of.state !== 'done' && <p>{t(`This is the twin of ${of.shop.name}. If you can, let it join only after both are counted, from ${showDate(of.due)}.`, `यह ${of.shop.name} का जोड़ीदार है। हो सके तो दोनों की गिनती के बाद ही जोड़ें, ${showDate(of.due)} से।`, `এটি ${of.shop.name}-এর জুড়ি। সম্ভব হলে দুজনকে গোনার পরেই যোগ দিন, ${showDate(of.due)} থেকে।`)}</p>}
          <div class="grid hand">
            <div class="field"><label for={`j-${v.id}`}>{t('Day they took their first work', 'पहला काम लेने का दिन', 'প্রথম কাজ নেওয়ার দিন')}</label><input id={`j-${v.id}`} type="date" min={counts.map((c) => c.date).sort()[0]} max={today()} value={day.value} onInput={(e) => (day.value = e.currentTarget.value)} /></div>
            <button type="button" class="btn quiet" disabled={!before({ ...v, joined: day.value || '0' })} onClick={() => put({ joined: day.value })}>{t('They joined', 'ये जुड़ गए', 'যোগ দিয়েছেন')}</button>
          </div>
        </>
      )}
    </details>
  );
}

function Sheet({ done }: { done: Pair<Visit>[] }) {
  const f = compare(gaps('people')), s = gaps('sales'), n = all.value.length, move = (a?: Count, b?: Count) => `${a!.people} → ${b!.people}`;
  return (
    <article class="paper">
      <h2>{t('Did joining help?', 'जुड़ने से फ़ायदा हुआ?', 'যোগ দিয়ে লাভ হল?')}</h2>
      <p>{world.district(place.value).name}, {showDate(today())}</p>
      <p><b>{says(f)}{stop()}</b> {plain(f, 'people')}{stop()} {likely(f)} {tally(f)}</p>
      {s.length >= FEWEST && <p>{t('Sales', 'बिक्री', 'বিক্রি')}: {says(compare(s))}{stop()} {plain(compare(s), 'sales')}{stop()} {likely(compare(s))}</p>}
      <table>
        <thead><tr><th>{t('Work', 'काम', 'কাজ')}</th><th>{t('Joined: people', 'जुड़े: लोग', 'যোগ দিয়েছেন: জন')}</th><td>{t('Twin: people', 'जोड़ीदार: लोग', 'জুড়ি: জন')}</td></tr></thead>
        <tbody>{done.map((p) => <tr key={p.shop.id}><th scope="row">{work(p.shop.type)}</th><td>{move(p.counts[0], p.counts[1])}</td><td>{move(p.counts[2], p.counts[3])}</td></tr>)}</tbody>
      </table>
      <p class="small">{t(
        `${n} joined and ${done.length} could be compared. Each twin does the same kind of work, had about as many people, and was chosen by the first counts alone. Second counts were at least ninety days after joining. The range should hold nine times in ten. Workshops chose to join, so some of the gap may be keenness.`,
        `${n} जुड़े, ${done.length} की तुलना हो सकी। हर जोड़ीदार वैसा ही काम करता है, लगभग उतने ही लोग थे, और सिर्फ़ पहली गिनती देखकर चुना गया। दूसरी गिनती जुड़ने के कम से कम नब्बे दिन बाद हुई। यह दायरा दस में नौ बार सही होना चाहिए। कारख़ाने अपनी मर्ज़ी से जुड़े, इसलिए कुछ फ़र्क़ उनके जोश का भी हो सकता है।`,
        `${n}টি যোগ দিয়েছে, ${done.length}টির তুলনা করা গেছে। প্রতিটি জুড়ি একই ধরনের কাজ করে, প্রায় সমান লোক ছিল, আর শুধু প্রথম গোনা দেখেই বাছা। দ্বিতীয় গোনা যোগ দেওয়ার অন্তত নব্বই দিন পরে। এই সীমা দশবারে ন’বার ঠিক হওয়ার কথা। কারখানাগুলো নিজের ইচ্ছায় যোগ দিয়েছে, তাই তফাতের কিছুটা উৎসাহের জন্যও হতে পারে।`,
      )}</p>
    </article>
  );
}

export function CompareView({ tour }: { tour(): void }) {
  const done = all.value.filter((p) => p.state === 'done'), list = here.value.map((v) => ({ v, at: status(v)[1] })).sort((a, b) => a.at - b.at || a.v.name.localeCompare(b.v.name));
  return (
    <>
      <div class="screen">
        <p class="hint" id="why">{t('Each workshop that joins gets a twin: same kind of work, about the same size, not joined. Count both, wait ninety days, count both again.', 'हर जुड़ने वाले कारख़ाने का एक जोड़ीदार होता है: वैसा ही काम, लगभग उतना ही बड़ा, पर जुड़ा नहीं। दोनों को गिनें, नब्बे दिन रुकें, फिर गिनें।', 'যোগ দেওয়া প্রতিটি কারখানার একটি জুড়ি থাকে: একই ধরনের কাজ, প্রায় একই আকার, কিন্তু যোগ দেয়নি। দুজনকে গুনুন, নব্বই দিন অপেক্ষা করুন, আবার গুনুন।')}</p>
        <button type="button" class="link" onClick={tour}>{t('Show me how', 'मुझे दिखाएँ', 'আমাকে দেখান')}</button>
        <Answer what="people" />
        <Answer what="sales" />
        {done.length >= FEWEST && <button type="button" class="btn quiet" onClick={() => print()}>{t('Print this, without names', 'बिना नामों के छापें', 'নাম ছাড়া ছাপুন')}</button>}
        <h2>{t('Workshops', 'कारख़ाने', 'কারখানা')}</h2>
        {list.length ? <div>{list.map(({ v }) => <Shop v={v} key={v.id} />)}</div> : (
          <><p>{t('Visit a few workshops first. Count them before anyone joins.', 'पहले कुछ कारख़ाने जाएँ। किसी के जुड़ने से पहले गिनती करें।', 'আগে কয়েকটি কারখানায় যান। কেউ যোগ দেওয়ার আগে গুনুন।')}</p><a class="btn" href="#visit">{t('Visit a workshop', 'कारख़ाने जाएँ', 'কারখানায় যান')}</a></>
        )}
        <section class="tip" id="fair">
          <h2>{t('Keep it fair', 'तुलना निष्पक्ष रखें', 'তুলনা ন্যায্য রাখুন')}</h2>
          <ul>
            <li>{t('Keen owners join first and might have grown anyway. If you can’t take everyone, toss a coin for who goes first.', 'जोशीले मालिक पहले जुड़ते हैं और वैसे भी बढ़ सकते थे। सबको न ले सकें तो सिक्का उछालें कि पहले कौन।', 'উৎসাহী মালিকরা আগে যোগ দেন, এমনিতেই হয়তো বাড়তেন। সবাইকে নিতে না পারলে টস করুন কে আগে।')}</li>
            <li>{t('Ask everyone the same questions, in the same weeks.', 'सबसे एक ही सवाल, उन्हीं हफ़्तों में पूछें।', 'সবাইকে একই প্রশ্ন, একই সময়ে করুন।')}</li>
            <li>{t('If you can’t find one, ask the neighbours. It may have closed, and that counts.', 'कोई न मिले तो पड़ोसियों से पूछें। शायद बंद हो गया हो, और वह भी गिनती में आता है।', 'কাউকে না পেলে পড়শিদের জিজ্ঞেস করুন। হয়তো বন্ধ হয়ে গেছে, সেটাও গোনায় ধরতে হবে।')}</li>
          </ul>
        </section>
      </div>
      {done.length >= FEWEST && <Sheet done={done} />}
    </>
  );
}
