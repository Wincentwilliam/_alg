# Week 12: theory of computation, one small runnable demo per idea from class.
#
#   1. finite state machines (DFA)      and why they cannot count
#   2. formal grammars                  context-free (with a pushdown automaton) and context-sensitive
#   3. Turing machine                   a^n b^n c^n, and "a machine description is data"
#   4. the halting problem              the diagonal argument, played out in code
#   5. lambda calculus ideas            closures and the Y combinator
#   6. stored program (von Neumann)     a program that writes a program
#
# Pure Python, nothing to install. Random choices use fixed seeds, so the
# output is identical on every run.

import itertools
import random
import re
import sys

try:
    sys.stdout.reconfigure(encoding='utf-8')
except Exception:
    pass

CHECKS = []


def check(name, ok):
    CHECKS.append((name, bool(ok)))


def title(text):
    print('\n' + '=' * 78)
    print(text)
    print('=' * 78)


def strings(alphabet, max_len):
    """Every string over the alphabet with length 0..max_len."""
    for n in range(max_len + 1):
        for chars in itertools.product(alphabet, repeat=n):
            yield ''.join(chars)


# ============================================================ 1. finite state machines
class DFA:
    """A deterministic finite automaton: states, a start state, accepting states, transitions."""

    def __init__(self, start, accepting, delta):
        self.start, self.accepting, self.delta = start, set(accepting), delta
        self.states = {start} | {s for s, _ in delta} | set(delta.values())

    def path(self, word):
        states = [self.start]
        for ch in word:
            states.append(self.delta[(states[-1], ch)])
        return states

    def accepts(self, word):
        return self.path(word)[-1] in self.accepting

    def trace(self, word):
        p = self.path(word)
        steps = ''.join(f' --{ch}--> {s}' for ch, s in zip(word, p[1:]))
        return f'{p[0]}{steps}   => {"accept" if p[-1] in self.accepting else "reject"}'


# a*  : any number of a's, nothing else
A_STAR = DFA('ok', {'ok'}, {('ok', 'a'): 'ok', ('ok', 'b'): 'dead',
                            ('dead', 'a'): 'dead', ('dead', 'b'): 'dead'})
# binary strings with an even number of 0s: the machine only remembers "even or odd so far"
EVEN_ZEROS = DFA('even', {'even'}, {('even', '0'): 'odd', ('even', '1'): 'even',
                                    ('odd', '0'): 'even', ('odd', '1'): 'odd'})
# a*b* : some a's followed by some b's
A_THEN_B = DFA('A', {'A', 'B'}, {('A', 'a'): 'A', ('A', 'b'): 'B',
                                 ('B', 'b'): 'B', ('B', 'a'): 'dead',
                                 ('dead', 'a'): 'dead', ('dead', 'b'): 'dead'})


def pigeonhole_witness(dfa, letter='a'):
    """After reading a^0, a^1, a^2, ... a DFA with k states must repeat a state by a^k."""
    seen, state = {}, dfa.start
    for i in range(len(dfa.states) + 2):
        if state in seen:
            return seen[state], i
        seen[state] = i
        state = dfa.delta[(state, letter)]


def random_dfa(k, rng):
    delta = {(s, c): rng.randrange(k) for s in range(k) for c in 'ab'}
    return DFA(0, {s for s in range(k) if rng.random() < 0.5}, delta)


