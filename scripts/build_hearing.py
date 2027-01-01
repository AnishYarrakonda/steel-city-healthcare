"""Builds src/hearing.json from CDC NHANES hearing tests (public domain).

Downloads every cycle from 1999 to 2018 that tested adults and has usable files, takes each
person's better ear at each pitch, and saves the survey-weighted median and 75th percentile
by age. Only these group figures are kept.

    pip install pandas numpy && python scripts/build_hearing.py
"""
import io, json, urllib.request
import numpy as np, pandas as pd

BASE = "https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/%s/DataFiles/%s.xpt"
CYCLES = [("1999", "AUX1", "DEMO"), ("2001", "AUX_B", "DEMO_B"), ("2003", "AUX_C", "DEMO_C"), ("2005", "AUX_D", "DEMO_D"),
          ("2009", "AUX_F", "DEMO_F"), ("2011", "AUX_G", "DEMO_G"), ("2015", "AUX_I", "DEMO_I"), ("2017", "AUX_J", "DEMO_J")]
TONES = {"500": 500, "1K1": 1000, "2K": 2000, "3K": 3000, "4K": 4000, "6K": 6000, "8K": 8000}
AGES = [("20s", 20, 29), ("30s", 30, 39), ("40s", 40, 49), ("50s", 50, 59), ("60s", 60, 69), ("70s", 70, 79), ("80+", 80, 120)]
NO_RESPONSE, MISSING, LOUDEST = 666, 888, 105

def sas(year, name):
    return pd.read_sas(io.BytesIO(urllib.request.urlopen(BASE % (year, name)).read()), format="xport")

def at(values, weights, q):
    order = np.argsort(values); v, w = values[order], weights[order]
    return float(np.interp(q, (np.cumsum(w) - w / 2) / w.sum(), v))

rows = []
for year, aux, demo in CYCLES:
    a, d = sas(year, aux), sas(year, demo)
    one = pd.DataFrame({"SEQN": a.SEQN})
    for t in TONES:
        ears = [a[f"AUXU{t}{e}"].replace(NO_RESPONSE, LOUDEST).where(lambda v: v < 200) for e in "RL"]
        one[t] = pd.concat(ears, axis=1).min(axis=1, skipna=False)
    rows.append(one.merge(d[["SEQN", "RIDAGEYR", "WTMEC2YR"]], on="SEQN"))
people = pd.concat(rows).dropna(subset=list(TONES))

groups = []
for label, lo, hi in AGES:
    g = people[people.RIDAGEYR.between(lo, hi)]
    w = g.WTMEC2YR.to_numpy()
    groups.append({"label": label, "people": len(g), **{k: [round(at(g[t].to_numpy(), w, q)) for t in TONES] for k, q in (("typical", .5), ("worse", .75))}})
json.dump({"hz": list(TONES.values()), "groups": groups}, open("src/hearing.json", "w"), indent=1)
print(sum(g["people"] for g in groups), "people")
