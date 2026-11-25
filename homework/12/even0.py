# Accepts binary strings that contain an even number of 0s.
# The machine only remembers "even so far" or "odd so far".
from fsm import run_dfa

T = {("even", "0"): "odd",  ("even", "1"): "even",
     ("odd",  "0"): "even", ("odd",  "1"): "odd"}
for s in ["", "1", "0", "00", "1010", "1011", "000"]:
    print(f"{s!r:8} -> {run_dfa(T, 'even', {'even'}, s)}")