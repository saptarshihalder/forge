# The cheapest missing machine

*Working draft, not peer reviewed.*

## Abstract

India's small workshops hold most of the processes needed to make common engineering goods, but no one
workshop, and often no one district, holds all of them for a given product. We ask which missing
capabilities a district should secure, and in what order, when it is uncertain what is already there.
Because a product needs every step, capabilities are complements and greedy selection has no guarantee.
We show that the same structure makes the problem exactly solvable at every price of money, and that
the solutions are nested, so a district can follow one path without regret. We apply it to 64
capabilities, 40 products and 124 districts. We also test whether public cluster lists predict what
districts can do. After allowing for district size, they do not. Forge's rankings should guide surveys,
not replace them.

## Setting

A district has capability $k$ with probability $q_k$, independently. Product $p$ is worth $w_p$ a year
and needs the set $R_p$. If the district secures the set $S$, expected value is

$$V(S)=\sum_p w_p \prod_{k\in R_p\setminus S} q_k .$$

This is Kremer's (1993) O-ring technology with uncertain links. Securing $k$ means searching for it at
cost $s$ and, if it is absent, buying it at $b_k$, or building it for $\delta_k$ less when the tools
$N_k$ are on hand:

$$C(S)=\sum_{k\in S}\Big[s+(1-q_k)\big(b_k-\delta_k\prod_{j\in N_k\setminus S}q_j\big)\Big].$$

Borrowing by the job is treated as a cheap way to buy.

## The ladder

**Theorem.** For a price of money $r>0$ let $S_r$ be the largest set maximising $V(S)-rC(S)$. Then
(a) $S_r$ can be found in polynomial time; (b) if $r>r'$ then $S_r\subseteq S_{r'}$; (c) $S_r$ is the best
use of its own cost: no $S$ with $C(S)\le C(S_r)$ has $V(S)>V(S_r)$.

**Proof.** *Structure.* Each term of $V$ is $w_p\prod_{k\in R_p}q_k$ times $\prod_{k\in S\cap R_p}1/q_k$. Adding an
element multiplies the term by $1/q_k\ge 1$, so its gain is larger when the set is larger. Hence $V$ is
supermodular, and it never falls as $S$ grows. In $C$, the term $\mathbf 1[k\in S]\prod_{j\in N_k\setminus S}q_j$ is a
product of non-negative, non-decreasing supermodular functions, which is supermodular. It enters with a minus sign and
the rest is modular, so $C$ is submodular.

*(a)* $rC-V$ is submodular, and submodular functions can be minimised in polynomial time. Minimisers form
a lattice, so there is a largest one.