def demo_fsm():
    title('1. FINITE STATE MACHINES')
    machines = [
        ('a*', A_STAR, 'a*', 'ab', ['aaa', 'aab']),
        ('even number of 0s', EVEN_ZEROS, '(1|01*0)*', '01', ['1001', '10']),
        ('a*b*', A_THEN_B, 'a*b*', 'ab', ['aaabb', 'aba']),
    ]
    for name, dfa, regex, alphabet, samples in machines:
        print(f'\n  {name}')
        for s in samples:
            print(f'    {s!r:>8}: {dfa.trace(s)}')
        total = agree = 0
        for s in strings(alphabet, 10):
            total += 1
            agree += dfa.accepts(s) == bool(re.fullmatch(regex, s))
        print(f'    checked against the regular expression {regex!r} on all {total:,} strings '
              f'of length <= 10: {agree:,} agree')
        check(f'DFA "{name}" equals its regular expression', agree == total)

    print('\n  Why a finite machine cannot count (the language a^n b^n, same number of a\'s and b\'s, n >= 0):')
    print('  A machine with k states is in some state after reading a, aa, aaa, ... Among a^0..a^k two')
    print('  prefixes a^i and a^j (i < j) must leave it in the SAME state. Then it cannot tell')
    print('  a^i b^i (must accept) from a^j b^i (must reject): both end in the same state.')
    print(f'\n  {"machine":<22}{"states":>7}{"i":>4}{"j":>4}   {"accepts a^i b^i":<17}{"accepts a^j b^i":<17} verdict')
    print('  ' + '-' * 86)
    rng = random.Random(12)
    candidates = [('a*b* (above)', A_THEN_B)] + [(f'random machine #{n}', random_dfa(k, rng))
                                                  for n, k in enumerate((3, 5, 8, 12), 1)]
    for name, dfa in candidates:
        i, j = pigeonhole_witness(dfa)
        good, bad = dfa.accepts('a' * i + 'b' * i), dfa.accepts('a' * j + 'b' * i)
        wrong = good == bad                       # it should accept the first and reject the second
        check(f'pigeonhole witness works for {name}', wrong)
        print(f'  {name:<22}{len(dfa.states):>7}{i:>4}{j:>4}   {good!s:<17}{bad!s:<17} '
              f'{"gets one of the two wrong" if wrong else "?"}')
    print('\n  The same fact as a table: the prefixes a^0..a^5 must be told apart by the suffixes b^0..b^5')
    print('  (1 = the whole word a^i b^k is in the language):')
    print('            ' + ' '.join(f'b^{k}' for k in range(6)))
    for i in range(6):
        print(f'    a^{i}     ' + ' '.join(f'  {int(i == k)}' for k in range(6)))
    print('  Every row is different, so a machine needs at least 6 states for n <= 5, at least N+1 for')
    print('  n <= N: no machine with a FIXED number of states handles all n.')


# ============================================================ 2. grammars
def rewrite_forms(form, rules):
    """All forms reachable in one step: replace one occurrence of some left-hand side."""
    for ri, (lhs, rhs) in enumerate(rules):
        for pos in range(len(form) - len(lhs) + 1):
            if form[pos:pos + len(lhs)] == lhs:
                yield ri, pos, form[:pos] + rhs + form[pos + len(lhs):]


def language(rules, start, max_len, nonterminals):
    """Every terminal string of length <= max_len the grammar can derive (breadth-first)."""
    seen, queue, words = {start}, [start], set()
    while queue:
        form = queue.pop()
        if not any(s in nonterminals for s in form):
            words.add(form)
            continue
        for _, _, new in rewrite_forms(form, rules):
            if len(new) <= max_len and new not in seen:
                seen.add(new)
                queue.append(new)
    return words


def find_sub(form, lhs):
    """Position of the first occurrence of the symbol sequence `lhs` inside `form`."""
    for pos in range(len(form) - len(lhs) + 1):
        if form[pos:pos + len(lhs)] == lhs:
            return pos
    raise ValueError(f'{lhs} does not occur in {form}')


def derivation(rules, start, plan):
    """Apply the rules named in `plan` (leftmost occurrence each) and return [(rule, form), ...]."""
    forms, form = [(None, start)], start
    for ri in plan:
        lhs, rhs = rules[ri]
        pos = find_sub(form, lhs)
        form = form[:pos] + rhs + form[pos + len(lhs):]
        forms.append((ri, form))
    return forms


def show(forms):
    return '  ⇒  '.join(''.join(f) or 'ε' for _, f in forms)


