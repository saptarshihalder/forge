import { computed, signal } from '@preact/signals';
import { circles, clear, parseDebts, type Agreed } from '../../engine/clearing.ts';
import { bills, rs, showDate, t, today } from './store.ts';

const pasted = signal('');
const typed = computed(() => parseDebts(pasted.value));
const every = computed((): Agreed[] => [...bills.value, ...typed.value.debts.map((d) => ({ ...d, said: 'debtor' as const }))]);
const result = computed(() => clear(every.value));
const groups = computed(() => circles(result.value));

const SAID = (s: Agreed['said']) => ({
  both: t('both agree', 'दोनों सहमत', 'দুজনেই একমত'),
  differ: t('they differ, smaller sum used', 'रक़म अलग बताई, छोटी ली गई', 'দুজনের অঙ্ক আলাদা, ছোটটা ধরা হয়েছে'),
  debtor: t('one side only', 'सिर्फ़ एक ने बताया', 'শুধু একজন বলেছেন'),
  creditor: t('one side only', 'सिर्फ़ एक ने बताया', 'শুধু একজন বলেছেন'),
})[s];

/** One firm's half of the agreement. */
function Notice({ firm, group }: { firm: string; group: string[] }) {
  const off = result.value.debts.filter((d) => d.cleared > 0 && d.from === firm), up = result.value.debts.filter((d) => d.cleared > 0 && d.to === firm);
  const sum = off.reduce((a, d) => a + d.cleared, 0);
  return (
    <article class="paper">
      <h2>{t('Agreement to cancel bills', 'बिल आपस में काटने का समझौता', 'বিল কাটাকাটির চুক্তি')}</h2>
      <p>{firm}, {showDate(today())}</p>
      <table>
        <tbody>
          {off.map((d) => <tr><th scope="row">{t(`You owe ${d.to} less by`, `${d.to} को आपका बक़ाया कम होगा`, `${d.to}-কে আপনার দেনা কমবে`)}</th><td>{rs(d.cleared)}</td></tr>)}
          {up.map((d) => <tr><th scope="row">{t(`${d.from} owes you less by`, `${d.from} पर आपका बक़ाया कम होगा`, `${d.from}-এর কাছে আপনার পাওনা কমবে`)}</th><td>{rs(d.cleared)}</td></tr>)}
        </tbody>
      </table>
      <p>
        {t(
          `Both sides come to ${rs(sum)}, so you are neither better nor worse off. No money changes hands. This counts only when all ${group.length} firms in the circle have signed a notice like this one. Tax invoices already issued stay as they are.`,
          `दोनों तरफ़ की रक़म ${rs(sum)} है, इसलिए आपको न फ़ायदा है न नुक़सान। कोई पैसा नहीं दिया जाएगा। यह तभी लागू होगा जब इस घेरे की सभी ${group.length} फ़र्में ऐसी सूचना पर दस्तख़त कर दें। जारी हो चुके टैक्स इनवॉइस वैसे ही रहेंगे।`,
          `দুই দিকের অঙ্কই ${rs(sum)}, তাই আপনার লাভও নেই, ক্ষতিও নেই। কোনো টাকা হাতবদল হবে না। এই বৃত্তের ${group.length}টি ফার্মই এমন নোটিশে সই করলে তবেই এটা কার্যকর হবে। আগে দেওয়া ট্যাক্স ইনভয়েস যেমন আছে তেমনই থাকবে।`,
        )}
      </p>
      <p class="sign"><span>{t('Signature and stamp', 'दस्तख़त और मुहर', 'সই ও সিল')}</span><span>{t('Date', 'तारीख़', 'তারিখ')}</span></p>
    </article>
  );
}

export function BillsView() {
  const r = result.value, n = every.value.length;
  return (
    <>
      <div class="screen">
        <p class="hint">{t('Bills come in from your visits. You can also paste a list here: who owes, to whom, how much.', 'बिल आपकी एंट्रियों से आते हैं। यहाँ सूची भी चिपका सकते हैं: कौन देगा, किसको, कितना।', 'বিল আসে আপনার এন্ট্রি থেকে। এখানে তালিকাও পেস্ট করতে পারেন: কে দেবে, কাকে, কত।')}</p>
        <textarea aria-label={t('List of bills', 'बिलों की सूची', 'বিলের তালিকা')} rows={4} placeholder={'Das Pumps, Roy Foundry, 90000\nRoy Foundry, Das Pumps, 60000'} value={pasted.value} onInput={(e) => (pasted.value = e.currentTarget.value)} />
        {typed.value.errors.map((e) => <p class="wrong">{e}</p>)}
        {n > 0 && (
          <>
            <p class="answer" role="status">
              {r.after < r.before
                ? <><b>{rs(r.before - r.after)}</b> {t(`of ${rs(r.before)} can be cancelled.`, `कट सकता है, कुल ${rs(r.before)} में से।`, `কাটাকাটি করা যায়, মোট ${rs(r.before)}-এর মধ্যে।`)}</>
                : t('Nothing runs in a circle yet. Ask a few more shops.', 'अभी कोई घेरा नहीं बना। कुछ और जगह पूछें।', 'এখনও কোনো বৃত্ত হয়নি। আরও কয়েক জায়গায় জিজ্ঞেস করুন।')}
            </p>
            <div class="scroll">
              <table class="done">
                <thead><tr><th>{t('Who owes whom', 'कौन किसको देगा', 'কে কাকে দেবে')}</th><td>{t('Now', 'अभी', 'এখন')}</td><td>{t('After', 'बाद में', 'পরে')}</td></tr></thead>
                <tbody>{r.debts.map((d, i) => <tr><th scope="row">{d.from} → {d.to}<small>{i < bills.value.length ? SAID(every.value[i].said) : ''}</small></th><td>{rs(d.amount)}</td><td><b>{rs(d.left)}</b></td></tr>)}</tbody>
              </table>
            </div>
          </>
        )}
        {groups.value.length > 0 && (
          <>
            <button type="button" class="btn" onClick={() => print()}>{t(`Print ${groups.value.flat().length} notices`, `${groups.value.flat().length} सूचनाएँ छापें`, `${groups.value.flat().length}টি নোটিশ ছাপুন`)}</button>
            <p class="small">{t(
              'Confirm every sum with both sides before printing. For more than a one-off, and before running this as a service, ask a lawyer: the Reserve Bank must approve payment systems. Ask an accountant how each firm should book it.',
              'छापने से पहले हर रक़म दोनों पक्षों से पक्की करें। इसे बार-बार या सेवा की तरह चलाने से पहले वकील से पूछें: भुगतान प्रणाली के लिए रिज़र्व बैंक की मंज़ूरी चाहिए। बहीखाते के लिए अकाउंटेंट से पूछें।',
              'ছাপার আগে প্রতিটি অঙ্ক দুই পক্ষের সঙ্গে মিলিয়ে নিন। বারবার বা পরিষেবা হিসেবে চালানোর আগে উকিলের পরামর্শ নিন: পেমেন্ট সিস্টেমের জন্য রিজার্ভ ব্যাঙ্কের অনুমোদন লাগে। খাতায় কীভাবে লিখবেন, হিসাবরক্ষককে জিজ্ঞেস করুন।',
            )}</p>
          </>
        )}
      </div>
      <div class="papers">{groups.value.flatMap((g) => g.map((f) => <Notice firm={f} group={g} key={f} />))}</div>
    </>
  );
}
