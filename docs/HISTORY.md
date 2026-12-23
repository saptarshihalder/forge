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
