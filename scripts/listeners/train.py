"""Fits the word model and tests it on listeners' own typed answers.

Three numbers go in for each word: how sure the speech model was of that word, how sure it was of
the sentence, and where the word sits. Out comes the chance a listener typed it correctly.
Follows the challenge's split: each test fold is predicted by a model that never saw its
listeners or its hearing aid systems.

    python scripts/listeners/train.py scores.json
"""
import json, re, sys
from difflib import SequenceMatcher
import numpy as np, torch

clean = lambda s: re.sub(r"[^a-z0-9' ]", "", s.lower()).split()


def rows(x):
    said, typed, s = clean(x["prompt"]), clean(x["response"]), x["scores"]
    if len(said) != len(s):
        return None
    hit = np.zeros(len(said))
    for m in SequenceMatcher(None, said, typed, autojunk=False).get_matching_blocks():
        hit[m.a : m.a + m.size] = 1
    mean = np.mean(s)
    return np.array([[np.log1p(-w), mean, i / len(s)] for i, w in enumerate(s)]), hit


def fit(items):
    X = torch.tensor(np.concatenate([a for a, _ in items]), dtype=torch.float64)
    y = torch.tensor(np.concatenate([b for _, b in items]), dtype=torch.float64)
    weights = torch.zeros(4, dtype=torch.float64, requires_grad=True)
    opt = torch.optim.LBFGS([weights], max_iter=200, line_search_fn="strong_wolfe")

    def loss():
        opt.zero_grad()
        l = torch.nn.functional.binary_cross_entropy_with_logits(X @ weights[1:] + weights[0], y)
        l.backward()
        return l

    opt.step(loss)
    return weights.detach().numpy()


predict = lambda w, X: 1 / (1 + np.exp(-(X @ w[1:] + w[0])))


def main():
    data = json.load(open(sys.argv[1]))
    pairs = [(x, r) for x in data if (r := rows(x))]
    train, test = [p for p in pairs if not p[0]["test"]], [p for p in pairs if p[0]["test"]]
    print(len(data), "answers,", len(data) - len(pairs), "dropped because words didn't line up")

    guess, truth, P, Y = [], [], [], []
    for fold in 1, 2, 3:
        inside = [p for p in train if fold in p[0]["folds"]]
        held = [p for p in test if p[0]["test"] == fold]
        seen = {p[0]["listener"] for p in inside} & {p[0]["listener"] for p in held}, {p[0]["system"] for p in inside} & {p[0]["system"] for p in held}
        w = fit([r for _, r in inside])
        print("fold", fold, len(inside), "train", len(held), "test, shared listeners and systems", seen, w.round(3))
        for x, (X, y) in held:
            p = predict(w, X)
            guess.append(p.mean()); truth.append(x["correctness"] / 100); P.append(p); Y.append(y)
    guess, truth = np.array(guess), np.array(truth)
    p, y = np.concatenate(P), np.concatenate(Y)
    rank = p.argsort().argsort() + 1.0
    auc = (rank[y == 1].sum() - y.sum() * (y.sum() + 1) / 2) / (y.sum() * (1 - y).sum())
    wins = ties = total = 0
    for a, b in zip(P, Y):
        d = a[b == 1][:, None] - a[b == 0][None]
        wins += (d > 0).sum() + .5 * (d == 0).sum(); total += d.size
    order = np.array_split(guess.argsort(), 10)
    result = dict(
        sentences=len(test), listeners=len({x["listener"] for x, _ in test}), words=len(y), training=len(train),
        correlation=round(float(np.corrcoef(guess, truth)[0, 1]), 2), rmse=round(float(np.sqrt(((guess - truth) ** 2).mean()) * 100), 1),
        word_auc=round(float(auc), 2), within_sentence=round(float(wins / total), 2),
        bins=[[round(float(guess[b].mean()), 3), round(float(truth[b].mean()), 3), len(b)] for b in order])
    print(json.dumps(result))
    worst = sorted(zip(guess - truth, test), key=lambda v: -abs(v[0]))[:12]
    for d, (x, _) in worst:
        print(round(float(d), 2), "|", x["prompt"], "|", x["response"])
    w = fit([r for _, r in pairs])
    json.dump(dict(zip(("bias", "score", "sentence", "position"), [round(float(v), 4) for v in w])), open("src/wordmodel.json", "w"))
    json.dump(json.load(open("src/results.json")) | result, open("src/results.json", "w"))
    print(open("src/wordmodel.json").read())


if __name__ == "__main__":
    main()
