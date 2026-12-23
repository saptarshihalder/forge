import { useSignal } from '@preact/signals';
import { COUPONS, GAUGES, judge, type CouponId, type Gauge, type Reading } from '../../engine/coupon.ts';
import { newId, showDate, t, tests, today, type Test } from './store.ts';

const KINDS = Object.keys(COUPONS) as CouponId[];
const kind = (c: CouponId) => ({ T1: t('Lathe', 'ख़राद', 'লেদ'), M1: t('Milling machine', 'मिलिंग मशीन', 'মিলিং মেশিন'), S1: t('Sheet bending', 'शीट मोड़ना', 'শিট বাঁকানো') })[c];
const suits = (g: number | null) => g === null ? t('Not ready yet. Try again after setting the machine.', 'अभी नहीं। मशीन सेट करके फिर कोशिश करें।', 'এখনও নয়। মেশিন সেট করে আবার চেষ্টা করুন।')
  : g <= 8 ? t('Good for pulleys, bushes and close fits.', 'पुली, बुश और कसे फ़िट के लिए ठीक।', 'পুলি, বুশ ও আঁটো ফিটের জন্য ভালো।')
    : g <= 10 ? t('Good for housings, levers and general parts.', 'हाउसिंग, लीवर और आम पुर्ज़ों के लिए ठीक।', 'হাউজিং, লিভার ও সাধারণ পার্টসের জন্য ভালো।')
      : t('Good for gates, frames and brackets.', 'गेट, फ़्रेम और ब्रैकेट के लिए ठीक।', 'গেট, ফ্রেম ও ব্র্যাকেটের জন্য ভালো।');

const SHORT = (g: Gauge) => ({ caliper: t('Caliper', 'कैलिपर', 'ক্যালিপার'), micrometer: t('Micrometer', 'माइक्रोमीटर', 'মাইক্রোমিটার'), bore: t('Bore gauge', 'बोर गेज', 'বোর গেজ'), cmm: 'CMM' })[g];

/** A dimension line with its letter and size. */
const Dim = ({ x1, y1, x2, y2, id, size, sign = '' }: { x1: number; y1: number; x2: number; y2: number; id: string; size: number; sign?: string }) => {
  const flat = y1 === y2, x = (x1 + x2) / 2, y = (y1 + y2) / 2;
  return (
    <g>
      <path class="dl" d={`M${x1} ${y1}L${x2} ${y2}${flat ? `M${x1} ${y1 - 5}v10M${x2} ${y2 - 5}v10` : `M${x1 - 5} ${y1}h10M${x2 - 5} ${y2}h10`}`} />
      <text text-anchor="middle" transform={flat ? `translate(${x} ${y - 7})` : `translate(${x - 8} ${y}) rotate(-90)`}><tspan class="id">{id}</tspan> {sign}{size}</text>
    </g>
  );
};
function Drawing({ coupon }: { coupon: CouponId }) {
  const label = `${COUPONS[coupon].title}: ${COUPONS[coupon].features.map((f) => `${f.id}, ${f.name} mm`).join('; ')}`;
  if (coupon === 'T1') return (
    <svg class="drawing" viewBox="24 8 392 262" role="img" aria-label={label}>
      <path d="M40 45H140V170H40ZM140 64H220V151H140ZM220 80H300V135H220ZM300 90H380V125H300Z" />
      <path class="hid" d="M40 87H120V128H40" /><path class="mid" d="M28 107.500H396" />
      {([['A', 36, 90, 35], ['B', 25, 180, 54], ['C', 16, 260, 70], ['D', 10, 340, 80], ['E', 12, 80, 198]] as const).map(([id, d, x, y]) => <text x={x} y={y} text-anchor="middle"><tspan class="id">{id}</tspan> ⌀{d}</text>)}
      <Dim id="F" size={60} x1={140} y1={222} x2={380} y2={222} /><path class="ext" d="M140 175V229M380 130V229" />
      <text class="aside" x="40" y="258">{t('Steps 20 mm each. Bore 20 deep. Head 25.', 'हर स्टेप 20 mm। छेद 20 गहरा। सिरा 25।', 'প্রতি ধাপ ২০ mm। ছিদ্র ২০ গভীর। মাথা ২৫।')}</text>
    </svg>
  );
  if (coupon === 'M1') return (
    <svg class="drawing" viewBox="4 10 522 308" role="img" aria-label={label}>
      <path d="M60 60H360V260H60ZM180 60V260M240 60V260" /><circle cx="110" cy="160" r="25" /><circle cx="310" cy="160" r="25" /><path d="M420 60H520V130H470V190H520V260H420Z" transform="translate(-4 0)" />
      <Dim id="A" size={60} x1={60} y1={300} x2={360} y2={300} /><Dim id="B" size={40} x1={32} y1={60} x2={32} y2={260} /><Dim id="C" size={20} x1={416} y1={40} x2={516} y2={40} />
      <Dim id="D" size={12} x1={180} y1={40} x2={240} y2={40} /><Dim id="E" size={40} x1={110} y1={225} x2={310} y2={225} /><text x="310" y="124" text-anchor="middle"><tspan class="id">F</tspan> ⌀10</text>
      <path class="ext" d="M60 265V306M360 265V306M110 190V231M310 190V231" />
    </svg>
  );
  return (
    <svg class="drawing" viewBox="0 20 520 260" role="img" aria-label={label}>
      <path d="M50 40V230H202V220H60V40Z" /><path d="M280 40H508V230H280Z" /><circle cx="337" cy="115" r="15" /><circle cx="451" cy="115" r="15" />
      <Dim id="A" size={50} x1={24} y1={40} x2={24} y2={230} /><Dim id="B" size={40} x1={50} y1={262} x2={202} y2={262} /><Dim id="C" size={60} x1={280} y1={262} x2={508} y2={262} />
      <Dim id="D" size={30} x1={337} y1={165} x2={451} y2={165} /><text x="394" y="82" text-anchor="middle"><tspan class="id">E</tspan> 2 × ⌀8</text><path class="ext" d="M337 133V171M451 133V171" />
    </svg>
  );
}