*(b)* Write $f_r=V-rC$, $A=S_r$, $B=S_{r'}$. First, $f_{r'}(A)\ge f_{r'}(A\cap B)$. If $C(A)\le C(A\cap B)$ this holds because
$V(A)\ge V(A\cap B)$. Otherwise, optimality of $A$ at $r$ gives $V(A)-V(A\cap B)\ge r\,(C(A)-C(A\cap B))\ge r'(C(A)-C(A\cap B))$.
Supermodularity of $f_{r'}$ then gives $f_{r'}(A\cup B)\ge f_{r'}(B)+f_{r'}(A)-f_{r'}(A\cap B)\ge f_{r'}(B)$. So $A\cup B$ is optimal at $r'$, and
since $B$ is the largest optimum, $A\subseteq B$.

*(c)* For any $S$, $V(S)\le V(S_r)+r\,(C(S)-C(S_r))$. If $C(S)\le C(S_r)$ the last term is not positive. $\square$

Part (b) is a case of monotone comparative statics on lattices (Topkis 1978). What is useful here is that it covers
machines that build machines, where cost itself depends on the set.

**Between rungs.** For a budget that falls between two rungs the problem contains the knapsack problem and
is NP-hard. The inequality in (c) still bounds every plan from above. Forge fills the gap by search, starting from both rungs,
each product, and three rules of thumb.

**Computation.** Rungs are found by divide and conquer. Each minimisation uses the Fujishige-Wolfe
minimum-norm-point algorithm after a shrinking step, with a dual certificate. A district takes a
fraction of a second in a browser.

## Beliefs

Workshops of type $t$ own capability $k$ at rate $r_{tk}\sim\mathrm{Beta}(a,2)$, where $a$ depends on whether $k$ is core, common, occasional,
rare or unlisted for that type. With $n$ shops, $P(\text{none})=E[(1-r)^n]$ has a closed form. Visiting $m$ shops
and finding $h$ owners updates the rate to $\mathrm{Beta}(a+h,\,2+m-h)$. The next question to ask is the one whose answer raises the expected
value of the best plan most.

The assignments are our judgement. Shop counts are mostly assumed: a listed cluster is taken as about 100 units.

## The hold-out test

If beliefs carry information, a district whose label was hidden should still look ready for that label's
products. We hid each of 122 labels in the government cluster list in turn, scored districts on
what remained, and measured how often the hidden district outranked districts that lack the label
(AUC; 0.5 is guessing; 95% intervals resample districts).

| Cases | Forge | Number of other labels | Labels seen together elsewhere |
|---|---|---|---|
| All 122 | .54 [.39, .64] | .56 [.41, .67] | .57 [.46, .66] |
| 87 with another label left | .75 [.65, .83] | **.78** [.68, .86] | .74 [.64, .82] |
| 44 matched on number of labels | .47 [.37, .57] | .50 by construction | **.62** [.49, .75] |

**Forge fails this test.** The .75 looks like skill, but simply counting a district's other industries
does as well or better, and once districts with the same count are compared, Forge is at chance. What
it captured was size. Which industries appear together elsewhere may say a little more, though that interval
includes chance too.

Two cautions apply. Cluster labels name final products, not machines, so this tests a proxy. And with one
label per district, hiding it leaves nothing to reason from. Neither rescues the priors. The conclusion for practice is to survey first
and trust the plan only as far as visits support it. The ladder theorem does not depend on the priors being right; its answers do.

## Results

All values are model estimates at our prices, which are good to about 40%.

**Against rules of thumb.** Value gained over doing nothing, as a share of the planner's gain, median over 124 districts:

| Budget | Best value per rupee, one at a time | Most requested first | Cheapest first |
|---|---|---|---|
| ₹5 lakh | 66% | 8% | 22% |
| ₹15 lakh | 83% | 12% | 10% |
| ₹50 lakh | 83% | 10% | 28% |
| ₹1.5 crore | 89% | 26% | 60% |

The planner uses these rules among its starting points, so it cannot lose to them. The size of the gap is the finding.

**Distance from the optimum.** At small budgets the proven bound says little: the median plan reaches 31% of it at ₹5 lakh, 57% at ₹15 lakh and
94% at ₹1.5 crore. To see whether the plans or the bound are at fault, we cut each district down
until every set could be tried. The plan was the true optimum in 103 of 124, and averaged 97% of the possible gain. The worst case reached 24%. So
plans between rungs are usually good and occasionally poor. Rungs are always optimal.

**What blocks production.** In 79 of 124 districts, the capability most often stopping work is a test or a
certificate, not a machine tool.

**Howrah.** If every line ran full and sold out, ₹5 lakh would raise value added from ₹11.3 to ₹24.7 crore a year, against ₹17.0 crore for cheapest first
and ₹16.9 crore for most requested first.

**All districts.** Holding output to what India imported in each category, ₹83.4 crore over 66 districts allows ₹3,366 crore a
year, up from ₹302 crore, within .54% of the upper bound. Full build-out costs ₹324 crore and allows ₹6,355 crore. That
is about 0.14% of India's manufacturing output ([World Bank](https://api.worldbank.org/v2/country/IND;CHN;VNM/indicator/NV.IND.MANF.ZS?format=json), 2025).

**From ceiling to forecast.** Those figures rank plans. They are not returns: they use our product files' value-added shares, mostly
near 30%, where official averages for metal products, electrical goods, machinery and vehicles are 17 to 22%
([ASI 2023-24](https://mospi.gov.in/uploads/publications_reports/publications_reports1759229789833_2b8ed8ad-314e-46b7-b123-b08cb17f1233_ASI_Summary_Results_2023-24C.pdf)),
and they assume every line sells. `engine/returns.ts` corrects for both. Shares sold, new to India and already owned are our judgement.

| ₹83.4 crore of missing machines, all India | Low | Likely | High |
|---|---|---|---|
| Share of possible new sales won | 10% | 30% | 60% |
| Share of those new to India | 50% | 70% | 85% |
| Value added per rupee of sales | .15 | .19 | .22 |
| New value added a year, ₹ crore | 77 | 403 | 1,148 |
| Ordinary machines and sheds, ₹ crore, once | 158 | 296 | 356 |
| Stock and unpaid bills, ₹ crore, once | 146 | 439 | 878 |
| Net present value, ten years at 14%, ₹ crore | 110 | 1,017 | 2,950 |

**Reliability.** 6,000 pieces from 24 simulated small shops, share of orders on time:

| Days allowed | One supplier of the same capacity | Fixed shares | Small lots on demand |
|---|---|---|---|
| 22 | **59%** | 0% | 8% |
| 25 | **68%** | 0% | 62% |
| 30 | 77% | 3% | **97%** |
| 35 | 83% | 44% | **99%** |

Under about 25 days the single supplier wins. Breakdown rates are assumed.

## One workshop

The same question for a single owner: which of $n$ items to make, given machines $M$, hands, idle share $f$ and cash $c$. For each item we
try every split of its missing steps between sending out and buying. A month's output is

$$x=\min\Big(d,\ \min_{m}\frac{h_m f}{t_m},\ \frac{H f}{\sum_m t_m},\ \frac{30\,c}{u\,(T_{make}+T_{pay})}\Big),$$

where $d$ is demand, $h_m$ machine hours, $t_m$ hours a piece, $H$ labour hours and $u$ the money spent on a piece. The last term is cash: it returns only
when the customer pays. Price, steel, minutes, outside charges, rejects, payment days and demand are drawn 400 times from triangles. Items are
ranked by mean first-year gain after set-up, times the chance that the outside steps can be hired nearby.

**What to ask.** For each unknown $\theta$ of the leading items we estimate $E_\theta[\max_i E(v_i\mid\theta)]-\max_i E(v_i)$ by grouping the trials, and divide by a guessed cost of
asking. This is the expected value of partial perfect information, for one unknown at a time.

**Growth.** States are sets of added machines, levels of working money and numbers of product lines. An edge costs its price over 60% of current profit, and at least two months.
Dijkstra's method gives the earliest arrival at every state, over at most five machines picked by gain per rupee. Side-by-side products are chosen greedily, so the path is exact
only for that rule.

With three lathes, two welding sets, a press, eight people and ₹50,000 in Howrah, the best single product leaves about ₹3,000 a month after wages (one in ten
worse than -₹300, one in ten better than ₹6,700). If the buyer sends the steel, the best leaves about ₹15,000. All of the item data behind this are our estimates.

## Twenty years

We asked whether a model fitted to India's Economic Censuses of 1990 and 1998 could say how manufacturing work in 450 districts would change by 2013, with the pass marks
[committed first](HISTORY.md). A model with mean reversion, related industries and variety did worse than giving every district the national growth rate (RMSE in logs 0.549 against
0.477), and its 80% ranges held 68%. A simpler one, tested on 83 districts not used before, did no better than the national rate (0.525 for both) but its ranges held.

What is left is a random walk. With $g$ the national growth rate,
$$\log\frac{x_t}{x_0} = t\,(g-0.004) + 0.105\sqrt{t}\;T_5 .$$
The variance of district growth rose almost in step with time over 7, 8, 15 and 23 years, so shocks to a district are close to permanent. Two consequences follow. District totals are nearly useless for
judging a plan: a 10% effect after five years needs about 125 districts in each arm. And more kinds of industry at a given size went with faster growth (0.21 per standard
deviation from 1998 to 2013, 90% interval 0.13 to 0.30, and 0.26 with variety measured in 1990), but this did not improve forecasts and did not show clearly in night light since 2013.

## Limits

- Capabilities are treated as independent within a district. Real shops cluster, so chances for a whole product are likely off in both directions.
- Having a machine is not having spare hours on it. The district ladder does not model capacity, working capital or willingness. The workshop model below does the first two.
- Import substitution is an accounting limit on demand, not a forecast that Indian goods win on price.
- The 52 items, their prices, minutes and monthly sales are estimates. Prices were set from our own costs plus a margin, so they cannot show that any item is unusually profitable.
- Nothing has been validated in the field.
- The twenty-year simulator cannot say which districts will grow. See below.

## What would change our minds

Survey 40 shops in one district before looking at its beliefs. If the beliefs rank capabilities no better than the count of
shops does, drop the priors and keep only the ladder and the survey.

## Reproducing

```
npm install && npm test
node research/compare.ts
node research/export.ts > engine.json
pip install -r research/requirements.txt
python research/verify.py engine.json
python research/holdout.py
node research/first-test.ts
node research/backtest.ts
python research/years.py
```

`verify.py` recomputes beliefs, rungs, clearing and test-piece verdicts by other methods. Fifty rungs
were solved again with cutting planes and agree to within 7e-9.

## References

- Alshamsi, A., Pinheiro, F. L., Hidalgo, C. A. (2018). [Optimal diversification strategies in the networks of related products and of related research areas](https://www.nature.com/articles/s41467-018-03740-9). *Nature Communications* 9.
- Fleischman, T., Dini, P., Littera, G. (2020). [Liquidity-saving through obligation-clearing and mutual credit](https://www.mdpi.com/1911-8074/13/12/295). *Journal of Risk and Financial Management* 13(12).
- Fujishige, S., Isotani, S. (2011). A submodular function minimization algorithm based on the minimum-norm base. *Pacific Journal of Optimization* 7.
- Hidalgo, C. A., Klinger, B., Barabási, A.-L., Hausmann, R. (2007). The product space conditions the development of nations. *Science* 317.
- Kremer, M. (1993). The O-ring theory of economic development. *Quarterly Journal of Economics* 108(3).
- Luby, M. (2002). LT codes. *FOCS 2002*.
- Topkis, D. M. (1978). Minimizing a submodular function on a lattice. *Operations Research* 26(2).
