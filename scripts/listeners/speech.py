"""Moonshine tiny, the same files the web app loads, scoring a sentence we already know."""
import json
import numpy as np, onnxruntime as ort

START, END = 1, 2
opts = ort.SessionOptions()
opts.intra_op_num_threads, opts.log_severity_level = 1, 3
encoder = ort.InferenceSession("public/model/encoder.onnx", opts)
decoder = ort.InferenceSession("public/model/decoder.onnx", opts)
names = [o.name for o in decoder.get_outputs()][1:]
vocab = json.load(open("public/model/vocab.json"))


def token_scores(audio, ids):
    """Log chance the model gives each token of the sentence, having heard this audio."""
    h = encoder.run(None, {"input_values": audio.astype("float32")[None]})[0]
    past = {n.replace("present", "past_key_values"): np.zeros((0, 8, 1, 36), "float32") for n in names}
    last, out = START, []
    for i, want in enumerate([*ids, END]):
        r = decoder.run(None, {"input_ids": np.array([[last]], "int64"), "encoder_hidden_states": h, "use_cache_branch": np.array([i > 0]), **past})
        l = r[0][0, -1] - r[0][0, -1].max()
        out.append(float(l[want] - np.log(np.exp(l).sum())))
        for n, v in zip(names, r[1:]):
            if i == 0 or "decoder" in n:
                past[n.replace("present", "past_key_values")] = v
        last = want
    return out[:-1]


def word_scores(audio, ids):
    """One score per word: its least certain token."""
    words = []
    for t, s in zip(ids, token_scores(audio, ids)):
        if vocab[t].startswith("▁") or not words:
            words.append(0.0)
        words[-1] = min(words[-1], s)
    return words
