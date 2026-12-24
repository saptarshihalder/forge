// What to do on Monday morning, and what nobody should believe yet.

import type { ComponentChildren } from 'preact';

const STEPS: [number, number, string, ComponentChildren, string][] = [
  [1, 20, 'Knock on 30 doors', 'Five people, ten minutes a workshop, one form that works on a phone without signal. Ask what machines they have, who owes them, and whom they owe.', 'Bus fares'],
  [15, 35, 'Cancel one circle of bills', 'Lay their bills side by side. Print a one-page notice for each firm in the circle and have everyone sign. This is why they will open the door a second time.', 'Printing'],
  [25, 50, 'Test 12 shops', 'Each turns two small test pieces from a scrap of bar. Measure them with a borrowed micrometer and give the shop its result.', 'Scrap steel'],
  [40, 70, 'Build the missing machine', 'For Howrah that is probably a pressure test rig. Make it a final-year project at an engineering college, with two of the shops, paid for by the shops that will use it.', 'About ₹90,000, shared'],
  [60, 90, 'Deliver one order', 'One buyer, one dull product, a few hundred pieces, spread over the shops that passed. Then take the map, the results and the delivery note to the District Industries Centre and ask for the next machine.', 'Paid by the buyer'],
];

export function Days() {
  return (
    <section class="red days" id="start">
      <div class="wrap">
        <h2>Ninety days in Howrah, starting with nothing</h2>
        <p class="lead">No office, no company, no grant. Each step earns the trust the next one needs.</p>
        <div class="rule" aria-hidden="true">
          <svg viewBox="0 0 900 64" preserveAspectRatio="none">
            <path d={Array.from({ length: 91 }, (_, i) => `M${i * 10} 0v${i % 10 ? (i % 5 ? 14 : 21) : 30}`).join('')} />
          </svg>
          {Array.from({ length: 9 }, (_, i) => <span style={`left:${((i + 1) * 100) / 9}%`}>{(i + 1) * 10}</span>)}
        </div>
        <ol class="steps">
          {STEPS.map(([from, to, title, text, cost]) => (
            <li>
              <div class="when" aria-hidden="true"><i style={`left:${((from - 1) / 90) * 100}%;width:${((to - from + 1) / 90) * 100}%`} /></div>
              <h3>{title}</h3>
              <p>{text}</p>
              <p class="cost"><b>Days {from} to {to}.</b> {cost}.</p>
            </li>
          ))}
        </ol>
        <p class="stopping">
          <b>When to stop.</b> If 30 doors give fewer than 10 answers, or nobody has signed a notice by day 35, stop and find out why before spending another day.
        </p>
        <p class="kit-link"><a class="btn" href="field.html">Open the field kit</a> <span>Everything for all five steps, in English, Hindi and Bangla. New to it? <a href="field.html#tour">Take the two-minute walkthrough</a>.</span></p>
      </div>
    </section>
  );
}

const DOUBTS: [string, ComponentChildren][] = [
  ['Nobody has gone to look.', 'What a district has is worked out from official lists of clusters and one office’s count of workshops. No single workshop is on record.'],
  ['The first guess is only a guess.', <>We hid what is known about each district and asked Forge to fill it in. It did no better than simply counting how many kinds of industry a place has. <a href="https://github.com/saptarshihalder/forge/blob/main/docs/PAPER.md#the-hold-out-test">The test is written up here</a>. Only visits can fix that.</>],
  ['It can’t pick winners.', <>We tried to say which districts would grow, using real counts of workers from 1990 to 2013. Saying the same for all of them did just as well. <a href="https://github.com/saptarshihalder/forge/blob/main/docs/HISTORY.md">The tests are written up here</a>.</>],
  ['Prices are rough.', 'Machines are priced to about 40% either way. What small shops sell, and for how much, is our estimate too. Ask three sellers and two buyers before spending anything.'],
  ['Income is a guess with a range.', 'It rests on official averages for how much of a sale is wages and profit. How much would sell, and how much of that is new to India, is our judgement.'],
  ['It can’t see people.', 'It knows nothing of power cuts, skill, rent, or whether an owner wants the work.'],
  ['Cancelling bills needs signatures.', 'A single agreement between firms is an ordinary contract. A permanent service may need the Reserve Bank’s approval, so take legal advice before running one.'],
];

export function Limits() {
  return (
    <section class="zinc limits" id="limits">
      <div class="wrap">
        <h2>What Forge doesn’t know</h2>
        <dl>{DOUBTS.map(([a, b]) => <div><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
      </div>
    </section>
  );
}

const SOURCES: [string, string][] = [
  ['Manufacturing share of GDP, World Bank', 'https://data.worldbank.org/indicator/NV.IND.MANF.ZS'],
  ['Late payments to small firms, The Week', 'https://www.theweek.in/wire-updates/business/2026/01/29/survey-flags-delayed-payment-challenge-for-msmes-suggests-expansion-of-cash-flow-based-lending.html'],
  ['Cancelling debts in Slovenia, Fleischman, Dini and Littera', 'https://www.mdpi.com/1911-8074/13/12/295'],
  ['Howrah workshops, District Industries Centre', 'https://howrah.gov.in/bn/district-industry-center/'],
  ['Workers by district, SHRUG 2.2, Development Data Lab, CC BY-NC-SA 4.0', 'https://www.devdatalab.org/shrug_download/'],
  ['District map, DataMeet, CC BY 4.0', 'https://github.com/datameet/maps'],
];

export function Foot() {
  return (
    <footer class="iron-bg foot">
      <div class="wrap">
        <p>Forge is free to use and change, under the MIT licence. <a href="https://github.com/saptarshihalder/forge">Get the code and the data</a>. The counts of workers by district may not be used for profit.</p>
        <ul>{SOURCES.map(([name, url]) => <li><a href={url}>{name}</a></li>)}</ul>
        <p class="small">Trade figures are India’s 2025 imports from UN Comtrade. The full list of sources is in docs/DATA.md.</p>
      </div>
    </footer>
  );
}
