import { useSignal } from '@preact/signals';
import { newId, order, rs, showDate, t, type Order } from './store.ts';

const set = (x: Partial<Order>) => (order.value = { ...order.value, ...x });

export function OrderView() {
  const o = order.value, shop = useSignal(''), sent = useSignal('');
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
    sent.value = say(l);
    shop.value = '';
  };
  return (
    <>
      <p class="hint">{t('Give each shop a small lot. When it comes back, give that shop the next one. Stop when you have enough.', 'हर जगह थोड़ा-थोड़ा काम दें। लौटने पर वहीं अगला दें। पूरा होते ही रुक जाएँ।', 'প্রতি কারখানায় অল্প অল্প কাজ দিন। ফিরলে সেখানেই পরেরটা দিন। পুরো হলেই থামুন।')}</p>
      <div class="grid">
        <div class="field all-of"><label for="o-what">{t('What to make', 'क्या बनाना है', 'কী বানাতে হবে')}</label><input id="o-what" value={o.what} onInput={(e) => set({ what: e.currentTarget.value })} /></div>
        <div class="field"><label for="o-n">{t('Pieces needed', 'कितने पीस', 'কত পিস')}</label><input id="o-n" type="number" min="1" inputMode="numeric" value={o.pieces || ''} onInput={(e) => set({ pieces: Number(e.currentTarget.value) })} /></div>
        <div class="field"><label for="o-lot">{t('In each lot', 'एक बार में', 'একবারে')}</label><input id="o-lot" type="number" min="1" inputMode="numeric" value={o.lot || ''} onInput={(e) => set({ lot: Number(e.currentTarget.value) })} /></div>
        <div class="field"><label for="o-rate">{t('₹ for a good piece', 'सही पीस के ₹', 'ভালো পিসে ₹')}</label><input id="o-rate" type="number" min="0" inputMode="decimal" value={o.rate || ''} onInput={(e) => set({ rate: Number(e.currentTarget.value) })} /></div>
        <div class="field"><label for="o-due">{t('Needed by', 'कब तक', 'কবের মধ্যে')}</label><input id="o-due" type="date" value={o.due} onInput={(e) => set({ due: e.currentTarget.value })} /></div>
      </div>
      <p class="answer" role="status"><b>{good}</b> {t(`good pieces of ${o.pieces}`, `सही पीस, ${o.pieces} में से`, `ভালো পিস, ${o.pieces}-এর মধ্যে`)}{out > 0 && <>, {out} {t('still out', 'अभी बाहर', 'এখনও বাইরে')}</>}</p>
      <progress max={o.pieces || 1} value={Math.min(good, o.pieces)} aria-label={t('Good pieces', 'सही पीस', 'ভালো পিস')} />
      {give ? (
        <form class="hand" onSubmit={hand}>
          <div class="field"><label for="o-shop">{t(`Next ${size} go to`, `अगले ${size} किसको`, `পরের ${size}টি কাকে`)}</label><input id="o-shop" list="names" required value={shop.value} onInput={(e) => (shop.value = e.currentTarget.value)} /></div>
          <button class="btn" disabled={!o.what}>{t('Give the lot', 'काम दें', 'কাজ দিন')}</button>
        </form>
      ) : <p><b>{left > 0 ? t('Enough is out. Wait for it to come back.', 'काफ़ी काम बाहर है। लौटने का इंतज़ार करें।', 'যথেষ্ট কাজ বাইরে আছে। ফেরার অপেক্ষা করুন।') : t('Done. Tell everyone to stop.', 'पूरा हुआ। सबको रुकने को कहें।', 'হয়ে গেছে। সবাইকে থামতে বলুন।')}</b></p>}
      {sent.value && (
        <div class="message">
          <p>{sent.value}</p>
          <a class="btn" target="_blank" rel="noopener" href={`https://wa.me/?text=${encodeURIComponent(sent.value)}`}>{t('Send on WhatsApp', 'WhatsApp पर भेजें', 'WhatsApp-এ পাঠান')}</a>
        </div>
      )}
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
    </>
  );
}
