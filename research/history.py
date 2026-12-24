"""Turn India's Economic Censuses into one steady history of district manufacturing.

Reads the SHRUG 2.2 files (https://www.devdatalab.org/shrug_download/, CC BY-NC-SA 4.0), which
match every village and town across the censuses of 1990, 1998, 2005 and 2013, and writes
data/history/districts.csv. The rules below were fixed before any growth model was run, and none
of them looks at how much a place grew.

  1. A place counts only if every census in the panel recorded it.
  2. A town of 10,000 people or more counts only if every one of those censuses found work for at
     least 2% of its people. Below that, the census was matched to the wrong place: in 1990 the
     files give Ahmedabad about a thousand factory workers.
  3. Delhi is left out. Its 1998 and 2005 totals are several times too high.
  4. A district counts only if the places kept hold at least 60% of its people in 2011.
  5. A district counts only if it starts with at least 1,000 manufacturing workers.

There are two panels. "long" needs all four censuses. "short" needs the last three, and so keeps
the big cities that 1990 missed. "spare" is like "short", but holds the districts that rule 4 leaves
out with 30% to 60% of their people. The first simulator never saw them, so they can test the second.

It also writes data/history/lights.csv: night light by district and year, from the same source, and
people in 2011.

usage: python history.py <folder of unzipped SHRUG tables> <output folder>
"""
import sys
import polars as pl

WAVES = {'1990': '90', '1998': '98', '2005': '05', '2013': '13'}
INDUSTRIES = list(range(5, 33)) + [72]
DELHI = '07'

def main(folder, out):
    text = {'infer_schema_length': 0}
    where = (pl.read_csv(f'{folder}/pc-keys/shrid_pc11dist_key.csv', **text)
             .unique('shrid2', keep='first', maintain_order=True))
    people = where
    for y in ('91', '11'):
        c = f'pc{y}_pca_tot_p'
        p = pl.read_csv(f'{folder}/pca{y}/pc{y}_pca_clean_shrid.csv', columns=['shrid2', c], **text)
        people = people.join(p.select('shrid2', pl.col(c).cast(pl.Float64).alias('p' + y)), on='shrid2', how='left')
    people = people.with_columns(pl.coalesce('p91', 'p11').alias('a'), pl.coalesce('p11', 'p91').alias('b'))

    counts = {}
    for year, w in WAVES.items():
        cols = ['emp_all'] + [f'emp_shric_{i}' for i in INDUSTRIES]
        x = pl.read_csv(f'{folder}/ec{w}/ec{w}_shrid.csv', columns=['shrid2'] + [f'ec{w}_{c}' for c in cols], **text)
        x = x.select('shrid2', *[pl.col(f'ec{w}_{c}').cast(pl.Float64).alias(c) for c in cols])
        share = min(1, max(0, (int(year) - 1991) / 20))
        size = people.select('shrid2', 'pc11_state_id', 'pc11_district_id',
                             (pl.col('a') * (pl.col('b') / pl.col('a')) ** share).alias('people'))
        counts[year] = x.filter(pl.col('emp_all').is_not_null()).join(size, on='shrid2', how='inner')

    everyone = people.group_by('pc11_state_id', 'pc11_district_id').agg(pl.col('b').sum().alias('everyone'))
    rows = []
    for panel, years, least, most in (('long', ['1990', '1998', '2005', '2013'], .6, 2), ('short', ['1998', '2005', '2013'], .6, 2),
                                      ('spare', ['1998', '2005', '2013'], .3, .6)):
        keep = None
        for y in years:
            ok = counts[y].filter((pl.col('pc11_state_id') != DELHI)
                                  & ((pl.col('people').fill_null(0) < 10_000) | (pl.col('emp_all') >= .02 * pl.col('people'))))
            keep = ok.select('shrid2') if keep is None else keep.join(ok.select('shrid2'), on='shrid2')
        held = (people.join(keep, on='shrid2').group_by('pc11_state_id', 'pc11_district_id')
                .agg(pl.col('b').sum().alias('held')).join(everyone, on=['pc11_state_id', 'pc11_district_id'])
                .with_columns((pl.col('held') / pl.col('everyone')).alias('coverage')))
        part = []
        for y in years:
            part.append(counts[y].join(keep, on='shrid2').group_by('pc11_state_id', 'pc11_district_id')
                        .agg([pl.col(f'emp_shric_{i}').sum().alias(f'i{i}') for i in INDUSTRIES])
                        .with_columns(pl.lit(int(y)).alias('year'), pl.lit(panel).alias('panel')))
        t = pl.concat(part).with_columns(pl.sum_horizontal([f'i{i}' for i in INDUSTRIES]).alias('manufacturing'))
        first = t.filter((pl.col('year') == int(years[0])) & (pl.col('manufacturing') >= 1000)).select('pc11_state_id', 'pc11_district_id')
        fit = held.filter((pl.col('coverage') >= least) & (pl.col('coverage') < most)).join(first, on=['pc11_state_id', 'pc11_district_id'])
        t = t.join(fit.select('pc11_state_id', 'pc11_district_id', 'coverage'), on=['pc11_state_id', 'pc11_district_id'])
        rows.append(t)
        kept = t.group_by('year').agg(pl.col('manufacturing').sum()).sort('year')
        print(panel, keep.height, 'places,', fit.height, 'districts of', everyone.height)
        for y, m in kept.iter_rows():
            total = counts[str(y)].select(pl.sum_horizontal([f'emp_shric_{i}' for i in INDUSTRIES]).sum()).item()
            print(f'  {y}: {m:12,.0f} manufacturing workers, {m / total:.0%} of all in the files')

    names = (pl.read_csv(f'{folder}/shrid-keys/shrid_loc_names.csv', columns=['shrid2', 'state_name', 'district_name'], **text)
             .join(where, on='shrid2').group_by('pc11_state_id', 'pc11_district_id', 'state_name', 'district_name').len()
             .sort('len', descending=True).unique(['pc11_state_id', 'pc11_district_id'], keep='first', maintain_order=True))
    t = (pl.concat(rows).join(names, on=['pc11_state_id', 'pc11_district_id'], how='left')
         .select('panel', 'pc11_state_id', 'pc11_district_id', pl.col('state_name').alias('state'), pl.col('district_name').alias('district'),
                 'year', pl.col('coverage').round(3), *[pl.col(f'i{i}').round(0).cast(pl.Int64) for i in INDUSTRIES])
         .sort('panel', 'pc11_state_id', 'pc11_district_id', 'year'))
    t.write_csv(f'{out}/districts.csv')
    print('districts.csv', t.shape)

    v = (pl.read_csv(f'{folder}/viirs/viirs_annual_pc11dist.csv', **text).filter(pl.col('category') == 'average-masked')
         .select(pl.col('pc11_state_id').str.zfill(2), pl.col('pc11_district_id').str.zfill(3), pl.lit('y').add(pl.col('year')).alias('year'),
                 pl.col('viirs_annual_sum').cast(pl.Float64).round(0).alias('light'))
         .pivot('year', index=['pc11_state_id', 'pc11_district_id'], values='light'))
    v = (everyone.with_columns(pl.col('everyone').round(0).cast(pl.Int64)).rename({'everyone': 'people'})
         .join(v, on=['pc11_state_id', 'pc11_district_id']).sort('pc11_state_id', 'pc11_district_id'))
    v.write_csv(f'{out}/lights.csv')
    print('lights.csv', v.shape, v.columns)

if __name__ == '__main__':
    main(*sys.argv[1:3])
