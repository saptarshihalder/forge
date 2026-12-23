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
| `data/national.json` | National plan | Computed by `npm run national`. |

## What is not known

A listed cluster is taken to mean about a hundred workshops, because the list gives no counts. Every
district is assumed to have forty job shops and ten engine rebuilders. Where the government splits a
category we needed whole, or the other way round, the `source` column says how it was divided.

Nothing here says what any single workshop owns. That needs a visit.

## Licence

The files marked "ours" are CC BY 4.0. The rest belong to the sources above.
