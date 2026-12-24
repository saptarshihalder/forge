# How it is built

Forge treats a district the way a compiler treats a computer. A product is a program. Its steps are
instructions. The district is the machine they run on, and it lacks some instructions. Forge finds
where each step can run, and which missing one is cheapest to add.

```
 data/*.tsv, *.forge
        |
   world.ts ---- lang.ts        what exists: machines, shops, districts, products
        |
   belief.ts                    what each district probably has  <--- visits, from the field kit
        |
   ladder.ts --- submodular.ts  what to secure first, second, third
        |
   +----------+-----------+-----------+------------+
 chain.ts   route.ts   bootstrap.ts  national.ts   |
 where work  which      machines     all districts |
 stops       district   that make    at once       |
             makes it   machines                   |
                                    coupon.ts, fountain.ts, clearing.ts
                                    trust, reliability, cash
```

For one workshop or one order, a second path uses the same machines and beliefs:

```
 items.tsv, rates.tsv, materials.tsv
        |
   shop.ts      what to make, the range, what to ask first
     |    \
 grow.ts   job.ts <--- tender.ts      how to grow; who does what, days, quote
                                      returns.ts: what a district plan really costs and earns
```

The engine is plain TypeScript with no dependencies. Node runs it directly, the browser gets the same
files, and there is no server.

## The parts

**A language for products.** `data/products/pump-mono.forge` lists parts, quantities and the steps for
each. The parser points at mistakes the way a good compiler does, and checks that materials suit
processes: cast iron cannot be stamped.

**Beliefs.** Each kind of workshop owns each machine at some unknown rate. With many shops, the chance
that none has it falls quickly. A visit replaces the guess with a count.

**The ladder.** A product pays only if every step is there, so machines are worth more together, and
the usual greedy method can fail badly. But the same fact makes a different exact method possible. For any price
of money there is a provably best set, and as money gets cheaper the best sets only grow. So the plan
is a ladder: no rung makes you regret the one below. Proof in the [paper](PAPER.md#the-ladder).

**What to make.** Every item is tried 400 times with different prices, minutes and payment delays. Output stops at
whichever runs out first: orders, machines, hands or cash. The same trials say which unknown is worth asking about.

**Growing.** Each machine or sum of money is a step that takes as long as the profit needs to pay for it. The quickest way up is a
shortest path.

**An order.** A tender is read with word and number matching, so it works offline and its mistakes are easy to see. Work is
split by speed, moves in small lots, and the slowest step sets the pace.

**The seed.** 64 machines and skills, 48 of which matter to this question: buy 16, build 32.

**The nation.** Left alone, every district would make the same things. Each market gets a price that
rises as too many want in. Prices make the districts specialise, and give an upper limit on any plan.

**Test pieces.** Tolerances scale with size in a known way (ISO 286), so a few features measure
the shop. The gauge's own error is taken out.

**Small lots.** Identical parts behave like packets in a fountain code. Any thousand good ones
complete an order for a thousand, so never wait for a particular shop.

**Clearing.** Cancelling the most debt without changing anyone's net position is a minimum-cost flow.

**Twins.** Did joining help? Each workshop that joined is set beside a similar one, chosen from the first counts
only and then kept. The range is the exact one from Wilcoxon's signed-rank test. It needs five pairs, and one
runaway shop can't carry it.

**Twenty years.** A random walk whose size is fitted to four censuses. Two cleverer models failed their
tests and were dropped. [The record](HISTORY.md).

## The page and the kit

`web/index.html` is the page and `web/field.html` the kit. Preact draws them. The ironwork is one
WebGL2 shader: shapes become a height map, the height map is lit, and heat spreads through it. Where
WebGL2 is missing, plain flat drawings stand in.

The kit is one page with a home screen: what to make, plan an order, visit, bills, test, letter, did it
help. The two walkthroughs swap in made-up workshops, save nothing while they run, and put the real records back.

The kit saves to the browser's storage. A service worker keeps a copy, so it opens without signal.

## Checking it

| Command | What it shows |
|---|---|
| `npm test` | 72 tests, including brute force on small cases |
| `python research/verify.py engine.json` | the engine's answers, recomputed by different methods in Python |
| `python research/holdout.py` | how well beliefs predict clusters they were not told about |
| `node research/backtest.ts` | the twenty-year ranges against districts and years they were not fitted to |
| `python research/years.py` | the same ranges, fitted and counted again with scipy |
| `node research/compare.ts` | the planner against rules of thumb and exhaustive search |

## Choices

- **No neural network.** There are no labels to train on. Thirty visits give real data; a list of
  cluster names does not.
- **No marketplace first.** An empty marketplace helps nobody. Cancelling a debt helps on day one, and
  the bills people bring reveal who trades with whom.
- **No coverage score.** "93% of machines present" sounds good and makes nothing. Forge counts what can
  be finished.

## Hosting

`npm run build` writes `dist/`. Any static host will do, over HTTPS so that the kit can work offline.

For GitHub Pages, open Settings, then Pages, and set the source to GitHub Actions. Every push to `main`
that passes the checks is then put online.
