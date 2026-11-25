# A Turing machine simulator, with a machine that decides a^n b^n c^n.
# Strategy: cross out one a (X), one b (Y), one c (Z), return to the left, repeat.
# Accept if everything is crossed out and nothing is left over.

BLANK = "_"

def run(rules, start, accept, text, max_steps=10000):
    tape = dict(enumerate(text))
    pos, state = 0, start
    for _ in range(max_steps):
        if state == accept:
            return True
        key = (state, tape.get(pos, BLANK))
        if key not in rules:
            return False                     # no rule = reject
        state, write, move = rules[key]
        tape[pos] = write
        pos += 1 if move == "R" else -1
    return False

R = {}
# q0: find the next uncrossed 'a'
R[("q0", "a")] = ("q1", "X", "R")
R[("q0", "Y")] = ("q4", "Y", "R")            # no a's left: verify the rest
# q1: move right to the first 'b'
for c in "aY": R[("q1", c)] = ("q1", c, "R")
R[("q1", "b")] = ("q2", "Y", "R")
# q2: move right to the first 'c'
for c in "bZ": R[("q2", c)] = ("q2", c, "R")
R[("q2", "c")] = ("q3", "Z", "L")
# q3: go back left to X, then step right
for c in "abYZ": R[("q3", c)] = ("q3", c, "L")
R[("q3", "X")] = ("q0", "X", "R")
# q4: only Y and Z may remain
for c in "YZ": R[("q4", c)] = ("q4", c, "R")
R[("q4", BLANK)] = ("accept", BLANK, "R")

if __name__ == "__main__":
    for s in ["abc", "aabbcc", "aaabbbccc", "", "aabbc", "abcabc", "acb", "aabbbcc"]:
        print(f"{s!r:12} -> {run(R, 'q0', 'accept', s)}")