def pda_anbn(word):
    """Pushdown automaton for a^n b^n: push a marker for every a, pop one for every b. Returns (accepted, log)."""
    stack, phase, log = [], 'reading a', []
    for ch in word:
        if phase == 'reading a' and ch == 'a':
            stack.append('A')
            action = 'push'
        elif ch == 'b' and stack:
            phase = 'reading b'
            stack.pop()
            action = 'pop '
        else:
            log.append(f'      read {ch}: nothing allowed here -> reject')
            return False, log
        log.append(f'      read {ch}: {action}   stack = {"".join(stack) or "(empty)"}')
    return not stack, log


def demo_grammars():
    title('2. FORMAL GRAMMARS AND THE CHOMSKY HIERARCHY')

    cfg = [(('S',), ('a', 'S', 'b')), (('S',), ())]                 # S -> aSb | ε
    print('\n  Type 2, context-free:   S -> aSb | ε      (generates a^n b^n)')
    print('    a derivation of aaabbb:  ' + show(derivation(cfg, ('S',), [0, 0, 0, 1])))
    got = {w for w in language(cfg, ('S',), 11, {'S'}) if len(w) <= 10}   # forms may be 1 longer: a^5 S b^5
    want = {tuple('a' * n + 'b' * n) for n in range(6)}
    print(f'    all words of length <= 10 the grammar derives: '
          f'{sorted(["".join(w) or "ε" for w in got], key=len)}')
    check('CFG generates exactly a^n b^n', got == want)

    print('\n  The machine that goes with type 2 is the pushdown automaton: a finite machine PLUS a stack.')
    print('  The stack is exactly the memory that was missing in section 1. Input "aaabbb":')
    ok, log = pda_anbn('aaabbb')
    print('\n'.join(log) + f'\n      end of input, stack empty -> {"accept" if ok else "reject"}')
    bad = 0
    for w in strings('ab', 12):
        m = re.fullmatch(r'(a*)(b*)', w)
        expected = m is not None and len(m.group(1)) == len(m.group(2))
        bad += pda_anbn(w)[0] != expected
    print(f'    checked on all {2 ** 13 - 1:,} strings over {{a,b}} of length <= 12: '
          f'{2 ** 13 - 1 - bad:,} correct (the finite machines of section 1 cannot do this)')
    check('pushdown automaton decides a^n b^n', bad == 0)

    csg = [(('S',), tuple('aSBC')), (('S',), tuple('aBC')), (tuple('CB'), tuple('BC')),
           (tuple('aB'), tuple('ab')), (tuple('bB'), tuple('bb')),
           (tuple('bC'), tuple('bc')), (tuple('cC'), tuple('cc'))]
    names = ['S -> aSBC', 'S -> aBC', 'CB -> BC', 'aB -> ab', 'bB -> bb', 'bC -> bc', 'cC -> cc']
    print('\n  Type 1, context-sensitive (the left side may be longer than one symbol):')
    for ri, text in enumerate(names):
        print(f'      rule {ri}: {text}')
    print('    This generates a^n b^n c^n (n >= 1), which no context-free grammar can. A derivation of')
    print('    aabbcc, step by step (the rule used in brackets):')
    forms = derivation(csg, ('S',), [0, 1])                           # S => aSBC => aaBCBC
    form = forms[-1][1]
    while any(s.isupper() for s in form):
        for ri in (2, 3, 4, 5, 6):                                    # sweep the B's and C's into place
            lhs = csg[ri][0]
            if any(form[p:p + len(lhs)] == lhs for p in range(len(form))):
                forms += derivation(csg, form, [ri])[1:]
                form = forms[-1][1]
                break
    for ri, f in forms:
        print(f'      {"".join(f):<9}' + f'   [{names[ri]}]' if ri is not None else f'      {"".join(f)}')
    check('derivation ends in aabbcc', ''.join(forms[-1][1]) == 'aabbcc')
    got = language(csg, ('S',), 9, {'S', 'B', 'C'})
    want = {tuple('a' * n + 'b' * n + 'c' * n) for n in range(1, 4)}
    print(f'    all words of length <= 9 the grammar derives: {sorted("".join(w) for w in got)}')
    check('CSG generates exactly a^n b^n c^n', got == want)

    english = [(('S',), ('NP', 'VP')), (('NP',), ('Det', 'N')),
               (('VP',), ('Vt', 'NP')), (('VP',), ('Vi',)),
               (('Det',), ('the',)), (('Det',), ('a',)),
               (('N',), ('cat',)), (('N',), ('dog',)), (('N',), ('mouse',)),
               (('Vt',), ('sees',)), (('Vt',), ('chases',)),
               (('Vi',), ('sleeps',)), (('Vi',), ('runs',))]
    print('\n  Type 2 again, a toy English grammar:')
    print('      S -> NP VP     NP -> Det N     VP -> Vt NP | Vi')
    print('      Det -> the | a     N -> cat | dog | mouse     Vt -> sees | chases     Vi -> sleeps | runs')
    rng = random.Random(5)
    form, steps = ('S',), [('S',)]
    nts = {'S', 'NP', 'VP', 'Det', 'N', 'Vt', 'Vi'}
    while any(s in nts for s in form):
        pos = next(i for i, s in enumerate(form) if s in nts)         # always expand the leftmost symbol
        options = [r for r in english if r[0] == (form[pos],)]
        form = form[:pos] + rng.choice(options)[1] + form[pos + 1:]
        steps.append(form)
    print('    one random derivation (leftmost symbol first):')
    for f in steps:
        print('      ' + ' '.join(f))
    sentences = language(english, ('S',), 6, nts)
    print(f'    The grammar describes {len(sentences)} different sentences (6 noun phrases x '
          f'(2 verbs x 6 noun phrases + 2 intransitive verbs) = 6 x 14 = 84). Five of them:')
    for w in sorted(sentences)[::17][:5]:
        print('      ' + ' '.join(w))
    check('English grammar has 6 x 14 sentences', len(sentences) == 84)


