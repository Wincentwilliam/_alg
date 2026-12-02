# Homework 12: Theory of Computation (Week 12)

> This README is the write-up and process document for the assignment. It was produced with the help of Claude AI, and every claim that can be tested is backed by a small program (`computation_demos.py`) whose output is included at the end.

---

Name: 洪偉升
Department: 資訊工程學系
Student ID: 111310523
Class: Introduction to Algorithms

---

## 1. The assignment

Explain what was taught in class this week on the **theory of computation**.
The topic list comes from the class notes: the story from Hilbert to Turing,
finite state machines, formal grammars and the Chomsky hierarchy, lambda
calculus, Turing machines, and three key results (the halting problem,
universality, the Church-Turing thesis), plus why it all matters.

Files:

| File | Purpose |
|---|---|
| `README.md` | this explanation |
| `computation_demos.py` | one small runnable demo per idea (pure Python, nothing to install) |
| `output.txt` | the full output of `python computation_demos.py` |

The class notes name some course programs (`an.py`, `even0.py`, `anbm.py`,
`anbn.py`, `anbncn.py`, `english.py`, `TuringMachine.py`). I could not open the
course repository, so the demos here are **my own versions** of the same
ideas, not the teacher's code.

## 2. The big picture

Theory of computation asks two questions:

1. **What can be computed at all?** (computability)
2. **Among the things that can be computed, how hard is it?** (complexity)

Mathematicians first tried to *define* "computation" precisely. Doing so showed
that computation has hard limits, and the definitions they invented (machines,
grammars, functions) became the foundation of computers and programming
languages.

## 3. The story from Hilbert to Turing

| Who | When | What | Why it matters |
|---|---|---|---|
| Hilbert | 1920s | Wanted all of mathematics on a complete, consistent footing, and a mechanical procedure to decide whether any statement is provable (the *Entscheidungsproblem*, 1928) | The dream that started the story |
| Gödel | 1931 | Incompleteness theorems | The dream of a complete system is impossible |
| Church | 1936 | Lambda calculus; showed the decision problem is unsolvable | Computation as pure functions |
| Turing | 1936 | The Turing machine; the halting problem is undecidable | Computation as a machine; also answers Hilbert negatively |
| von Neumann | 1945 | Stored-program computer architecture | Blueprint of real computers |
| Chomsky | 1956 | Hierarchy of formal languages | Languages and machines match up |
| Cook | 1971 | SAT is NP-complete | Starts the study of *how hard*, not just *whether* |

Gödel's theorems in detail: any **consistent** formal system that can express
basic arithmetic and whose axioms can be listed by a program contains true
statements it cannot prove (first theorem), and cannot prove its own
consistency (second theorem).

*Language and machine are two sides of one theory:* a programming language is
defined by a grammar, and programs are executed by machines. The next sections
walk up that ladder.

## 4. Finite state machines (FSM)

A **finite state machine** (DFA) has a finite set of states, a start state, a
set of accepting states and, for each state and input symbol, exactly one next
state. It reads the input one symbol at a time; the word is **accepted** if it
ends in an accepting state.

Three machines in the demos (the output shows the state sequence for sample
words):

| Machine | Language | Idea |
|---|---|---|
| a* | any number of a's | stay in `ok` while reading a; any b goes to a trap state `dead` |
| even 0s | binary strings with an even number of 0s | the only thing to remember is "even or odd so far" |
| a*b* | some a's followed by some b's | state `A` (reading a's), `B` (reading b's), `dead` after an a that follows a b |

