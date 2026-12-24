# Where the data comes from

| File | What it is | Source |
|---|---|---|
| `data/clusters.tsv` | 388 small-industry clusters, all sectors | Ministry of MSME and UNIDO list, [copy hosted by Punjab & Sind Bank](https://punjabandsind.bank.in/document/MSME/2-Presence-of-the-bank-in-industrial-clusters.pdf). Spelling tidied; the last two columns are ours. |
| `data/districts.tsv` | 124 engineering districts | 85 from the list above, 39 added from public knowledge and marked `added`. Workshop counts for [Howrah](https://howrah.gov.in/bn/district-industry-center/), [Bhopal](https://dcmsme.gov.in/dips/2016-17/Bhopal.pdf), [Indore](https://dcmsme.gov.in/dips/2016-17/Indore.pdf) and [Raisen](https://dcmsme.gov.in/dips/SURVEY%20RAISEN.pdf). |
| `data/trade.json` | India's imports of 38 product groups, 2024 and 2025, total and from China | [UN Comtrade](https://comtradeplus.un.org) |
| `data/map/india.topo.json` | Outline of the states | [DataMeet](https://github.com/datameet/maps), CC BY 4.0, simplified |
| `data/capabilities.tsv` | 64 machines and skills, with prices to buy, build or borrow | Ours. Planning estimates, good to about 40% either way. |
| `data/shoptypes.tsv` | What each kind of workshop tends to own | Ours. Judgement, not measurement. |
| `data/products/*.forge` | 40 products and how each part is made | Ours. Quantities and prices are typical, not quoted. |
| `data/items.tsv` | 52 things small workshops sell: steps, minutes, weight, price range, monthly sales, search words | Ours. Estimates. Prices come from our cost of making each one plus a margin, so they are not market quotations. |
| `data/rates.tsv` | Job-work charge, running cost and small-machine price for 47 machines and skills | Ours, set against published [CNC cost guides](https://www.mechhub.in/blog/CNC_Machining_Cost_in_India_2026) and [listings](https://www.dial4trade.com/mechsword-technologies/lathe-cnc-job-work-pdid-8563373.htm), which disagree by a factor of two or more. |
| `data/materials.tsv` | Price a kilo of 12 materials | Ours. Check locally; steel moves month to month. |
| `data/history/` | Workers in 29 industries by district in 1990, 1998, 2005 and 2013, night light from 2012 to 2023, and the simulator's test results | [SHRUG 2.2](https://www.devdatalab.org/shrug_download/), Development Data Lab, from the Economic Censuses. CC BY-NC-SA 4.0: not for commercial use. Cleaned by `research/history.py` |
| `data/national.json` | National plan | Computed by `npm run national`. |

The wage in `engine/shop.ts`, ₹85 an hour, sits a little above the skilled minimum in
[West Bengal](https://hrinformative.com/west-bengal-minimum-wages-revised-01-july-2026/) and
[Madhya Pradesh](https://www.keka.com/library/minimum-wages/madhya-pradesh) in late 2026. The ratios in `engine/returns.ts` are from the Annual Survey of Industries,
[2023-24 by industry](https://mospi.gov.in/uploads/publications_reports/publications_reports1759229789833_2b8ed8ad-314e-46b7-b123-b08cb17f1233_ASI_Summary_Results_2023-24C.pdf) and
[2024-25 totals](https://www.mospi.gov.in/uploads/publications_reports/publications_reports1790761607830_02ca8547-c087-4c5c-9826-5d58740ee63f_Factsheet_ASI_2024-25.pdf). They describe registered factories, not small
workshops, which pay less and make less for each worker.

## What is not known

A listed cluster is taken to mean about a hundred workshops, because the list gives no counts. Every
district is assumed to have forty job shops and ten engine rebuilders. Where the government splits a
category we needed whole, or the other way round, the `source` column says how it was divided.

Nothing here says what any single workshop owns. That needs a visit.

## Licence

The files marked "ours" are CC BY 4.0. The rest belong to the sources above. `data/history` is
CC BY-NC-SA 4.0 and may not be used commercially.
