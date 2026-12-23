// Read a tender or a customer's message: what is wanted, how many, by when. Simple word and number
// matching, so it runs on a phone without signal, and the owner corrects whatever it gets wrong.

import type { Item } from './shop.ts';

export interface Wanted {
  /** items that fit the words, best first */
  items: Item[];
  pieces?: number;
  /** days allowed for delivery */
  days?: number;
  /** last day to bid, yyyy-mm-dd */
  closes?: string;
  /** deposit asked for, rupees */
  deposit?: number;
}

const DIGITS: Record<string, string> = Object.fromEntries([...'०१२३४५६७८९'].map((c, i) => [c, String(i)]).concat([...'০১২৩৪৫৬৭৮৯'].map((c, i) => [c, String(i)])));
const plain = (s: string) => s.replace(/[०-९০-৯]/g, (c) => DIGITS[c]).toLowerCase();
const number = (s: string) => Number(s.replace(/,/g, ''));
const NUM = '(\\d[\\d,]*(?:\\.\\d+)?)';

export function readTender(text: string, items: Item[]): Wanted {
  const t = plain(text).replace(/\s+/g, ' ');
  const score = (it: Item) => {
    let s = 0;
    for (const w of [...it.words, it.name.en, it.name.hi, it.name.bn].map((x) => plain(x).split(',')[0].trim())) {
      if (!w) continue;
      const at = /^[a-z0-9 -]+$/.test(w) ? new RegExp(`(?<![a-z])${w.replace(/[-\s]+/g, '[-\\s]*')}(?:e?s)?(?![a-z])`).exec(t)?.index ?? -1 : t.indexOf(w);
      // Longer names say more, and tenders put the item first.
      if (at >= 0) s += w.length ** 1.3 * (at < 200 ? 1.5 : 1);
    }
    return s;
  };
  const ranked = items.map((it) => ({ it, s: score(it) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  const out: Wanted = { items: ranked.filter((x) => x.s > ranked[0].s * 0.25).slice(0, 4).map((x) => x.it) };

  const pieces = [
    new RegExp(`(?:total )?(?:quantity|qty|मात्रा|পরিমাণ)[^\\d]{0,24}${NUM}`), new RegExp(`${NUM}\\s*(?:nos?\\b|numbers?\\b|pcs?\\b|pieces?\\b|units?\\b|sets?\\b|नग|पीस|টি|পিস|খানা)`),
    new RegExp(`(?:need|want|require[sd]?|supply of|चाहिए|চাই)[^\\d]{0,16}${NUM}(?!\\s*(?:mm|cm|kg|days?|m\\b|%|v\\b|hp))`),
  ].map((r) => r.exec(t)).find(Boolean);
  if (pieces && number(pieces[1]) >= 1) out.pieces = Math.round(number(pieces[1]));

  const span = /(?:deliver[a-z]*|within|supply|completion|period|अंदर|भीतर|মধ্যে)[^.;]{0,50}?(\d{1,3})\s*(days?|weeks?|months?|दिन|हफ़्ते|महीने|দিন|সপ্তাহ|মাস)/.exec(t) ?? /(\d{1,3})\s*(days?|weeks?|दिन|हफ़्ते|দিন|সপ্তাহ)/.exec(t);
  if (span) out.days = Number(span[1]) * (/week|हफ़्त|সপ্তাহ/.test(span[2]) ? 7 : /month|मही|মাস/.test(span[2]) ? 30 : 1);

  const end = /(?:bid end|closing|last date|due date|submission|अंतिम|শেষ)[^\d]{0,40}(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(t);
  if (end && +end[2] <= 12 && +end[1] <= 31) out.closes = `${end[3]}-${end[2].padStart(2, '0')}-${end[1].padStart(2, '0')}`;
  const emd = new RegExp(`(?:emd|earnest money)[^\\d]{0,40}${NUM}`).exec(t);
  if (emd) out.deposit = number(emd[1]);
  return out;
}
