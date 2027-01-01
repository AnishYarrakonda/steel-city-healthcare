"""Writes down what the speech model hears in each test clip, five times per ear, as the app does.

    python scripts/listeners/transcripts.py DATA TOKENIZER OUT.json 0
    node scripts/listeners/flags.mjs OUT.json
"""
import json, os
from multiprocessing import Pool
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
from tokenizers import Tokenizer
from score import FULL_SCALE_DB, OUT, TOKENIZER, clips, load
from sim import active_rms, level, through_ears

DELAYS = 0, 80, 160, 240, 320  # the same as in src/speech.worker.ts


def start():
    global tok, people, decode
    from speech import decode
    tok, people = Tokenizer.from_file(TOKENIZER), load("metadata/listeners.json")


def read(x):
    stereo, _ = sf.read(x["file"])
    who, runs = people[x["listener"]], []
    for e, side in enumerate("lr"):
        mono = resample_poly(stereo[:, e], 1, 2)
        db = FULL_SCALE_DB + 20 * np.log10(active_rms(mono) + 1e-9)
        heard = level(through_ears(mono, who["audiogram_cfs"], who[f"audiogram_levels_{side}"], db))
        runs += [[side, n, tok.decode(decode(np.concatenate([np.zeros(n), heard]))[0])] for n in DELAYS]
    return {k: x[k] for k in ("prompt", "response", "correctness")} | {"runs": runs}


if __name__ == "__main__":
    with Pool(os.cpu_count(), start) as pool:
        json.dump(list(pool.imap(read, [x for x in clips() if x["test"]], chunksize=4)), open(OUT, "w"))
