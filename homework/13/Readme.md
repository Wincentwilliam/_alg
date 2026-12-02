# Homework 13: Learning Lean Proofs with minilib

Name: 洪偉升
Department: 資訊工程學系
Student ID: 111310523
Class: Introduction to Algorithms

> **AI-use disclosure.** This README and the file `Homework13.lean` were written with the help of an AI assistant (Claude, by Anthropic), as the assignment allows. The Lean file was compiled with Lean 4.36.0 against minilib 0.61.0, and the outputs quoted below are real output from that run. I read the Logic chapter of the minilib book and I explain in my own words what I understood.

---

## 1. The assignment

Use AI and minilib to learn Lean proofs, then write a README that explains:

1. what the Lean proofs actually prove, and
2. **why that counts as a finished proof.**

Files:

| File | Purpose |
|---|---|
| `README.md` | this explanation |
| `Homework13.lean` | five small theorems plus an axiom audit, which compiles with minilib |
| `Homework13More.lean` | eleven more theorems (logic, quantifiers, induction) with an axiom audit, which also compiles |

References used: the minilib repository (`ccc-lean/lean-minilib`), its book chapter on `Logic.lean`, and the Lean manual.

## 2. The one idea that makes Lean proofs readable

The minilib book states the key fact in one sentence: **in Lean, negation `¬` and implication `→` are both functions.**

- `¬ p` is defined as `p → False`. It is a machine that takes a proof of `p` and produces a contradiction. I confirmed this with `#print Not`, which prints `def Not : Prop → Prop := fun a => a → False`.
- A proof of `p → q` is a function `fun hp => ...` that turns any proof `hp` of `p` into a proof of `q`.
- A proof of `p ∧ q` is a pair `⟨a, b⟩`, and the two halves are read back with `.left` and `.right`.
- A proof of `p ∨ q` is either `Or.inl hp` or `Or.inr hq`. There is no projection for `∨`, so it is taken apart with `cases`.

This is the **propositions-as-types** idea (the Curry-Howard correspondence): a proposition is a type, and a proof of it is a value of that type. Writing a proof is therefore writing a program of the right type.

## 3. Why a Lean proof counts as "finished"

A proof is finished when Lean's **kernel** accepts it. This has three parts.

**3.1 Type checking is the proof check.** The statement of a theorem is a type. The proof term is a value. If the kernel can verify that the value has exactly that type, the theorem is proved. The kernel is a small, fixed program that only checks types, so nobody has to trust the person (or the AI) who wrote the proof.

**3.2 No `sorry`.** `sorry` is a placeholder that makes Lean accept a gap with a warning. I tested this: `theorem cheating {p : Prop} : p := sorry` compiles with the warning "declaration uses `sorry`", and the audit prints `depends on axioms: [sorryAx]`. A real proof never depends on `sorryAx`, so this is not a proof.

**3.3 Axiom audit.** `#print axioms name` lists every axiom a theorem relies on. A proof is only as strong as the axioms underneath it. minilib's Logic layer adds exactly **one** axiom, the law of excluded middle:

```lean
axiom em (p : Prop) : p ∨ ¬ p
```

Everything else in `Minilib.Logic` is a theorem. The README of minilib says the project's CI audits every theorem and fails if a `sorry` or an unexpected axiom appears.

So "proof complete" means three things together: the file compiles with no errors, there is no `sorry`, and the axiom list is only what we expect.

Two honest limits:
- Lean checks that the proof matches the statement. It does **not** check that the statement says what a human intended. Reading the theorem statement carefully is still my job.
- The result is relative to the kernel and the axioms. For example, `my_dne` below is proved assuming excluded middle.

## 4. What the theorems prove, step by step

All five theorems are in `Homework13.lean`.

### 4.1 Contraposition: `(p → q) → (¬q → ¬p)`

```lean
theorem contra {p q : Prop} (h : p → q) : ¬ q → ¬ p :=
  fun hnq hp => hnq (h hp)
```

**Meaning.** If `p` implies `q`, then "not `q`" implies "not `p`". Example: if "it rains" implies "the ground is wet", then "the ground is not wet" implies "it does not rain".

**Why the proof works, tracking the types:**

- `h : p → q`
- `hnq : ¬ q`, which is `q → False`
- `hp : p`
- `h hp : q`, because `h` is a function from `p` to `q`
- `hnq (h hp) : False`

The goal `¬ q → ¬ p` unfolds to `¬ q → p → False`. The function `fun hnq hp => ...` takes `hnq` and `hp` and returns `False`, so it has exactly that type. Lean accepts it, and no axioms are needed (the audit says: does not depend on any axioms). It is pure function composition.

