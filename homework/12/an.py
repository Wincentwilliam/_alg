# Accepts a* : any number of a's (including none).
from fsm import run_dfa

T = {("q0", "a"): "q0"}
for s in ["", "a", "aaaa", "ab", "b"]:
    print(f"{s!r:8} -> {run_dfa(T, 'q0', {'q0'}, s)}")