# A small context-free grammar that generates simple English sentences.
import random

GRAMMAR = {
    "S":   [["NP", "VP"]],
    "NP":  [["Det", "N"], ["Det", "Adj", "N"]],
    "VP":  [["V", "NP"], ["V"]],
    "Det": [["the"], ["a"]],
    "Adj": [["small"], ["happy"], ["clever"]],
    "N":   [["cat"], ["student"], ["robot"], ["program"]],
    "V":   [["sees"], ["likes"], ["runs"], ["writes"]],
}

def expand(symbol):
    if symbol not in GRAMMAR:          # terminal word
        return [symbol]
    out = []
    for s in random.choice(GRAMMAR[symbol]):
        out += expand(s)
    return out

random.seed(3)
for _ in range(6):
    print(" ".join(expand("S")).capitalize() + ".")