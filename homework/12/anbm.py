# Accepts strings that start with a's followed by b's: a+ b*  (e.g. a, aab, abbb).
# Once a 'b' has been seen, another 'a' is rejected.
from fsm import run_dfa

T = {("start", "a"): "A", ("A", "a"): "A", ("A", "b"): "B", ("B", "b"): "B"}
for s in ["a", "aab", "abbb", "", "b", "aba", "abab"]:
    print(f"{s!r:8} -> {run_dfa(T, 'start', {'A', 'B'}, s)}")