# ============================================================ 3. Turing machine
class TuringMachine:
    """Tape + head + states + a transition table {(state, symbol): (new state, symbol to write, L/R)}."""

    def __init__(self, table, start='q0', accept='acc', blank='_'):
        self.table, self.start, self.accept, self.blank = table, start, accept, blank

    def run(self, word, max_steps=1_000_000, trace=False):
        tape, head, state, steps = dict(enumerate(word)), 0, self.start, 0
        log = []
        while True:
            if trace:
                hi = max(len(word) + 1, max(tape, default=0) + 1)
                cells = ' '.join(f'[{tape.get(i, self.blank)}]' if i == head else f' {tape.get(i, self.blank)} '
                                 for i in range(0, hi + 1))
                log.append(f'      step {steps:>2}  state {state:<4} {cells}')
            if state == self.accept:
                return True, steps, tape_text(tape, self.blank), log
            key = (state, tape.get(head, self.blank))
            if key not in self.table:
                return False, steps, tape_text(tape, self.blank), log      # no rule: the machine rejects
            state, write, move = self.table[key]
            tape[head] = write
            head += 1 if move == 'R' else -1
            steps += 1
            if steps > max_steps:
                raise RuntimeError('too many steps')


def tape_text(tape, blank):
    if not tape:
        return ''
    return ''.join(tape.get(i, blank) for i in range(min(tape), max(tape) + 1)).strip(blank)


def encode(table, start):
    """A machine as plain text: a 'start' line, then one rule per line 'state symbol newstate write move'."""
    rules = '\n'.join(f'{s} {c} {t} {w} {m}' for (s, c), (t, w, m) in sorted(table.items()))
    return f'start {start}\n{rules}'


def decode(text):
    first, *lines = text.splitlines()
    start, table = first.split()[1], {}
    for line in lines:
        s, c, t, w, m = line.split()
        table[(s, c)] = (t, w, m)
    return table, start


def universal(description, word):
    """One fixed program that runs ANY machine given as text: the 'program is data' idea."""
    table, start = decode(description)
    return TuringMachine(table, start=start).run(word)