function Result({ x }: { x: Test }) {
  const v = judge(x.readings), off = Math.abs(v.bias) > 12 && v.spread < Math.abs(v.bias) / 2;
  return (
    <>
      <p class="answer">{suits(v.holds)}</p>
      <p>
        {v.holds && <>{t(`Nine pieces in ten will hold grade IT${v.holds}.`, `दस में से नौ पीस IT${v.holds} ग्रेड में रहेंगे।`, `দশটির মধ্যে ন’টি পিস IT${v.holds} গ্রেডে থাকবে।`)} </>}
        {off && t(`Steady, but always too ${v.bias > 0 ? 'big' : 'small'}. Reset the tool and test again.`, `काम एक-सा है, पर हमेशा थोड़ा ${v.bias > 0 ? 'बड़ा' : 'छोटा'}। टूल फिर सेट करके दोबारा जाँचें।`, `কাজ সমান, কিন্তু সবসময় একটু ${v.bias > 0 ? 'বড়' : 'ছোট'}। টুল আবার সেট করে পরীক্ষা করুন।`)}
      </p>
    </>
  );
}

export function TestView() {
  const coupon = useSignal<CouponId>('T1'), shop = useSignal(''), got = useSignal<Record<string, string>>({}), gauges = useSignal<Record<string, Gauge>>({}), show = useSignal<Test | null>(null);
  const c = COUPONS[coupon.value], key = (id: string, n: number) => `${coupon.value}${id}${n}`;
  const read = (): Reading[] => c.features.flatMap((f) => [0, 1].flatMap((n) => {
    const v = Number(got.value[key(f.id, n)]);
    return v > 0 ? [{ size: f.size, got: v, gauge: gauges.value[f.id + coupon.value] ?? f.gauge }] : [];
  }));
  const odd = c.features.flatMap((f) => [0, 1].filter((n) => Number(got.value[key(f.id, n)]) > 0 && Math.abs(Number(got.value[key(f.id, n)]) - f.size) > 1).map((n) => `${f.id}${n + 1}`)), n = read().length;
  const save = (e: Event) => {
    e.preventDefault();
    const x: Test = { id: newId(), date: today(), shop: shop.value.trim(), coupon: coupon.value, readings: read() };
    tests.value = [...tests.value, x];
    show.value = x;
    got.value = {};
    scrollTo({ top: 0 });
  };
  const x = show.value;
  if (x) return (
    <>
      <article class="paper on">
        <h2>{x.shop}</h2>
        <p>{kind(x.coupon)}, {showDate(x.date)}</p>
        <Result x={x} />
        <p class="small">{t(
          `From ${x.readings.length} measurements of two test pieces. It describes the machine and its operator on that day. It is not a government certificate.`,
          `दो टेस्ट पीस के ${x.readings.length} नापों से। यह उस दिन की मशीन और कारीगर के बारे में है। यह सरकारी प्रमाणपत्र नहीं है।`,
          `দুটি টেস্ট পিসের ${x.readings.length}টি মাপ থেকে। এটা সেদিনের মেশিন ও কারিগরের কথা বলে। এটা সরকারি শংসাপত্র নয়।`,
        )}</p>
        <p class="sign"><span>{t('Measured by', 'नापने वाला', 'মেপেছেন')}</span><span>{t('Workshop', 'कारख़ाना', 'কারখানা')}</span></p>
      </article>
      <div class="files screen">
        <button type="button" class="btn" onClick={() => print()}>{t('Print this result', 'यह नतीजा छापें', 'এই ফলাফল ছাপুন')}</button>
        <button type="button" class="btn quiet" onClick={() => (show.value = null)}>{t('Back', 'वापस', 'ফিরে যান')}</button>
      </div>
    </>
  );
  return (
    <>
      <form onSubmit={save}>
        <fieldset class="field">
          <legend>{t('Test a', 'क्या जाँचना है', 'কী পরীক্ষা করবেন')}</legend>
          <div class="pick">{KINDS.map((k) => <label><input type="radio" name="coupon" checked={coupon.value === k} onChange={() => (coupon.value = k)} /><span>{kind(k)}</span></label>)}</div>
        </fieldset>
        <p class="hint">{t('Ask the shop to make two of these, as well as it can.', 'कारख़ाने से ऐसे दो पीस बनवाएँ, जितना अच्छा हो सके।', 'কারখানাকে এমন দুটি পিস যত ভালো পারে বানাতে বলুন।')} {c.stock}.</p>
        <Drawing coupon={coupon.value} />
        <button type="button" class="link screen" onClick={() => print()}>{t('Print the drawing', 'ड्रॉइंग छापें', 'ড্রয়িং ছাপুন')}</button>
        <div class="screen">
          <div class="field"><label for="t-shop">{t('Workshop', 'कारख़ाने का नाम', 'কারখানার নাম')}</label><input id="t-shop" list="names" required value={shop.value} onInput={(e) => (shop.value = e.currentTarget.value)} /></div>
          <table class="sizes">
            <thead><tr><th>mm</th><th>{t('Piece 1', 'पीस 1', 'পিস ১')}</th><th>{t('Piece 2', 'पीस 2', 'পিস ২')}</th><th>{t('Measured with', 'किससे नापा', 'কী দিয়ে মাপা')}</th></tr></thead>
            <tbody>
              {c.features.map((f) => (
                <tr key={f.id + coupon.value}>
                  <th scope="row">{f.id} <span>{f.size}</span></th>
                  {[0, 1].map((n) => <td><input inputMode="decimal" aria-label={`${f.id}, ${n + 1}`} placeholder={f.size.toFixed(2)} value={got.value[key(f.id, n)] ?? ''} onInput={(e) => (got.value = { ...got.value, [key(f.id, n)]: e.currentTarget.value.replace(',', '.') })} /></td>)}
                  <td><select aria-label={`${f.id}, gauge`} value={gauges.value[f.id + coupon.value] ?? f.gauge} onChange={(e) => (gauges.value = { ...gauges.value, [f.id + coupon.value]: e.currentTarget.value as Gauge })}>{(Object.keys(GAUGES) as Gauge[]).map((g) => <option value={g}>{SHORT(g)}</option>)}</select></td>
                </tr>
              ))}
            </tbody>
          </table>
          {odd.length > 0 && <p class="wrong">{t('More than 1 mm off. Check:', '1 mm से ज़्यादा फ़र्क़। फिर देखें:', '১ mm-এর বেশি তফাত। আবার দেখুন:')} {odd.join(', ')}</p>}
          <button class="btn" disabled={n < 5}>{n < 5 ? t(`${5 - n} more sizes needed`, `${5 - n} नाप और चाहिए`, `আরও ${5 - n}টি মাপ লাগবে`) : t('See the result', 'नतीजा देखें', 'ফলাফল দেখুন')}</button>
        </div>
      </form>
      {tests.value.length > 0 && (
        <div class="screen">
          <h2>{t(`${tests.value.length} tested`, `${tests.value.length} जाँच हुईं`, `${tests.value.length}টি পরীক্ষা হয়েছে`)}</h2>
          <ul class="rows">{tests.value.toReversed().map((y) => <li key={y.id}><span><b>{y.shop}</b> {kind(y.coupon)}</span><button type="button" class="link" onClick={() => (show.value = y)}>{t('See', 'देखें', 'দেখুন')}</button></li>)}</ul>
        </div>
      )}
    </>
  );
}
