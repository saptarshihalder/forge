"""Can the model find an industry it has been told nothing about?

Take every engineering cluster on the government list. Hide one label (say, that Aligarh makes
locks). From the district's other labels alone, score how ready it looks for the products that
label stands for, and compare it with districts that genuinely lack the label. If hidden clusters
outrank the rest, the capabilities next door really do carry information about what a place can
make.

Only the government list is used. Types added by hand are ignored, so nothing leaks in.

    python research/holdout.py
"""

import numpy as np

import model as M

# What each kind of cluster makes, chosen before looking at any result.
MAKES = {
    "pumps": ["pump-mono", "motor", "hand-pump"], "cycle": ["bicycle", "sewing"], "locks": ["lock"],
    "handtools": ["spanner", "vise"], "appliance": ["fan", "mixer"], "machinetools": ["lathe", "vise"],
    "agri": ["seed-drill", "weeder", "chaff-cutter"], "auto": ["brake-disc", "jack"], "toys": ["toy-car"],
    "foundry": ["manhole", "gate-valve"], "castforge": ["manhole", "spanner"], "forging": ["spanner"],
    "fab": ["hospital-bed", "blower"], "electrical": ["motor", "transformer"], "electronics": ["ev-charger", "street-light"],
    "utensils": ["cooker", "stove"], "engg": ["blower", "compressor"], "plastics": ["drip-kit", "toy-car"],
}

districts = [d for d in M.DISTRICTS.values() if any(d["id"] in M.split(c["forge_districts"]) for c in M.CLUSTERS if c["shop_type"])]
labels = {d["id"]: set(M.shops(d, listed_only=True)) - set(M.EVERYWHERE) for d in districts}
pid = {p["id"]: i for i, p in enumerate(M.PRODUCTS)}
jobs = {p["id"]: p for p in M.PRODUCTS}


def readiness(counts, products):
    """Mean log-chance over the products, taking the likeliest alternative at each step."""
    q = np.log(M.belief(counts))
    return np.mean([sum(max(q[a] for a in step) for step in {tuple(s) for s in jobs[p]["needs"]}) for p in products])


full = {(d["id"], t): readiness(M.shops(d, listed_only=True), ps) for d in districts for t, ps in MAKES.items()}

# A rival that knows only which cluster types tend to appear together.
types = sorted({t for s in labels.values() for t in s})
Y = np.array([[t in labels[d["id"]] for t in types] for d in districts], float)


def rival(row, t):
    """Item-item collaborative filter: average similarity between t and the labels still visible."""
    j = types.index(t)
    others = Y.copy()
    others[row] = 0
    sim = others.T @ others[:, j] / (np.linalg.norm(others, axis=0) * np.linalg.norm(others[:, j]) + 1e-9)
    seen = Y[row].copy()
    seen[j] = 0
    return float(seen @ sim)


cases = []
for row, d in enumerate(districts):
    for t in sorted(labels[d["id"]] & set(MAKES)):
        rest = len(labels[d["id"]]) - 1
        negatives = [e for e in districts if t not in labels[e["id"]]]
        auc = lambda score, others: np.mean([(score > o) + 0.5 * (abs(score - o) < 1e-12) for o in others])
        cases.append(dict(
            d=d["id"], t=t, rest=rest,
            model=auc(readiness(M.shops(d, drop=t, listed_only=True), MAKES[t]), [full[e["id"], t] for e in negatives]),
            size=auc(rest, [len(labels[e["id"]]) for e in negatives]),
            rival=auc(rival(row, t), [rival(districts.index(e), t) for e in negatives]),
        ))

rng = np.random.default_rng(1)


def summary(cs, key):
    x = np.array([c[key] for c in cs])
    place = {}
    for i, c in enumerate(cs):
        place.setdefault(c["d"], []).append(i)
    groups = list(place.values())  # resample whole districts, since labels in one place are not independent
    boot = [x[np.concatenate([groups[g] for g in rng.integers(len(groups), size=len(groups))])].mean() for _ in range(4000)]
    return f"{x.mean():.3f}  [{np.quantile(boot, .025):.3f}, {np.quantile(boot, .975):.3f}]"


for title, cs in [("all hidden labels", cases), ("districts with at least one other label", [c for c in cases if c["rest"] > 0]), ("districts with nothing else listed", [c for c in cases if c["rest"] == 0])]:
    print(f"\n{title}: {len(cs)} cases. AUC, 0.5 is guessing [95% interval, districts resampled]")
    for key, name in [("model", "Forge"), ("size", "count of other labels"), ("rival", "types seen together")]:
        print(f"  {name:<24} {summary(cs, key)}")

both = [c for c in cases if c["rest"] > 0]
diff = np.array([c["model"] - c["size"] for c in both])
print(f"\nForge minus label count, same cases: {diff.mean():+.3f}, better in {np.mean(diff > 0):.0%}, worse in {np.mean(diff < 0):.0%}")
# Bigger hubs have more of everything, which is all that counting measures. This second test was
# added after the first came out level: compare only districts with the same number of labels.
matched = []
for c in both:
    t, peers = c["t"], [e for e in districts if c["t"] not in labels[e["id"]] and len(labels[e["id"]]) == c["rest"]]
    if len(peers) < 5:
        continue
    row = next(i for i, d in enumerate(districts) if d["id"] == c["d"])
    auc = lambda score, others: np.mean([(score > o) + 0.5 * (abs(score - o) < 1e-12) for o in others])
    matched.append(dict(
        d=c["d"], t=t,
        model=auc(readiness(M.shops(districts[row], drop=t, listed_only=True), MAKES[t]), [full[e["id"], t] for e in peers]),
        rival=auc(rival(row, t), [rival(districts.index(e), t) for e in peers]),
    ))
print(f"\nSame number of labels on both sides: {len(matched)} cases. Counting scores 0.5 by construction.")
for key, name in [("model", "Forge"), ("rival", "types seen together")]:
    print(f"  {name:<24} {summary(matched, key)}")

print("\nBy type (cases with other labels):")
for t in MAKES:
    cs = [c for c in both if c["t"] == t]
    if len(cs) >= 3:
        print(f"  {t:<13} n={len(cs):<3} Forge {np.mean([c['model'] for c in cs]):.2f}   count {np.mean([c['size'] for c in cs]):.2f}")
