import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { clear } from '../../engine/clearing.ts';
import { judge } from '../../engine/coupon.ts';
import { chances, how, ladder, plan, setUp, type Verb } from '../../engine/ladder.ts';
import { outlook, output } from '../../engine/returns.ts';
import { world } from '../data.ts';
import { count, list, lower, money } from '../format.ts';
import { result } from './Compare.tsx';
import { bills, chance, here, order, place, rs, tests, today } from './store.ts';

const BUDGETS = [1, 5, 15, 50];
const DOES: Record<Verb, string> = { find: 'Confirm', borrow: 'Use by the job', build: 'Build locally', buy: 'Buy' };

function draft(budget: number) {
  const P = setUp(world, chance.value), p = plan(P, ladder(P), budget), none = new Uint8Array(P.n), a = chances(P, none), b = chances(P, p.set);
  const sum = (x: Float64Array) => Math.round(x.reduce((m, v) => m + v, 0));
  return {
    rows: world.caps.filter((c) => p.set[c.index]).map((c) => ({ c, ...how(world, P, p.set, c.index) })).filter((r) => r.verb !== 'find').sort((x, y) => y.ifMissing - x.ifMissing),
    from: sum(a), to: sum(b), money: outlook(output(world, b) - output(world, a), p.cost),
    gains: world.products.map((x, i) => ({ x, d: b[i] - a[i] })).filter((g) => g.d > 0.2).sort((m, n) => n.d - m.d).slice(0, 6).map((g) => lower(g.x.name.en.split(',')[0])),
  };
}

/** Always in English: it goes to an office. Only what has been recorded in the kit is claimed. */
export function LetterView() {
  const budget = useSignal(5), who = useSignal(''), d = useSignal<ReturnType<typeof draft> | null>(null);
  useEffect(() => {
    d.value = null;
    const wait = setTimeout(() => (d.value = draft(budget.value)), 40);
    return () => clearTimeout(wait);
  }, [budget.value, chance.value]);
  const x = d.value, dist = world.district(place.value), seen = here.value.length, passed = tests.value.filter((q) => judge(q.readings).holds !== null).length;
  const c = clear(bills.value), made = order.value.lots.reduce((s, l) => s + (l.good ?? 0), 0), r = result.value;
  const done = [
    seen > 0 && `visited ${seen} workshop${seen > 1 ? 's' : ''} and listed their machines`,
    passed > 0 && `tested ${passed} workshop${passed > 1 ? 's' : ''} with measured test pieces`,
    c.before > c.after && `found ${rs(c.before - c.after)} of bills between local firms that can be cancelled against each other`,
    made > 0 && `shared out an order and got back ${count(made)} good pieces of ${order.value.what}`,
  ].filter((s) => s !== false);
  return (
    <>
      <div class="screen">
        <p class="hint">A letter to the District Industries Centre, written from what you have recorded. Read it, then print it.</p>
        <fieldset class="field"><legend>Money to ask for</legend><div class="pick">{BUDGETS.map((b) => <label><input type="radio" name="budget" checked={budget.value === b} onChange={() => (budget.value = b)} /><span>{money(b)}</span></label>)}</div></fieldset>
        <div class="field"><label for="l-who">Your name and phone</label><input id="l-who" value={who.value} onInput={(e) => (who.value = e.currentTarget.value)} /></div>
        {seen < 10 && <p class="wrong">Only {seen} visited so far. Ten or more will make this worth reading.</p>}
      </div>
      {!x ? <p>Working it out…</p> : (
        <article class="paper on letter">
          <p>{new Date(`${today()}T12:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          <p>The General Manager<br />District Industries Centre, {dist.name}</p>
          <p><b>Shared machines for the engineering workshops of {dist.name}</b></p>
          {done.length > 0 && <p>So far we have {list(done)}.</p>}
          <p>
            {x.rows.length ? `We ask for help to provide the following, for all workshops to share. Together they should cost about ${money(x.rows.reduce((s, r) => s + r.ifMissing, 0))}, if none of them turns out to be here already.` : 'At this sum the first step is to confirm what is already here. No purchase is needed yet.'}
          </p>
          {x.rows.length > 0 && <table><tbody>{x.rows.map((r) => <tr><th scope="row">{r.c.machine}</th><td>{DOES[r.verb]}{r.verb === 'borrow' && r.c.borrowFrom ? ` from ${r.c.borrowFrom[0].toLowerCase()}${r.c.borrowFrom.slice(1)}` : ''}</td><td>{money(r.ifMissing)}</td></tr>)}</tbody></table>}
          <p>
            By our estimate this takes {dist.name} from about {x.from} of 40 common products to about {x.to}
            {x.gains.length > 0 && <>. The largest gains are in {list(x.gains)}</>}. If these find buyers, that should add about {money(x.money[1].fresh)} a year in wages and profit, somewhere between {money(x.money[0].fresh)} and {money(x.money[2].fresh)}. The workshops themselves would need about {money(x.money[1].plant + x.money[1].stock)} more for ordinary machines, sheds and steel. These are planning figures. Prices are good to about 40% either way, and quotations will follow.
          </p>
          {r.range && (
            <p>
              We also compared {r.pairs} workshops that joined with {r.pairs} similar ones that did not. At least ninety days later, for every 100 people at the start, those that joined had {Math.abs(Math.round(r.typical))} {r.typical < 0 ? 'fewer' : 'more'} than the others. The likely range is {Math.round(r.range[0])} to {Math.round(r.range[1])}{r.range[0] <= 0 && r.range[1] >= 0 && ', so it is too early to say that joining helped'}.
            </p>
          )}
          <p>We would be glad to show you the workshops and the records.</p>
          <p class="from">{who.value || 'Name and phone'}</p>
        </article>
      )}
      <button type="button" class="btn screen" onClick={() => print()}>Print the letter</button>
    </>
  );
}
