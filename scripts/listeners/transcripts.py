"""The approach that didn't work: score a sentence by how much of the speech model's own transcript is right.

Adds its correlation with listeners' scores to src/results.json. Same arguments as score.py.
"""
import json, os, sys
from difflib import SequenceMatcher
from multiprocessing import Pool
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
from tokenizers import Tokenizer
from score import FULL_SCALE_DB, TOKENIZER, clips, load
from sim import active_rms, level, through_ears
from train import clean


def start():
    global tok, people, write_down
    from speech import write_down
    tok, people = Tokenizer.from_file(TOKENIZER), load("metadata/listeners.json")


def right(x):
    stereo, _ = sf.read(x["file"])
    who, said, best = people[x["listener"]], clean(x["prompt"]), 0
    for e, side in enumerate("lr"):
        mono = resample_poly(stereo[:, e], 1, 2)
        db = FULL_SCALE_DB + 20 * np.log10(active_rms(mono) + 1e-9)
        got = clean(tok.decode(write_down(level(through_ears(mono, who["audiogram_cfs"], who[f"audiogram_levels_{side}"], db)))))
        best = max(best, sum(m.size for m in SequenceMatcher(None, said, got, autojunk=False).get_matching_blocks()) / len(said))
    return best, x["correctness"] / 100


if __name__ == "__main__":
    with Pool(os.cpu_count(), start) as pool:
        pairs = np.array(pool.map(right, [x for x in clips() if x["test"]], chunksize=8))
    results = json.load(open("src/results.json"))
    results["transcript_correlation"] = round(float(np.corrcoef(pairs.T)[0, 1]), 2)
    json.dump(results, open("src/results.json", "w"))
    print(results["transcript_correlation"])
