"""Recompute the engine's answers with different methods and compare.

    node research/export.ts > /tmp/engine.json
    python research/verify.py /tmp/engine.json

  beliefs    closed form here vs closed form there, and numerical integration for a sample
  ladders    Kelley cutting planes on the Lovasz extension (HiGHS LPs) vs minimum-norm point
  clearing   linear programme vs minimum-cost flow
  coupons    importance sampling vs grid posterior
"""

import json
import sys

import numpy as np
from scipy.integrate import quad
from scipy.optimize import linprog
from scipy.sparse import coo_matrix
from scipy.stats import beta, norm

import model as M

engine = json.load(open(sys.argv[1]))
failed = 0


def report(name, worst, limit, note=""):
    global failed
    ok = worst <= limit
    failed += not ok
    print(f"{'ok  ' if ok else 'FAIL'} {name:<46} worst difference {worst:.2e} (limit {limit:.0e}) {note}")


# ------------------------------------------------------------------ beliefs
worst = 0.0
for d, row in M.DISTRICTS.items():
    worst = max(worst, np.abs(M.belief(M.shops(row)) - np.array(engine["beliefs"][d])).max())
report("beliefs, all districts", worst, 1e-9)

worst = 0.0
for a, n in [(1.5, 40), (0.6, 100), (0.22, 100), (0.07, 1000)]:
    exact, _ = quad(lambda u: (1 - beta.ppf(u, a, M.B)) ** n, 0, 1, limit=400)
    closed = 1 - np.exp(M.gammaln(M.B + n) + M.gammaln(a + M.B) - M.gammaln(M.B) - M.gammaln(a + M.B + n))
    worst = max(worst, abs(1 - exact - closed))
report("closed form vs numerical integration", worst, 1e-5)


# ------------------------------------------------------------------ ladders
def kelley(problem, rate, tol=1e-6):
    """Minimise rate*cost - value exactly, as a sequence of linear programmes."""
    n = len(problem.q)
    x, cuts, upper = np.full(n, 0.5), [], np.inf
    best = None
    for _ in range(3000):
        order = np.argsort(-x, kind="stable")
        base, m = problem.marginals(order, rate)
        prefix = np.concatenate([[0], np.cumsum(m)])
        i = int(prefix.argmin())
        if prefix[i] < upper - 1e-12:
            upper, best = prefix[i], order[:i].copy()
        w = np.empty(n)
        w[order] = m
        cuts.append(w)
        A = np.hstack([np.array(cuts), -np.ones((len(cuts), 1))])
        r = linprog(np.r_[np.zeros(n), 1], A_ub=A, b_ub=np.zeros(len(cuts)), bounds=[(0, 1)] * n + [(None, None)], method="highs")
        if upper - r.fun <= tol * (1 + abs(base)):
            return base + upper, set(best), len(cuts)
        # Step part of the way: plain cutting planes zigzag badly in 64 dimensions.
        x = 0.7 * r.x[:n] + 0.3 * (np.isin(np.arange(n), best) if best is not None else x)
    raise RuntimeError("cutting planes did not converge")


worst_set, worst_opt, cuts, checked = 0.0, 0.0, 0, 0
quick = "--quick" in sys.argv
for lad in engine["ladders"]:
    P = M.Problem(M.belief(M.shops(M.DISTRICTS[lad["id"]])), lad["goal"])
    for r in lad["rungs"]:
        s = np.isin(M.IDS, r["set"])
        worst_set = max(worst_set, abs(P.value(s) - r["value"]) / (1 + r["value"]), abs(P.cost(s) - r["cost"]) / (1 + r["cost"]))
    if lad["goal"] != "value" or (quick and lad["id"] != "howrah"):
        continue
    rungs = lad["rungs"]
    picks = range(1, len(rungs) - 1) if len(rungs) < 6 else np.unique(np.linspace(1, len(rungs) - 2, 5).astype(int))
    for i in picks:
        # Halfway between two slopes exactly one rung is optimal. Ask the other solver which.
        rate = (rungs[i]["rate"] + rungs[i + 1]["rate"]) / 2
        f, _, c = kelley(P, rate)
        claimed = rate * rungs[i]["cost"] - rungs[i]["value"]
        worst_opt = max(worst_opt, abs(f - claimed) / (1 + abs(claimed)))
        cuts, checked = max(cuts, c), checked + 1
report("value and cost of every rung", worst_set, 1e-9, f"{sum(len(l['rungs']) for l in engine['ladders'])} rungs")
report("rungs are optimal (cutting planes, HiGHS)", worst_opt, 1e-5, f"{checked} solves, up to {cuts} cuts")

# ------------------------------------------------------------------ clearing
worst = 0.0
for case in engine["clearing"]:
    ds = case["debts"]
    names = {n: i for i, n in enumerate(sorted({d["from"] for d in ds} | {d["to"] for d in ds}))}
    m = len(ds)
    rows = [names[d["from"]] for d in ds] + [names[d["to"]] for d in ds]
    A = coo_matrix((np.r_[np.ones(m), -np.ones(m)], (rows, np.r_[np.arange(m), np.arange(m)])), shape=(len(names), m)).tocsr()
    r = linprog(-np.ones(m), A_eq=A, b_eq=np.zeros(len(names)), bounds=[(0, d["amount"]) for d in ds], method="highs")
    worst = max(worst, abs(-r.fun - (case["before"] - case["after"])) / case["before"])
report("debt cancelled (linear programme)", worst, 1e-6, f"{len(engine['clearing'])} networks, up to {max(len(c['debts']) for c in engine['clearing'])} debts")

# ------------------------------------------------------------------ coupons
rng = np.random.default_rng(7)
WIDTH = {6: 10, 7: 16, 8: 25, 9: 40, 10: 64, 11: 100, 12: 160}
worst = 0.0
for case in engine["coupons"]:
    size = np.array([r["size"] for r in case["readings"]])
    i = 0.45 * np.cbrt(size) + 0.001 * size
    y = (np.array([r["got"] for r in case["readings"]]) - size) * 1000 / i
    noise = 4 / i
    mu = rng.normal(0, 20, 600_000)
    sigma = 0.4 * 150 ** rng.random(600_000)
    keep = np.abs(mu - y.mean()) < 8 * (y.std() + 1) / np.sqrt(len(y)) + 2
    mu, sigma = mu[keep], sigma[keep]
    logw = np.zeros(len(mu))
    for yi, ni in zip(y, noise):
        logw += norm.logpdf(yi, mu, np.hypot(sigma, ni))
    w = np.exp(logw - logw.max())
    w /= w.sum()
    for g in case["verdict"]["grades"]:
        h = WIDTH[g["grade"]] / 2
        good = norm.cdf((h - mu) / sigma) - norm.cdf((-h - mu) / sigma)
        worst = max(worst, abs(w @ good - g["expected"]))
report("coupon yields (importance sampling)", worst, 0.02)

sys.exit(failed)
