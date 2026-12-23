"""The Forge model written a second time, straight from the data files.

Nothing here is shared with the TypeScript engine, so agreement between the two is evidence that
both match the maths in docs/PAPER.md rather than each other's bugs.
"""

import csv
import json
import re
from pathlib import Path

import numpy as np
from scipy.special import gammaln

DATA = Path(__file__).resolve().parent.parent / "data"
LETTER = {"core": 1.5, "common": 0.6, "some": 0.22, "rare": 0.07}
UNLISTED, B = 0.004, 2.0
CLUSTER, EVERYWHERE = 100, {"general": 40, "rebuild": 10}
SEARCH = 0.05
RUPEES = 87


def table(name):
    with open(DATA / name, encoding="utf8", newline="") as f:
        return list(csv.DictReader(f, delimiter="\t", quoting=csv.QUOTE_NONE))


def split(s, sep=","):
    return [x.strip() for x in s.split(sep) if x.strip()]


CAPS = table("capabilities.tsv")
IDS = [c["id"] for c in CAPS]
INDEX = {c: i for i, c in enumerate(IDS)}
TYPES = {t["id"]: {c: l for l in LETTER for c in split(t[l])} for t in table("shoptypes.tsv")}
CLUSTERS = table("clusters.tsv")
DISTRICTS = {d["id"]: d for d in table("districts.tsv")}
TRADE = json.loads((DATA / "trade.json").read_text())["imports"]


def rate_table():
    """a-parameter of every (type, capability) pair."""
    return {t: np.array([LETTER[has[c]] if c in has else UNLISTED for c in IDS]) for t, has in TYPES.items()}


RATES = rate_table()


def shops(district, drop=None, listed_only=False):
    """Workshop counts by type. `drop` hides one type; `listed_only` ignores everything but the government list."""
    out = {}
    if not listed_only:
        for item in split(district["counts"]):
            t, n = item.split("=")
            out[t] = ("counted", int(n))
    for t, n in EVERYWHERE.items():
        if t not in out:
            out[t] = ("base", n)
    listed = [c["shop_type"] for c in CLUSTERS if c["shop_type"] and district["id"] in split(c["forge_districts"])]
    for t in listed + ([] if listed_only else split(district["added"])):
        if t == drop:
            continue
        kind, n = out.get(t, ("listed", 0))
        out[t] = (kind, n if kind == "counted" else n + CLUSTER)
    return {t: n for t, (_, n) in out.items()}


def belief(counts):
    log_none = np.zeros(len(IDS))
    for t, n in counts.items():
        a = RATES[t]
        log_none += gammaln(B + n) + gammaln(a + B) - gammaln(B) - gammaln(a + B + n)
    return -np.expm1(log_none)


def products():
    out = []
    for path in sorted((DATA / "products").glob("*.forge")):
        text = path.read_text(encoding="utf8")
        steps = []
        for line in text.splitlines():
            if line.startswith("part "):
                steps += line.split(":", 1)[1].split(">")
            elif line.startswith(("test:", "ship:")):
                steps += line.split(":", 1)[1].split(",")
        units, price, va, jobs = map(int, re.search(r"line: (\d+) a year at Rs (\d+), value added (\d+)%, (\d+) jobs", text).groups())
        hs = re.search(r"trade: (\d{6})", text)[1]
        latest = TRADE[hs][max(y for y in TRADE[hs] if y.isdigit())]
        output = units * price / 1e5
        out.append(dict(
            id=path.stem, needs=[[INDEX[x.strip()] for x in s.split("|")] for s in steps],
            value=output * va / 100, jobs=jobs, imports=min(output, latest["china"] * RUPEES / 1e5),
        ))
    return out


PRODUCTS = products()


class Problem:
    def __init__(self, q, goal):
        n = len(IDS)
        num = lambda s: float(s) if s else np.inf
        self.q = q
        self.price = np.array([min(num(c["buy_lakh"]), num(c["borrow_lakh"])) for c in CAPS])
        self.saving = np.maximum(0, self.price - np.array([num(c["build_lakh"]) for c in CAPS]))
        self.tools = [[INDEX[j] for j in split(c["build_needs"])] for c in CAPS]
        self.req, self.worth = np.zeros((len(PRODUCTS), n), bool), np.zeros(len(PRODUCTS))
        for i, p in enumerate(PRODUCTS):
            self.worth[i] = p[goal]
            for alternatives in p["needs"]:
                self.req[i, min(alternatives, key=lambda k: (1 - q[k]) * self.price[k])] = True

    def value(self, s):
        return float(self.worth @ np.where(self.req & ~s, self.q, 1.0).prod(axis=1))

    def cost(self, s):
        have = np.where(s, 1.0, self.q)
        total = 0.0
        for k in np.flatnonzero(s):
            tools = np.prod(have[self.tools[k]]) if self.saving[k] > 0 else 0.0
            total += SEARCH + (1 - self.q[k]) * (self.price[k] - self.saving[k] * tools)
        return total

    def marginals(self, order, rate):
        """F = rate * cost - value along a chain, by differencing whole evaluations."""
        s = np.zeros(len(self.q), bool)
        prev, start = None, -self.value(s)
        out = np.empty(len(order))
        prev = start
        for i, k in enumerate(order):
            s[k] = True
            f = rate * self.cost(s) - self.value(s)
            out[i], prev = f - prev, f
        return start, out
