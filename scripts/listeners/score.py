"""Scores every word that hearing-impaired listeners were played in the Clarity CPC2 data.

Data: https://zenodo.org/records/17045970 (CC BY-SA 4.0, speech under its own licence). Unpack
the test, label and train archives into DATA. Needs tokenizers<1 and Moonshine's tokenizer.json.

    python scripts/listeners/score.py DATA TOKENIZER OUT.json [HOW_MANY_TRAINING_CLIPS]
"""
import json, os, random, sys
from multiprocessing import Pool
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
from tokenizers import Tokenizer
from sim import level, through_ears, active_rms

DATA, TOKENIZER, OUT = sys.argv[1:4]
HOW_MANY = int(sys.argv[4]) if len(sys.argv) > 4 else 3000
ROOT = f"{DATA}/clarity_CPC2_data/clarity_data"
FULL_SCALE_DB = 100  # a signal with rms 1 is 100 dB SPL, as in the challenge's own baseline
load = lambda p: json.load(open(f"{ROOT}/{p}"))


def clips():
    train = {}
    for fold in 1, 2, 3:
        for x in load(f"metadata/CEC1.train.{fold}.json"):
            x["file"] = f"{ROOT}/HA_outputs/signals/CEC1/{x['signal']}.wav"
            if os.path.exists(x["file"]):
                train.setdefault(x["signal"], {**x, "folds": [], "test": 0})["folds"].append(fold)
    test = [{**x, "file": f"{ROOT}/HA_outputs/test.{f}/CEC2/{x['signal']}.wav", "folds": [], "test": f} for f in (1, 2, 3) for x in load(f"CPC2.test_labels.{f}.json")]
    return random.Random(0).sample(sorted(train.values(), key=lambda x: x["signal"]), min(HOW_MANY, len(train))) + test


def start():
    global tok, people, word_scores
    from speech import word_scores
    tok, people = Tokenizer.from_file(TOKENIZER), load("metadata/listeners.json")


def score(x):
    stereo, _ = sf.read(x["file"])
    who, ears = people[x["listener"]], []
    ids = tok.encode(x["prompt"][0].upper() + x["prompt"][1:] + ".", add_special_tokens=False).ids
    for e, side in enumerate("lr"):
        mono = resample_poly(stereo[:, e], 1, 2)
        db = FULL_SCALE_DB + 20 * np.log10(active_rms(mono) + 1e-9)
        ears.append(word_scores(level(through_ears(mono, who["audiogram_cfs"], who[f"audiogram_levels_{side}"], db)), ids))
    return {k: x[k] for k in ("prompt", "response", "listener", "scene", "system", "folds", "test", "correctness")} | {"scores": np.max(ears, 0).tolist()}


if __name__ == "__main__":
    with Pool(os.cpu_count(), start) as pool:
        json.dump(list(pool.imap(score, clips(), chunksize=8)), open(OUT, "w"))
