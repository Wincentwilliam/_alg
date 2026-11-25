# Context-free grammar:  S -> a S b | (empty)   generates a^n b^n
import random

def generate(max_depth=6):
    def S(depth):
        if depth >= max_depth or random.random() < 0.3:
            return ""
        return "a" + S(depth + 1) + "b"
    return S(0)

random.seed(1)
for _ in range(6):
    print(repr(generate()))