# Testing the simulator against real history

## The rules, written before the test was run

This part was committed before the simulator was compared with any census after 1998. The commit
history shows it. Two things had been seen by then: the totals for the whole country in each census,
and the counts for the largest towns, which were read while looking for errors in the files.

**The history.** India's Economic Censuses of 1990, 1998, 2005 and 2013, which counted the workers in
every shop and factory, large or small, registered or not. The [SHRUG](https://www.devdatalab.org/shrug_download/)
matches the same towns and villages across all four. `research/history.py` lists the cleaning rules.
None of them looks at growth. They leave two panels:

- **long**: 334 districts, all four censuses. 1990 missed many big cities, so they are not here.
- **short**: 450 districts from 1998, big cities included except Delhi.

**What the simulator may see.** Its strengths are fitted to 1990 and 1998 only, in the long panel.
Nothing is changed after that.

**What it must say.** Starting from 1998, how each of the 450 districts' manufacturing work changes by
2013. It is also run to 2005, and from 1990 to 2013, a span of 23 years whose first eight it has seen.
The simulator does not forecast the country's total, so it and every rule of thumb below are told the
true total. What is tested is who gains and who loses.

**Rules of thumb it must beat.**

- *same*: every district grows at the same rate
- *size*: small districts catch up, at the rate seen from 1990 to 1998
- *mix*: every district's industries grow at the rates each industry grew at from 1990 to 1998
- *trend*: districts keep growing the way they grew from 1990 to 1998 (long panel only)

**Pass marks.**

1. **Who grows.** Its typical error (root mean square, in logs) from 1998 to 2013 is below that of
   *same*, *size* and *mix*, and the 90% interval for each difference excludes zero.
2. **Honest ranges.** Its 80% ranges from 1998 to 2013 hold between 72% and 88% of districts.
3. **New industries.** Among industries with under 20 workers in a district in 1998, it ranks those that
   reach 100 by 2013 better than size alone does, and the 90% interval excludes zero.
4. **Lasting gains.** The share of a district's 1990 to 1998 gain that was left in 2013 falls inside the
   80% range the simulator gives when started from 1990.
5. **Variety.** Forge assumes that more kinds of skill in one place lead to more growth. In the short
   panel, among districts of the same size in 1998, those with more kinds of industry grew faster to 2013, and
   the 90% interval excludes zero.

Intervals come from drawing whole states again and again, because neighbours are alike.

**What happens if it fails.** If it fails 1, the site must not say which districts will grow. It will show
the same middle line for every district and use the simulator only for what passed. If it fails 2, the site shows no
ranges from it. Whatever fails is reported here.

**What this cannot test.** No census recorded a plan like Forge's. History can check the path a district
takes without one, and how long gains last. It cannot show that buying a set of machines causes growth.

## What happened

Run once, on 23 December 2026 (`node research/first-test.ts`, saved in `data/history/first.json`). The
simulator fitted 1990 to 1998 well and then failed four of the five.

| | Result | |
|---|---|---|
| Who grows | error 0.549, against 0.477 for *same*, 0.516 for *size*, 0.528 for *mix* | **fail** |
| Honest ranges | the 80% ranges held 68% | **fail** |
| New industries | scored 0.667, against 0.713 for size alone (0.5 is a coin toss) | **fail** |
| Lasting gains | all of the gain was still there in 2013; the simulator expected 81% to 99% of it | **fail** |
| Variety | at equal size, more kinds of industry meant more growth: 0.21 in logs for one standard deviation, 90% interval 0.13 to 0.30 | **pass** |

It pulled every district back towards an expected size. Real districts are not pulled back. What
happens to one stays with it.

Variety could have been an accident of miscounting: a mistaken extra factory in 1998 makes a district
look big but not varied, and vanishes by 2013. So it was checked with the count of kinds taken one
census before the growth began. It held: 0.14 for growth from 2005 to 2013, and 0.26 for growth from
1998 to 2013 with variety taken in 1990. It also held within states, for a given population, and among
districts with over 10,000 workers. From 1998 to 2005 alone it was weak: 0.03 to 0.07, which could be nothing.

## The second version, and its rules, written before its test was run

`engine/evolve.ts` keeps only what history supported: the country's growth, a gain for each kind of
industry, and luck that builds up and is never undone. This was designed after seeing the answers for
the 450 districts, so those can no longer test it fairly. Two sets of data had not been looked at:

- **spare**: 83 districts that rule 4 had set aside, because only 30% to 60% of their people live in
  places that can be followed from 1998
- **night light** seen from space, by district, from 2013 to 2023

**Pass marks.** Strengths fitted to 1990 to 1998 only, except where said.

1. In the spare districts, 1998 to 2013, its error is below that of *same*. With 83 districts no more can be asked.
2. In the spare districts its 80% ranges hold between 72% and 88%.
3. Districts with more kinds of industry in 2013 brightened more by 2023, for the same manufacturing
   work, light in 2013 and people. The 90% interval excludes zero. Light follows all activity, not only factories.
4. In the 450 districts, each tenth of the states judged by rules fitted to the other nine, its error
   from 1998 to 2013 is below that of *same*, and the 90% interval excludes zero.
5. In the same 450, its 80% ranges hold between 72% and 88%.