### 4.2 De Morgan for "or": `¬(p ∨ q) ↔ ¬p ∧ ¬q`

```lean
theorem dm_or {p q : Prop} : ¬ (p ∨ q) ↔ ¬ p ∧ ¬ q :=
  ⟨fun h => ⟨fun hp => h (Or.inl hp), fun hq => h (Or.inr hq)⟩,
   fun h hpq => by
     cases hpq with
     | inl hp => exact h.left hp
     | inr hq => exact h.right hq⟩
```

**Meaning.** "Neither `p` nor `q`" is the same as "not `p` and not `q`".

**Forward direction.** Given `h : ¬(p ∨ q)`, we build a pair. To get `¬ p` we take any `hp : p`, wrap it as `Or.inl hp : p ∨ q`, and feed it to `h` to get `False`. The same works for `q` with `Or.inr`.

**Backward direction.** Given `h : ¬p ∧ ¬q` and `hpq : p ∨ q`, we must produce `False`. We split `hpq` with `cases`. If it was `p`, then `h.left hp` is `False`. If it was `q`, then `h.right hq` is `False`. Both cases end in a contradiction, so the goal is proved. No axioms needed.

### 4.3 Double-negation elimination: `¬¬p → p`

```lean
theorem my_dne {p : Prop} (h : ¬ ¬ p) : p :=
  Minilib.by_contra h

theorem my_dne_long {p : Prop} (h : ¬ ¬ p) : p := by
  cases Minilib.em p with
  | inl hp  => exact hp
  | inr hnp => exact absurd hnp h
```

**Meaning.** If it is impossible for `p` to be false, then `p` is true.

**The long version, case by case.** The axiom `em p` says `p ∨ ¬p`.

- Case `p` holds (`hp : p`): the goal is `p`, so `exact hp` finishes.
- Case `¬p` holds (`hnp : ¬p`): we also have `h : ¬¬p`. `absurd : a → ¬a → b` takes a statement and its negation and proves anything. Here `hnp` is a proof of `¬p`, and `h` is a proof of `¬(¬p)`, so `absurd hnp h` proves the goal `p`.

Both cases are covered, so the theorem is proved. This proof **does** use an axiom: the audit prints `[Minilib.em]`. That matches the book, which explains that `by_contra`, `dne` and `not_not` all depend on `em`, and that `my_dne` is the same statement as `by_contra` written in a different way.

### 4.4 `¬∀` implies `∃¬`

```lean
theorem my_not_forall {α : Type} {P : α → Prop} (h : ¬ ∀ x, P x) : ∃ x, ¬ P x :=
  Minilib.not_forall.mp h
```

**Meaning.** If "everything satisfies `P`" is false, then some particular `x` fails `P`.

The book proves this by applying excluded middle to the statement `∃ x, ¬ P x`. If it is true, we are done. If it is false, then for every `x` the assumption `¬ P x` would give a counterexample, so `P x` holds for all `x` by `dne`, which contradicts `h`. The audit shows it depends on `em`.

This is an important point: constructively you cannot pull out the failing `x` from "not everything works". You need excluded middle to split the cases first.

### 4.5 Second file: more logic, quantifiers and induction (`Homework13More.lean`)

This file proves eleven more statements. Here is what each group proves.

- **Pure function and pair proofs (no axiom):** `my_imp_trans` (chain `p → q` and `q → r`), `my_and_comm`, `my_or_comm`, `my_and_assoc`. Each one only rearranges pairs or composes functions.
- **Quantifiers (no axiom):** `my_forall_and` shows `∀ x, P x ∧ Q x` is equivalent to `(∀ x, P x) ∧ (∀ x, Q x)`. Forward, we need two separate variables `x` (one for each half). Backward, one `x` is fed to both halves. `my_exists_or` shows `∃` distributes over `∨`. A witness is taken out of `∃` with `Exists.elim`, because `∃` has no projection.
- **Classical proofs (need `em`):** `my_demorgan_and` (`¬(p ∧ q) → ¬p ∨ ¬q`). We cannot know which side fails without first asking "is `p` true?", so we split with `em p`. If `p` is false we are done on the left. If `p` is true, then `q` must be false, because `p ∧ q` would contradict the hypothesis. `my_not_imp` (`¬(p → q) → p ∧ ¬q`) is similar.
- **Induction:** `zero_add_ind` proves `0 + n = n` for every natural number `n`, using minilib's `peano_induction`. The proposition `P n` is `0 + n = n`. The base case `0 + 0 = 0` holds by `rfl`. The induction step takes the hypothesis `0 + n = n` and proves `0 + (n+1) = n+1` (here by the `omega` tactic). `double_ind` proves `n + n = 2 * n` the same way. `succ_not_zero` is Peano's third axiom, `n + 1 ≠ 0`.