def abc_machine():
    t = {}
    t[('q0', 'a')] = ('q1', 'X', 'R')          # mark an a
    t[('q0', 'Y')] = ('q4', 'Y', 'R')          # no a's left: check that only Y's and Z's remain
    t[('q0', '_')] = ('acc', '_', 'R')         # empty input
    for sym in 'aY':
        t[('q1', sym)] = ('q1', sym, 'R')      # run right to the first unmarked b
    t[('q1', 'b')] = ('q2', 'Y', 'R')          # mark it
    for sym in 'bZ':
        t[('q2', sym)] = ('q2', sym, 'R')      # run right to the first unmarked c
    t[('q2', 'c')] = ('q3', 'Z', 'L')          # mark it and go back
    for sym in 'abYZ':
        t[('q3', sym)] = ('q3', sym, 'L')      # run left to the last X
    t[('q3', 'X')] = ('q0', 'X', 'R')
    t[('q4', 'Y')] = ('q4', 'Y', 'R')
    t[('q4', 'Z')] = ('q5', 'Z', 'R')
    t[('q5', 'Z')] = ('q5', 'Z', 'R')
    t[('q5', '_')] = ('acc', '_', 'R')
    return t


def increment_machine():
    """Adds 1 to a binary number: run to the right end, then carry to the left."""
    return {('r', '0'): ('r', '0', 'R'), ('r', '1'): ('r', '1', 'R'), ('r', '_'): ('c', '_', 'L'),
            ('c', '1'): ('c', '0', 'L'), ('c', '0'): ('acc', '1', 'R'), ('c', '_'): ('acc', '1', 'R')}


def demo_turing():
    title('3. TURING MACHINE')
    abc = TuringMachine(abc_machine())
    print('\n  A machine for a^n b^n c^n (cross out one a, one b, one c per round; X, Y, Z are the')
    print('  crossed-out a, b, c). The tape is shown after every step, [x] is the head:')
    ok, steps, _, log = abc.run('abc', trace=True)
    print('\n    input "abc"')
    print('\n'.join(log))
    print(f'      -> accepted after {steps} steps')

    ok, steps, _, log = abc.run('aabbcc', trace=True)
    print('\n    input "aabbcc", only the moments when the head is back at the start of a round:')
    for line in log:
        if 'state q0' in line or 'state acc' in line:
            print(line)
    print(f'      -> accepted after {steps} steps')
    for w in ('aabbc', 'abcc', 'abcabc', 'cba'):
        ok, steps, _, _ = abc.run(w)
        print(f'    input {w!r:>9}: {"accept" if ok else "reject"} ({steps} steps)')

    total = bad = 0
    for w in strings('abc', 9):
        total += 1
        m = re.fullmatch(r'(a*)(b*)(c*)', w)
        expected = m is not None and len(set(map(len, m.groups()))) == 1
        bad += abc.run(w)[0] != expected
    print(f'\n    checked on all {total:,} strings over {{a,b,c}} of length <= 9: {total - bad:,} correct')
    check('Turing machine decides a^n b^n c^n', bad == 0)

    counts = [abc.run('a' * n + 'b' * n + 'c' * n)[1] for n in range(9)]
    exact = all(c == 4 * n * n + 3 * n + 1 for n, c in enumerate(counts))
    print('\n    steps needed, n = 0..8:  ' + '  '.join(map(str, counts)))
    print(f'    These are exactly 4n^2 + 3n + 1 ({"verified" if exact else "NOT matching"} for n = 0..8): '
          f'n rounds, each walking across a tape of length about 3n.')
    check('step count is 4n^2 + 3n + 1', exact)

    print('\n  "A machine description is data": the same machine as plain text, run by ONE fixed program.')
    text = encode(abc_machine(), 'q0')
    print('\n'.join('      ' + line for line in text.splitlines()[:6]) + '\n      ...')
    same = all(universal(text, w)[0] == abc.run(w)[0] for w in strings('abc', 7))
    print(f'    universal(text, word) agrees with the machine on all words of length <= 7: {same}')
    check('encode/decode keeps the machine', same)

    inc_text = encode(increment_machine(), 'r')
    bad = 0
    for w in strings('01', 8):
        if w:
            ok, _, out, _ = universal(inc_text, w)
            bad += int(out, 2) != int(w, 2) + 1
    print(f'    The SAME program `universal` given a different text (a binary incrementer): '
          f'1011 -> {universal(inc_text, "1011")[2]},  111 -> {universal(inc_text, "111")[2]};  '
          f'{"correct" if not bad else "WRONG"} on every binary word up to length 8.')
    check('universal runs the incrementer', bad == 0)


