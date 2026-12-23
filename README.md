# Forge

**India already has the factory. It's in pieces.**

[Open the site](https://saptarshihalder.github.io/forge/) or [the field kit](https://saptarshihalder.github.io/forge/field.html), which works without signal after the first visit.

![Forge: a map of India in cast iron, with 124 engineering districts glowing](docs/img/forge.jpg)

A lathe in one lane, a foundry in the next, a winding shop two districts away. Each is too small to
make a pump. Together they could, if someone knew what was there, what was missing, and who could be
trusted with the work.

Forge works that out. Pick a district and a product. It says what can be made there now, which
machine is holding it back, and what to do with the first ₹90,000.

| Howrah, by our estimate | Products it can make, of 40 | Value added a year |
|---|---|---|
| Today | about 4 | ₹11 crore |
| With ₹5 lakh, spent in the right order | about 9 | ₹25 crore |
| With ₹5 lakh, cheapest machines first | | ₹17 crore |

These are planning figures from a model that nobody has yet checked on the ground.
[What is not known](#what-is-not-known) matters as much as the table.

## Try it

Needs Node 22.18 or newer.

```
npm install
npm run dev                                           the page, and the field kit at /field.html
npm run forge -- ladder --at hooghly --budget 50      what to secure first, second, third
npm run forge -- compile pump-mono --at howrah        who would make each part of a pump
npm run forge -- check --at bhopal                    what a survey team should ask about first
npm run check                                         types, tests, build
```

## What it does

1. **Shows where work stops.** 100 parts set out through six steps. The picture shows where they get
   stuck, and what fixing the worst step does.
2. **Finds the next best rupee.** Four ways to get a missing machine: find one nearby, borrow one by
   the job, build it from tools already in the district, or buy it. In that order.
3. **Grows machines from machines.** 16 bought tools are enough to build 32 more, for ₹2.2 crore
   instead of ₹5.5 crore.
4. **Replaces reputation with measurement.** Two test pieces and a micrometer say what a workshop can
   hold.
5. **Makes small shops reliable together.** Small lots go to whoever is free, and it stops when there
   are enough good pieces. 24 small shops deliver on time more often than one big supplier, given
   about a month.
6. **Cancels debts that run in circles.** No money moves, and everyone owes less.

The **field kit** is the part that touches the ground: five forms for a phone, in English, Hindi and
Bangla, that work without signal. Visit a shop, cancel bills, test a machine, share out an order,
write to the District Industries Centre.

## What is not known

- No one has told Forge what any single workshop owns. It guesses from the kind of cluster, and
  [the guesses are weak](docs/PAPER.md#the-hold-out-test). They say where to look first. Visits
  make the knowledge.
- Prices are good to about 40% either way.
- The national figure, ₹6,355 crore a year at full build-out, is about 0.14% of India's
  manufacturing. This closes gaps in small engineering goods. It does not close the gap with China.

## Read next

- [The first ninety days](docs/PLAN.md), for a few students with no money
- [How it is built](docs/ARCHITECTURE.md)
- [Working paper](docs/PAPER.md): the method, the proof, and the test it failed
- [Law and money](docs/LEGAL.md): job work, set-off, grants
- [Where the data comes from](docs/DATA.md)

Code is MIT. Data marked "ours" is CC BY 4.0.