**Why induction counts as a complete proof.** `peano_induction` says: if `P 0` holds, and `P n` implies `P (n+1)` for every `n`, then `P n` holds for all `n`. We supply exactly those two pieces, so Lean accepts the infinitely many cases `P 0, P 1, P 2, ...` at once. In minilib, `peano_induction` itself needs no axiom, since it comes from `Nat.rec`, which is built into Lean's kernel.

**About the axiom audit here.** The induction proofs use `omega`, a Lean core tactic. The audit therefore shows `propext` and `Quot.sound` (and `succ_not_zero` shows `propext`). These are Lean's own standard axioms, not minilib's `em`. The exact audit output from my run is:

```
'HW13b.my_imp_trans' does not depend on any axioms
'HW13b.my_and_comm' does not depend on any axioms
'HW13b.my_or_comm' does not depend on any axioms
'HW13b.my_and_assoc' does not depend on any axioms
'HW13b.my_forall_and' does not depend on any axioms
'HW13b.my_exists_or' does not depend on any axioms
'HW13b.my_demorgan_and' depends on axioms: [Minilib.em]
'HW13b.my_not_imp' depends on axioms: [Minilib.em]
'HW13b.zero_add_ind' depends on axioms: [propext, Quot.sound]
'HW13b.double_ind' depends on axioms: [propext, Quot.sound]
'HW13b.succ_not_zero' depends on axioms: [propext]
```

## 5. Which proofs need the axiom, and why

I ran `#print axioms` on theorems from minilib and from my file. The results:

| Theorem | Axioms used (from the actual run) | Idea |
|---|---|---|
| `imp_trans` (minilib) | none | chaining two functions |
| `and_comm` (minilib) | none | swapping the two halves of a pair |
| `contraposition` / `HW13.contra` | none | using an implication backwards |
| `demorgan_or` / `HW13.dm_or` | none | case split on a given `p ∨ q` |
| `peano_induction` (minilib) | none | follows from `Nat.rec` |
| `by_contra`, `dne`, `not_not` (minilib) | `em` | needs the case split `p ∨ ¬p` |
| `demorgan_and` (minilib) | `em` | cannot know which side fails without splitting on `p` |
| `not_imp`, `not_forall` (minilib) | `em` | need to decide a statement before extracting a witness |
| `HW13.my_dne`, `my_dne_long`, `my_not_forall` | `em` | same reason |

The pattern: proofs that only **use** assumptions they are given (apply functions, take pairs apart) need no axiom. Proofs that must **decide** a statement that nobody gave us (is `p` true or false?) need excluded middle.

## 6. How the pieces fit together

The book's closing view is that `Logic.lean` is the foundation of the whole library. Later layers (sets, algebra, calculus, probability) use `em`, `by_contra`, `not_forall` and `not_imp` whenever they need a case split or need to unpack a negation. So the small proofs above are not toys: they are the tools used in the larger proofs.

## 7. How to run and check it

```bash
# 1. Install Lean following the manual, then:
git clone https://github.com/ccc-lean/lean-minilib.git
cd lean-minilib
lake build Minilib.Logic          # compiles the library layer used here

# 2. Put Homework13.lean in this folder and check it:
lake env lean Homework13.lean
lake env lean Homework13More.lean
```

Actual output from my run:

```
'HW13.contra' does not depend on any axioms
'HW13.dm_or' does not depend on any axioms
'HW13.my_dne' depends on axioms: [Minilib.em]
'HW13.my_dne_long' depends on axioms: [Minilib.em]
'HW13.my_not_forall' depends on axioms: [Minilib.em]
Homework13.lean:51:8: warning: declaration uses `sorry`
'HW13.cheating' depends on axioms: [sorryAx]
```

The only warning is the deliberate `sorry` example at the end. It exists to show what a fake proof looks like in the audit. For a real submission it can be deleted or kept as the demonstration.

## 8. What I learned

(Write this part yourself in 3-4 sentences. Suggestions: explain in your own words why "the file compiles" is enough to trust a proof; say which proof was easiest to follow and which was hardest; say what surprised you about excluded middle needing to be an axiom.)

## 9. Limitations

- I only studied the **Logic** layer of minilib, not the later layers (sets, algebra, calculus).
- The book version linked in the assignment is described as an older version, so some line-by-line details may differ from the current repository. I checked my claims against the current repository by compiling.
- Lean verifies the proofs, but I rely on the Lean kernel being correct and on the `em` axiom being acceptable. The first is standard practice; the second is the usual classical-logic assumption.
- This README was written with AI help. The compile results are real, but I should be able to explain each proof myself, so I will re-read and re-run them before relying on them.