**FSMs are exactly as powerful as regular expressions** (Kleene's theorem).
Each demo machine was compared with the matching regular expression on **every
string up to length 10 (2,047 strings per machine): all agree.**

### Limitation: a finite machine cannot count

A machine has finite memory (its state), so it cannot recognize
`a^n b^n` (n a's followed by exactly n b's).

*Proof (pigeonhole).* Let the machine have k states. Read `a^0, a^1, ..., a^k`.
That is k+1 prefixes but only k states, so two of them, `a^i` and `a^j` with
i < j, leave it in the **same** state. Whatever follows, the machine then
behaves identically for both prefixes. But `a^i b^i` must be accepted and
`a^j b^i` must be rejected. Contradiction.

The demo runs this argument on real machines: for the `a*b*` machine and four
random machines with 3, 5, 8 and 12 states it finds the pair i, j and shows that
the two words get the **same** answer, so each machine gets one of them wrong.
A second table shows the same fact differently: the prefixes `a^0..a^5` must be
told apart by the suffixes `b^0..b^5`, which needs at least 6 states for n <= 5,
and N+1 for n <= N.

## 5. Formal grammars and the Chomsky hierarchy

A **grammar** is a set of rewriting rules that start from a symbol `S` and
replace symbols until only terminals (real letters) are left. The language is
the set of all words that can be produced.

| Type | Name | Rule form | Machine | Example language |
|---|---|---|---|---|
| 0 | Unrestricted | any rule | Turing machine | any computable language |
| 1 | Context-sensitive | `αAβ → αγβ` | Linear bounded automaton | `a^n b^n c^n` |
| 2 | Context-free (CFG) | `A → γ` | Pushdown automaton | `a^n b^n` |
| 3 | Regular | `A → aB`, `A → a` | Finite state machine | `a*` |

Each level contains the one below it, and each more powerful level needs a
more powerful machine. The demos show type 2 and type 1:

- **Type 2:** `S → aSb | ε` generates `a^n b^n`. The derivation of `aaabbb` is
  `S ⇒ aSb ⇒ aaSbb ⇒ aaaSbbb ⇒ aaabbb`. A breadth-first enumeration of
  everything the grammar derives (up to length 10) gives exactly
  `ε, ab, aabb, aaabbb, aaaabbbb, aaaaabbbbb`.
- **Pushdown automaton** (the type-2 machine) = a finite machine **plus a
  stack**. For `a^n b^n`: push a marker for every a, pop one for every b, accept
  if the stack is empty at the end. The stack is exactly the counting memory
  that section 4 showed a finite machine lacks. It was checked against the
  definition on all 8,191 strings up to length 12: all correct.
- **Type 1:** the 7 rules `S → aSBC | aBC`, `CB → BC`, `aB → ab`, `bB → bb`,
  `bC → bc`, `cC → cc` generate `a^n b^n c^n`. Note `CB → BC`: the left side has
  two symbols, which is what "context-sensitive" allows. The demo prints the full
  derivation of `aabbcc` and enumerates the grammar's language (up to length 9):
  exactly `abc, aabbcc, aaabbbccc`. It is known that no context-free grammar can
  generate this language (shown with the pumping lemma for context-free
  languages; not proved here).
- **A toy English grammar** (type 2): `S → NP VP`, `NP → Det N`,
  `VP → Vt NP | Vi`, plus the words. One random derivation is printed, and the
  grammar describes exactly 6 x (2 x 6 + 2) = **84 sentences** (confirmed by
  enumeration).

## 6. Lambda calculus

Computation with **only functions**: variables `x`, function definitions
`λx.M`, and application `M N`. There is no assignment and no loop, yet it can
compute everything a Turing machine can (section 8). One rule drives it, **beta
reduction**: `(λx.M) N` becomes `M` with `N` substituted for `x` (the Homework 6
interpreter is exactly this).

- **Closure:** a function bundled with the environment where it was defined.
  In the demo `add5 = make_adder(5)` still "remembers" its 5: it is stored inside
  the function object.
- **Y combinator:** an anonymous function cannot call itself by name, but
  `Y f = f (Y f)` gives it a way to recurse using only function application.
  The demo uses the strict version (usually called Z, suited to languages that
  evaluate arguments first) to compute factorial and Fibonacci with lambdas that
  never mention their own names:
  `factorial: 1, 1, 2, 6, 24, 120, 720, 5040` and
  `fibonacci: 0, 1, 1, 2, 3, 5, 8, 13, ...`.
  Self-reference comes from applying a function to itself, `x(x)`.

## 7. Turing machine

A **Turing machine** has an infinite tape, a read/write head, a finite set of
states and a table of rules: "in state q, reading symbol s: write t, move
left/right, go to state q'". It halts (accepts) when it reaches the accepting
state; if no rule applies it rejects.

**Example: `a^n b^n c^n`**, which a finite machine and a pushdown automaton
cannot do. The machine in the demo crosses out one a (as `X`), one b (as `Y`)
and one c (as `Z`) per round, walking back to the start each time; when no a is
left it checks that only Y's and Z's remain. The demo prints the tape after every
step for `abc` and the start of each round for `aabbcc`.

- It was checked against the definition on **all 29,524 strings over {a,b,c}
  up to length 9: all correct.**
- The number of steps for `a^n b^n c^n`, n = 0..8, is
  `1, 8, 23, 46, 77, 116, 163, 218, 281`, which is exactly **4n² + 3n + 1**
  (verified): n rounds, each walking across a tape of length about 3n.

**Universal machine = "a program is data".** A machine's rule table can be
written as plain text (a `start` line plus one rule per line). In the demo one
fixed program, `universal(description, word)`, reads such a text and runs *any*
machine: first the `a^n b^n c^n` machine (same answers on all words up to length
7), then a different text, a binary incrementer (`1011 → 1100`, `111 → 1000`,
correct on every binary word up to length 8). This is Turing's idea of one
machine that simulates all others.

## 8. Three key results

### 8.1 The halting problem (Turing, 1936)

**Claim:** no program can decide, for every program P and input x, whether P
halts on x.

**Proof.** Suppose a program `H(P, x)` always answers correctly ("halts" or
"loops"). Build a program `D`:

```
D(P):  if H(P, P) says "halts":  loop forever
       else:                     halt
```

Run `D` on itself, `D(D)`. If `H(D, D)` says "halts", then `D(D)` loops, so H was
wrong. If it says "loops", then `D(D)` halts, so H was wrong. Either way H is
wrong, so no such H exists. (This uses that programs can be given as input to
programs, the "program is data" idea of section 7.)

**The demo plays this out in code** for three candidate deciders ("always
halts", "always loops", "run it for 1000 steps"). On easy programs the third one
is right, but on its own diagonal program D every candidate is wrong. The
"1000 steps" decider shows the self-reference nicely: while simulating `D(D)` it
meets D asking the same question again, gives up, so `D(D)` appears to halt and
the decider says "halts", but the real `D(D)` then asks the decider, hears
"halts" and loops. The demo only illustrates the argument for three deciders;
the proof above covers all of them.

### 8.2 Universality
One Turing machine can simulate every other (section 7).

### 8.3 The Church-Turing thesis
Two different statements are easy to mix up:

- **A theorem (proved):** lambda calculus and Turing machines compute exactly
  the same functions. (So do other models, e.g. recursive functions.)
- **The thesis (not provable):** these formal models capture everything that is
  "effectively computable" in the intuitive sense. It cannot be proved because
  "intuitively computable" is not a formal notion; it is supported by the fact
  that every serious model of computation ever proposed turned out equivalent.

Together they give the working definition of "computable".

### 8.4 Complexity: P and NP (Cook, 1971)
Some problems are solvable but may be hard. **P** is the set of problems
solvable in polynomial time; **NP** is the set whose answers can be *checked* in
polynomial time. **SAT** (is there an assignment of true/false that makes a
boolean formula true?) is **NP-complete**: Cook proved every NP problem can be
translated into SAT in polynomial time. So if SAT had a fast algorithm, every NP
problem would; whether P = NP is still open. The brute-force SAT solver from
Homework 3 checks all 2^n assignments, which is the "obvious" exponential
algorithm that nobody has been able to beat in general.

## 9. The stored-program computer (von Neumann, 1945)

Program and data live in **the same memory**. The demo is a toy machine whose
instructions are numbers (`opcode * 100 + address`). Memory cell 10 holds the
number 411, which as data is just a number and as an instruction is
`PRINT 11`. The program loads that number, stores it into cell 5, jumps to cell
5 and **executes it**: it prints 42. A program wrote a program. This is the
hardware version of the universal machine: code is data.

## 10. How it all connects, and why it matters

| Idea | Where it shows up |
|---|---|
| Regular language / FSM / regex | the **lexer** of a compiler; text search |
| Context-free grammar / pushdown automaton | the **parser** of a compiler; programming-language syntax |
| Turing machine / lambda calculus | what a general-purpose programming language can express |
| Halting problem | no tool can perfectly detect every infinite loop or every bug |
| Universal machine / stored program | compilers, interpreters, operating systems, "programs as data" |
| NP-completeness | why some problems (SAT, scheduling, routing) are treated as hard |

- **Language design:** regular grammar gives regular expressions, CFG gives
  syntax.
- **Limits:** some questions can *never* be answered by any program.
- **Abstraction:** moving from concrete machines to mathematical models is
  what makes these proofs possible.

## 11. Reflection

*(Write this part yourself, 2-3 sentences in your own words. Questions to
think about: Which result surprised you most, and why? Where did you see a
connection to something you built in an earlier homework (the lambda
calculus interpreter, the SAT solver, regular expressions)?)*

## 12. Actual output of `computation_demos.py`

```

==============================================================================
1. FINITE STATE MACHINES
==============================================================================

  a*
       'aaa': ok --a--> ok --a--> ok --a--> ok   => accept
       'aab': ok --a--> ok --a--> ok --b--> dead   => reject
    checked against the regular expression 'a*' on all 2,047 strings of length <= 10: 2,047 agree

  even number of 0s
      '1001': even --1--> even --0--> odd --0--> even --1--> even   => accept
        '10': even --1--> even --0--> odd   => reject
    checked against the regular expression '(1|01*0)*' on all 2,047 strings of length <= 10: 2,047 agree

  a*b*
     'aaabb': A --a--> A --a--> A --a--> A --b--> B --b--> B   => accept
       'aba': A --a--> A --b--> B --a--> dead   => reject
    checked against the regular expression 'a*b*' on all 2,047 strings of length <= 10: 2,047 agree

  Why a finite machine cannot count (the language a^n b^n, same number of a's and b's, n >= 0):
  A machine with k states is in some state after reading a, aa, aaa, ... Among a^0..a^k two
  prefixes a^i and a^j (i < j) must leave it in the SAME state. Then it cannot tell
  a^i b^i (must accept) from a^j b^i (must reject): both end in the same state.

  machine                states   i   j   accepts a^i b^i  accepts a^j b^i   verdict
  --------------------------------------------------------------------------------------
  a*b* (above)                3   0   1   True             True              gets one of the two wrong
  random machine #1           3   2   3   True             True              gets one of the two wrong
  random machine #2           5   2   4   True             True              gets one of the two wrong
  random machine #3           8   1   3   False            False             gets one of the two wrong
  random machine #4          12   0   3   False            False             gets one of the two wrong

  The same fact as a table: the prefixes a^0..a^5 must be told apart by the suffixes b^0..b^5
  (1 = the whole word a^i b^k is in the language):
            b^0 b^1 b^2 b^3 b^4 b^5
    a^0       1   0   0   0   0   0
    a^1       0   1   0   0   0   0
    a^2       0   0   1   0   0   0
    a^3       0   0   0   1   0   0
    a^4       0   0   0   0   1   0
    a^5       0   0   0   0   0   1
  Every row is different, so a machine needs at least 6 states for n <= 5, at least N+1 for
  n <= N: no machine with a FIXED number of states handles all n.

==============================================================================
2. FORMAL GRAMMARS AND THE CHOMSKY HIERARCHY
==============================================================================

  Type 2, context-free:   S -> aSb | ε      (generates a^n b^n)
    a derivation of aaabbb:  S  ⇒  aSb  ⇒  aaSbb  ⇒  aaaSbbb  ⇒  aaabbb
    all words of length <= 10 the grammar derives: ['ε', 'ab', 'aabb', 'aaabbb', 'aaaabbbb', 'aaaaabbbbb']

  The machine that goes with type 2 is the pushdown automaton: a finite machine PLUS a stack.
  The stack is exactly the memory that was missing in section 1. Input "aaabbb":
      read a: push   stack = A
      read a: push   stack = AA
      read a: push   stack = AAA
      read b: pop    stack = AA
      read b: pop    stack = A
      read b: pop    stack = (empty)
      end of input, stack empty -> accept
    checked on all 8,191 strings over {a,b} of length <= 12: 8,191 correct (the finite machines of section 1 cannot do this)

  Type 1, context-sensitive (the left side may be longer than one symbol):
      rule 0: S -> aSBC
      rule 1: S -> aBC
      rule 2: CB -> BC
      rule 3: aB -> ab
      rule 4: bB -> bb
      rule 5: bC -> bc
      rule 6: cC -> cc
    This generates a^n b^n c^n (n >= 1), which no context-free grammar can. A derivation of
    aabbcc, step by step (the rule used in brackets):
      S
      aSBC        [S -> aSBC]
      aaBCBC      [S -> aBC]
      aaBBCC      [CB -> BC]
      aabBCC      [aB -> ab]
      aabbCC      [bB -> bb]
      aabbcC      [bC -> bc]
      aabbcc      [cC -> cc]
    all words of length <= 9 the grammar derives: ['aaabbbccc', 'aabbcc', 'abc']

  Type 2 again, a toy English grammar:
      S -> NP VP     NP -> Det N     VP -> Vt NP | Vi
      Det -> the | a     N -> cat | dog | mouse     Vt -> sees | chases     Vi -> sleeps | runs
    one random derivation (leftmost symbol first):
      S
      NP VP
      Det N VP
      the N VP
      the dog VP
      the dog Vt NP
      the dog sees NP
      the dog sees Det N
      the dog sees the N
      the dog sees the dog
    The grammar describes 84 different sentences (6 noun phrases x (2 verbs x 6 noun phrases + 2 intransitive verbs) = 6 x 14 = 84). Five of them:
      a cat chases a cat
      a dog chases the cat
      a mouse runs
      the cat sees a mouse
      the dog sees the mouse

==============================================================================
3. TURING MACHINE
==============================================================================

  A machine for a^n b^n c^n (cross out one a, one b, one c per round; X, Y, Z are the
  crossed-out a, b, c). The tape is shown after every step, [x] is the head:

    input "abc"
      step  0  state q0   [a]  b   c   _   _ 
      step  1  state q1    X  [b]  c   _   _ 
      step  2  state q2    X   Y  [c]  _   _ 
      step  3  state q3    X  [Y]  Z   _   _ 
      step  4  state q3   [X]  Y   Z   _   _ 
      step  5  state q0    X  [Y]  Z   _   _ 
      step  6  state q4    X   Y  [Z]  _   _ 
      step  7  state q5    X   Y   Z  [_]  _ 
      step  8  state acc   X   Y   Z   _  [_]
      -> accepted after 8 steps

    input "aabbcc", only the moments when the head is back at the start of a round:
      step  0  state q0   [a]  a   b   b   c   c   _   _ 
      step  9  state q0    X  [a]  Y   b   Z   c   _   _ 
      step 18  state q0    X   X  [Y]  Y   Z   Z   _   _ 
      step 23  state acc   X   X   Y   Y   Z   Z   _  [_]
      -> accepted after 23 steps
    input   'aabbc': reject (13 steps)
    input    'abcc': reject (7 steps)
    input  'abcabc': reject (7 steps)
    input     'cba': reject (0 steps)

    checked on all 29,524 strings over {a,b,c} of length <= 9: 29,524 correct

    steps needed, n = 0..8:  1  8  23  46  77  116  163  218  281
    These are exactly 4n^2 + 3n + 1 (verified for n = 0..8): n rounds, each walking across a tape of length about 3n.

  "A machine description is data": the same machine as plain text, run by ONE fixed program.
      start q0
      q0 Y q4 Y R
      q0 _ acc _ R
      q0 a q1 X R
      q1 Y q1 Y R
      q1 a q1 a R
      ...
    universal(text, word) agrees with the machine on all words of length <= 7: True
    The SAME program `universal` given a different text (a binary incrementer): 1011 -> 1100,  111 -> 1000;  correct on every binary word up to length 8.

==============================================================================
4. THE HALTING PROBLEM
==============================================================================

  Claim to refute: some program h(p, x) always answers correctly whether program p halts on x.
  Proof by contradiction, as code: from ANY candidate h build the program D that asks
  h about D running on itself, and then does the opposite.

      def D(p):
          if h(p, p):   loop forever      # h says "p(p) halts"  -> D(p) does not
          else:         halt              # h says "p(p) loops"  -> D(p) halts

  candidate decider h               counts_to_ten (halts)     spins_forever (loops)     
  --------------------------------------------------------------------------------------
  always answers "halts"            halts  right              halts  WRONG              
  always answers "loops"            loops  WRONG              loops  right              
  runs the program for 1000 steps   halts  right              loops  right              
  On easy programs a sensible h can be right (the third one is). Now the diagonal program
  D = make_diagonal(h) for each of them:

  candidate decider h               h(D, D) says  what D(D) really does               verdict
  --------------------------------------------------------------------------------------------
  always answers "halts"            halts         still running after 10,000 steps    h is WRONG
  always answers "loops"            loops         halts after 0 steps                 h is WRONG
  runs the program for 1000 steps   halts         still running after 10,000 steps    h is WRONG

  The third decider shows the self-reference at work: while it simulates D(D), D asks the
  decider about D(D) again. It gives up there and answers "loops", so D halts, so the decider
  concludes "halts". But the real D(D) asks the decider too, hears "halts", and loops.
  Whatever h answers about D(D), D(D) does the opposite, so h is wrong on D. This holds for
  every possible h, because D is built from h. (In the run above, "still running" stands for
  "loops forever": D(D) contains `while True` by construction.) So no halting decider exists.

==============================================================================
5. LAMBDA CALCULUS IDEAS: CLOSURES AND THE Y COMBINATOR
==============================================================================

  Closure = a function bundled with the environment where it was defined.
    add5 = make_adder(5);  add5(3) = 8;  the 5 travels inside the function: add5.__closure__[0].cell_contents = 5

  Recursion without a function ever naming itself. The Y combinator (this is the strict
  version, usually called Z, which fits languages that evaluate arguments first):
      Z = lambda f: (lambda x: f(lambda v: x(x)(v)))(lambda x: f(lambda v: x(x)(v)))
    factorial via Z: [1, 1, 2, 6, 24, 120, 720, 5040]
    fibonacci via Z: [0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89]
  Neither lambda refers to "fact" or "fib" inside its own body: self-reference comes from
  applying a function to itself, x(x). That is how pure functions alone can loop.

==============================================================================
6. STORED PROGRAM (VON NEUMANN): CODE AND DATA IN THE SAME MEMORY
==============================================================================

  Memory cell 10 holds the number 411. As data it is just a number; as an instruction
  (opcode 4 = PRINT, address 11) it would print memory[11] = 42. The program loads that
  number, STOREs it into cell 5 (where an instruction will be fetched next) and JUMPs there:

      pc=0  memory[0] = 110  = LOAD 10
      pc=1  memory[1] = 205  = STORE 5
      pc=2  memory[2] = 505  = JUMP 5
      pc=5  memory[5] = 411  = PRINT 11
      pc=6  memory[6] = 0    = HALT 0

    printed: [42].  The program wrote an instruction into memory and then executed it.
  A Turing machine description is data for a universal machine (section 3); a stored-program
  computer is the same idea in hardware: the program lives in memory like any other data.

==============================================================================
SELF-CHECK: 24 of 24 checks passed
==============================================================================
```

## 13. Checks, details and limitations

**Checks.** The program ends with a self-check of 24 statements, all passing:
every DFA against its regular expression; the pigeonhole witness on five
machines; the pushdown automaton, the Turing machine and the grammars against
the definition of their languages; the step formula `4n² + 3n + 1`; the
universal machine on two different machine texts; the three halting deciders
being wrong on their diagonal programs; closures and the Z combinator; the
stored program printing 42.

**Three details made more precise than the class notes you shared:**

1. *Gödel:* the theorems need the system to be consistent and to have axioms
   that a program can list.
2. *Hilbert's decision problem:* it was answered negatively by Church and,
   independently, by Turing, both in 1936.
3. *Church-Turing:* the equivalence of lambda calculus and Turing machines is a
   proved theorem, while the *thesis* is the informal claim in section 8.3.

**Limitations.**
- The demos illustrate; they do not replace the proofs. For example, the
  halting demo shows three deciders failing, and the pigeonhole demo shows five
  machines failing; the arguments in sections 4 and 8.1 prove it for all.
- Finite checks (all strings up to a length) support, but do not prove, that a
  machine decides a language.
- That `a^n b^n c^n` is not context-free is quoted, not proved.
- Years are the usual dates of the key publications.
- I could not read the teacher's repository or book, so the content follows the
  class notes you shared, and the demos are my own.

## 14. How this was made (process)

1. Read the assignment and the class notes you sent (the topic list).
2. Decided to turn each topic into a small program whose output can be
   checked, so the README does not rest on assertion alone.
3. Wrote the demos with Claude AI. The first run had three problems that the
   checks caught: a grammar rule matched only a single symbol instead of a
   sequence (breaking `CB → BC`), the grammar language enumerator treated the
   terminals `a`, `b`, `c` as nonterminals (empty result), and the machine text
   format forgot the start state (the universal machine failed on the
   incrementer). Each was fixed, and the pushdown automaton was added to cover
   the stack level of the hierarchy.
4. Ran everything, saved `output.txt`, and wrote this document from the real
   output.