# ============================================================ 4. the halting problem
def run_steps(program, arg, budget):
    """Run a 'program' (a generator, one yield = one step) for at most `budget` steps."""
    gen = program(arg)
    for n in range(budget):
        try:
            next(gen)
        except StopIteration:
            return f'halts after {n} steps'
    return f'still running after {budget:,} steps'


def make_diagonal(h):
    """From any claimed halting-decider h build D: 'do the opposite of what h predicts about p running on p'."""
    def D(p):
        if h(p, p):
            while True:
                yield                    # h says p(p) halts, so D(p) loops forever
        return                           # h says p(p) loops, so D(p) halts at once
    return D


def counts_to_ten(_):
    for _ in range(10):
        yield


def spins_forever(_):
    while True:
        yield


DEPTH = [0]


def simulate_decider(p, x, budget=1000):
    """The most natural attempt: run it for a while; if it finished it halts, else assume it loops."""
    if DEPTH[0] > 0:
        return False                     # called from inside its own simulation: give up
    DEPTH[0] += 1
    try:
        return run_steps(p, x, budget).startswith('halts')
    finally:
        DEPTH[0] -= 1


def demo_halting():
    title('4. THE HALTING PROBLEM')
    print('\n  Claim to refute: some program h(p, x) always answers correctly whether program p halts on x.')
    print('  Proof by contradiction, as code: from ANY candidate h build the program D that asks')
    print('  h about D running on itself, and then does the opposite.\n')
    print('      def D(p):')
    print('          if h(p, p):   loop forever      # h says "p(p) halts"  -> D(p) does not')
    print('          else:         halt              # h says "p(p) loops"  -> D(p) halts')
    deciders = [('always answers "halts"', lambda p, x: True),
                ('always answers "loops"', lambda p, x: False),
                ('runs the program for 1000 steps', simulate_decider)]
    print(f'\n  {"candidate decider h":<34}{"counts_to_ten (halts)":<26}{"spins_forever (loops)":<26}')
    print('  ' + '-' * 86)
    for name, h in deciders:
        a, b = h(counts_to_ten, 0), h(spins_forever, 0)
        print(f'  {name:<34}{("halts" if a else "loops") + ("  right" if a else "  WRONG"):<26}'
              f'{("halts" if b else "loops") + ("  WRONG" if b else "  right"):<26}')
    print('  On easy programs a sensible h can be right (the third one is). Now the diagonal program')
    print('  D = make_diagonal(h) for each of them:\n')
    print(f'  {"candidate decider h":<34}{"h(D, D) says":<14}{"what D(D) really does":<36}verdict')
    print('  ' + '-' * 92)
    for name, h in deciders:
        D = make_diagonal(h)
        says = h(D, D)
        real = run_steps(D, D, 10_000)
        really_halts = real.startswith('halts')
        wrong = says != really_halts
        check(f'decider "{name}" is wrong on its own diagonal program', wrong)
        print(f'  {name:<34}{"halts" if says else "loops":<14}{real:<36}'
              f'{"h is WRONG" if wrong else "?"}')
    print('\n  The third decider shows the self-reference at work: while it simulates D(D), D asks the')
    print('  decider about D(D) again. It gives up there and answers "loops", so D halts, so the decider')
    print('  concludes "halts". But the real D(D) asks the decider too, hears "halts", and loops.')
    print('  Whatever h answers about D(D), D(D) does the opposite, so h is wrong on D. This holds for')
    print('  every possible h, because D is built from h. (In the run above, "still running" stands for')
    print('  "loops forever": D(D) contains `while True` by construction.) So no halting decider exists.')


# ============================================================ 5. lambda calculus ideas
Z = lambda f: (lambda x: f(lambda v: x(x)(v)))(lambda x: f(lambda v: x(x)(v)))


