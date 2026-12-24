"""Check the simulator's fit and ranges with scipy instead of the engine's own arithmetic.

usage: python years.py
"""
import csv, json, pathlib
import numpy as np
from scipy import optimize, stats

here = pathlib.Path(__file__).resolve().parent.parent / 'data/history'
size = {}
for r in csv.DictReader(open(here / 'districts.csv')):
    size.setdefault((r['panel'], int(r['year'])), {})[r['pc11_state_id'], r['pc11_district_id']] = sum(int(v) for k, v in r.items() if k[0] == 'i')
site, test = (json.load(open(here / f)) for f in ('site.json', 'test.json'))

def grew(panel, a, b):
    x, y = size[panel, a], size[panel, b]
    return np.log([y[d] / x[d] for d in x]), np.log(np.mean(list(y.values())) / np.mean(list(x.values())))

def fit(spans):
    left, gap, years = [], 0, 0
    for p, a, b in spans:
        g, nation = grew(p, a, b)
        left.append((g - g.mean()) / np.sqrt(b - a)); gap += len(g) * (g.mean() - nation); years += len(g) * (b - a)
    e = np.concatenate(left)
    best = max(((v, optimize.minimize_scalar(lambda s: -stats.t.logpdf(e, v, scale=s).sum(), bounds=(.01, 1), method='bounded', options={'xatol': 1e-8})) for v in range(3, 31)), key=lambda q: -q[1].fun)
    return {'luck': best[1].x, 'tail': best[0], 'gap': gap / years}

ok = True
def check(name, mine, theirs, by):
    global ok
    good = abs(mine - theirs) <= by; ok &= good
    print(f'{"ok  " if good else "FAIL"} {name}: {mine:.5f} here, {theirs:.5f} in the engine')

for name, spans in (('rules', [('long', 1990, 1998), ('short', 1998, 2005), ('short', 2005, 2013)]), ('replay', [('long', 1990, 1998)])):
    for k, v in fit(spans).items(): check(f'{name} {k}', v, site[name][k], 1e-4)
r, nation = site['replay'], grew('short', 1998, 2013)[1] / 15
check('growth of the country', nation, site['nation'], 1e-5)
half = r['luck'] * np.sqrt(15) * stats.t.ppf(.9, r['tail']); held = sum((abs(grew(p, 1998, 2013)[0] - 15 * (site['nation'] + r['gap'])) <= half).sum() for p in ('short', 'spare'))
check('districts inside their range', held, site['held'], 0)
g, national = grew('spare', 1998, 2013); x = np.array(list(size['spare', 1998].values()))
shift = np.log(np.sum(list(size['spare', 2013].values())) / x.sum()); check('error of saying the same for all, fresh districts', np.sqrt(np.mean((shift - g) ** 2)), test['fresh']['error']['same'], 6e-4)
raise SystemExit(0 if ok else 1)
