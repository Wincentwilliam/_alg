# Context-sensitive grammar for a^n b^n c^n (n >= 1):
#   S -> aSBC | aBC     CB -> BC
#   aB -> ab   bB -> bb   bC -> bc   cC -> cc
# Breadth-first search over derivations; print all terminal strings up to MAX_LEN.
RULES = [("S", "aSBC"), ("S", "aBC"), ("CB", "BC"),
         ("aB", "ab"), ("bB", "bb"), ("bC", "bc"), ("cC", "cc")]
MAX_LEN = 9

seen, frontier, words = {"S"}, ["S"], set()
while frontier:
    nxt = []
    for form in frontier:
        for lhs, rhs in RULES:
            i = form.find(lhs)
            while i != -1:
                new = form[:i] + rhs + form[i + len(lhs):]
                if len(new) <= MAX_LEN and new not in seen:
                    seen.add(new)
                    nxt.append(new)
                    if new.islower():
                        words.add(new)
                i = form.find(lhs, i + 1)
    frontier = nxt

for w in sorted(words, key=len):
    print(w)