def demo_lambda():
    title('5. LAMBDA CALCULUS IDEAS: CLOSURES AND THE Y COMBINATOR')

    def make_adder(n):
        return lambda x: x + n

    add5 = make_adder(5)
    print('\n  Closure = a function bundled with the environment where it was defined.')
    print(f'    add5 = make_adder(5);  add5(3) = {add5(3)};  the 5 travels inside the function: '
          f'add5.__closure__[0].cell_contents = {add5.__closure__[0].cell_contents}')
    check('closure remembers n', add5(3) == 8 and add5.__closure__[0].cell_contents == 5)

    print('\n  Recursion without a function ever naming itself. The Y combinator (this is the strict')
    print('  version, usually called Z, which fits languages that evaluate arguments first):')
    print('      Z = lambda f: (lambda x: f(lambda v: x(x)(v)))(lambda x: f(lambda v: x(x)(v)))')
    fact = Z(lambda self: lambda n: 1 if n == 0 else n * self(n - 1))
    fib = Z(lambda self: lambda n: n if n < 2 else self(n - 1) + self(n - 2))
    print(f'    factorial via Z: {[fact(n) for n in range(8)]}')
    print(f'    fibonacci via Z: {[fib(n) for n in range(12)]}')
    check('Z combinator factorial', fact(10) == 3628800)
    check('Z combinator fibonacci', fib(15) == 610)
    print('  Neither lambda refers to "fact" or "fib" inside its own body: self-reference comes from')
    print('  applying a function to itself, x(x). That is how pure functions alone can loop.')


# ============================================================ 6. stored program
def run_machine(memory, trace=False):
    """A toy von Neumann machine: code and data share one memory. Instruction = opcode*100 + address."""
    names = {0: 'HALT', 1: 'LOAD', 2: 'STORE', 3: 'ADD', 4: 'PRINT', 5: 'JUMP'}
    acc, pc, out = 0, 0, []
    for _ in range(1000):
        op, arg = divmod(memory[pc], 100)
        if trace:
            print(f'      pc={pc:<2} memory[{pc}] = {memory[pc]:<4} = {names[op]} {arg}')
        pc += 1
        if op == 0:
            return out
        if op == 1:
            acc = memory[arg]
        elif op == 2:
            memory[arg] = acc
        elif op == 3:
            acc += memory[arg]
        elif op == 4:
            out.append(memory[arg])
        elif op == 5:
            pc = arg
    raise RuntimeError('did not halt')


def demo_stored_program():
    title('6. STORED PROGRAM (VON NEUMANN): CODE AND DATA IN THE SAME MEMORY')
    memory = [0] * 16
    memory[0:3] = [110, 205, 505]        # 0: LOAD 10   1: STORE 5   2: JUMP 5
    memory[6] = 0                        # 6: HALT
    memory[10] = 411                     # data cell holding the NUMBER 411, which is also the instruction PRINT 11
    memory[11] = 42                      # data
    print('\n  Memory cell 10 holds the number 411. As data it is just a number; as an instruction')
    print('  (opcode 4 = PRINT, address 11) it would print memory[11] = 42. The program loads that')
    print('  number, STOREs it into cell 5 (where an instruction will be fetched next) and JUMPs there:\n')
    out = run_machine(memory, trace=True)
    print(f'\n    printed: {out}.  The program wrote an instruction into memory and then executed it.')
    check('stored program prints 42', out == [42])
    print('  A Turing machine description is data for a universal machine (section 3); a stored-program')
    print('  computer is the same idea in hardware: the program lives in memory like any other data.')


# ============================================================ main
if __name__ == '__main__':
    demo_fsm()
    demo_grammars()
    demo_turing()
    demo_halting()
    demo_lambda()
    demo_stored_program()

    failed = [name for name, ok in CHECKS if not ok]
    title(f'SELF-CHECK: {len(CHECKS) - len(failed)} of {len(CHECKS)} checks passed'
          + ('' if not failed else f'   FAILED: {failed}'))