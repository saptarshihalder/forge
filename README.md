# Forge

**India already has the factory. It's in pieces.**

**[What can my workshop make?](https://saptarshihalder.github.io/forge/field.html#make)** ·
[Two-minute walkthrough](https://saptarshihalder.github.io/forge/field.html#tour) ·
[The site](https://saptarshihalder.github.io/forge/)

Free, in English, Hindi and Bangla. Works on a phone without signal after the first visit.

![Forge: a map of India in cast iron, with 124 engineering districts glowing](docs/img/forge.jpg)

A lathe in one lane, a foundry in the next, a winding shop two districts away. Each is too small to
make a pump. Together they could, if someone knew what was there, what was missing, and who could be
trusted with the work.

Forge works that out.

- **If you own a workshop,** tap in your machines, people and money. It says what to make, what a good
  and a bad month would leave you, and which one question to ask before spending anything.
- **If you have an order,** paste the tender or the message. It says who nearby can do each step, how
  many days to promise and what to charge.
- **If you want to help a district,** pick one. It says which machine is holding everybody back and what
  to do with the first ₹90,000.
- **If you want to know whether it helped,** the kit sets each workshop that joined beside a similar one
  that did not, and says when the gap is too close to call.
  [Two-minute walkthrough](https://saptarshihalder.github.io/forge/field.html#tour-compare)

<p>
<img src="docs/img/make.jpg" width="32%" alt="A phone showing the best thing for a sample workshop to make, with a bad month and a good month">
<img src="docs/img/order.jpg" width="32%" alt="A phone showing a price to quote, days to promise, and which workshop does each step">
<img src="docs/img/tour.jpg" width="32%" alt="The walkthrough, with one part of the page lit and a sentence explaining it">
</p>

[Everything in the kit, with pictures](docs/WALKTHROUGH.md)

## Try it

Needs Node 22.18 or newer.

```
npm install
npm run dev                                           the page, and the field kit at /field.html
npm run forge -- make --at howrah --machines turn:3,weld:2,stamp:1 --workers 8 --cash 50000
npm run forge -- ladder --at hooghly --budget 50      what to secure first, second, third
npm run forge -- compile pump-mono --at howrah        who would make each part of a pump
npm run forge -- check --at bhopal                    what a survey team should ask about first
npm run check                                         types, tests, build
```

## What it does

1. **Says what to make.** 52 things small workshops sell, each tried against your machines, hands and
   cash 400 times with prices, times and late payments drawn at random. For most shops the cash runs
   out first, so it also shows what changes if the buyer sends the steel.
2. **Says what to ask first.** It works out which unknown could change the answer most for the least trouble.
3. **Says how to grow.** The quickest order in which to put profit back: material, a second product, a
   machine bought, a machine built.
4. **Plans an order.** Reads the tender, shares the work between workshops you know, prices it, checks
   the date, and writes the quotation and the messages.
5. **Finds the next best rupee for a district.** Find a missing machine nearby, borrow one by the job,
   build it, or buy it. In that order.
6. **Grows machines from machines.** 16 bought tools are enough to build 32 more, for ₹2.2 crore
   instead of ₹5.5 crore.
7. **Tests workshops instead of trusting names.** Two test pieces and a micrometer.
8. **Cancels debts that run in circles.** No money moves, and everyone owes less.

## What it could be worth

| Howrah, ₹5 lakh spent in the right order | Low | Likely | High |
|---|---|---|---|
| Products it can make, of 40 | | 4 to 9 | |
| New income a year | ₹31 lakh | ₹1.6 crore | ₹4.6 crore |
| Also needed for ordinary machines, sheds and steel | | ₹3 crore | |

New income means wages and profit India did not have before. It allows for lines that don't sell and
for sales taken from other Indian makers. An earlier version of this page gave only what every line
would add if it ran full and sold out, ₹13 crore here. That is a ceiling, not a forecast.

## What is not known

- No one has told Forge what any single workshop owns. It guesses from the kind of cluster, and
  [the guesses are weak](docs/PAPER.md#the-hold-out-test). They say where to look first. Visits
  make the knowledge.
- Machine prices are good to about 40% either way. What small shops sell, how long it takes and what
  buyers pay are our estimates. Type in your own price and the answer changes.
- How much would sell, and how much of that is new to India, is judgement.
- For the whole country, ₹83 crore on missing machines and ₹735 crore on everything else would likely
  bring about ₹400 crore of new income a year. India's factories add about ₹46 lakh crore. This closes
  gaps in small engineering goods. It does not close the gap with China.
- No tenders are fetched for you. We found no public feed that government portals allow others to use,
  so you search and paste.
- Nobody can say which districts will do well. We built a twenty-year simulator and tested it on real
  counts of workers from 1990 to 2013. It could not pick winners, and that failed twice. How far a
  district can drift held up, so [that is all the site shows](docs/HISTORY.md).

## Read next

- [Walkthrough](docs/WALKTHROUGH.md), for anyone holding a phone
- [The first ninety days](docs/PLAN.md), for a few students with no money
- [How it is built](docs/ARCHITECTURE.md)
- [Twenty years, tested on history](docs/HISTORY.md): the rules, the results and what failed
- [Working paper](docs/PAPER.md): the method, the proof, and the test it failed
- [Law and money](docs/LEGAL.md): job work, set-off, grants
- [Where the data comes from](docs/DATA.md)

Code is MIT. Data marked "ours" is CC BY 4.0. The district history in `data/history` is CC BY-NC-SA 4.0,
so it may not be used commercially.
