/-
Homework 13: learning Lean proofs with minilib.
NOTE: this file was written with the help of an AI assistant (Claude).
It uses only Lean core plus Minilib.Logic from https://github.com/ccc-lean/lean-minilib
Check it with:   lake env lean Homework13.lean      (inside the minilib folder)
-/
import Minilib.Logic

namespace HW13

/- Theorem 1: contraposition.  If p -> q, then not q -> not p.
   No axiom needed: it is just function composition. -/
theorem contra {p q : Prop} (h : p → q) : ¬ q → ¬ p :=
  fun hnq hp => hnq (h hp)

/- Theorem 2: De Morgan for "or".  not (p or q)  <->  (not p) and (not q).
   Also axiom-free. -/
theorem dm_or {p q : Prop} : ¬ (p ∨ q) ↔ ¬ p ∧ ¬ q :=
  ⟨fun h => ⟨fun hp => h (Or.inl hp), fun hq => h (Or.inr hq)⟩,
   fun h hpq => by
     cases hpq with
     | inl hp => exact h.left hp
     | inr hq => exact h.right hq⟩

/- Theorem 3: double negation elimination.  not not p -> p.
   This one NEEDS the excluded-middle axiom, because minilib builds it from `em`
   through by_contra. -/
theorem my_dne {p : Prop} (h : ¬ ¬ p) : p :=
  Minilib.by_contra h

/- Theorem 4: the same statement written step by step, to see why it works. -/
theorem my_dne_long {p : Prop} (h : ¬ ¬ p) : p := by
  cases Minilib.em p with
  | inl hp  => exact hp                 -- case 1: p is true, done
  | inr hnp => exact absurd hnp h       -- case 2: p false contradicts h : not not p

/- Theorem 5: ordinary-language example with a predicate.
   "not every x satisfies P"  ->  "some x fails P".  Needs excluded middle. -/
theorem my_not_forall {α : Type} {P : α → Prop} (h : ¬ ∀ x, P x) : ∃ x, ¬ P x :=
  Minilib.not_forall.mp h

/- Axiom audit: Lean tells us exactly what each proof relies on. -/
#print axioms contra          -- expected: does not depend on any axioms
#print axioms dm_or           -- expected: does not depend on any axioms
#print axioms my_dne          -- expected: only the excluded-middle axiom `em`
#print axioms my_dne_long     -- expected: only `em`
#print axioms my_not_forall   -- expected: only `em`

/- Why `sorry` is NOT a proof: Lean accepts it with a warning, but the audit
   shows the hidden axiom `sorryAx`. A real proof never shows it. -/
theorem cheating {p : Prop} : p := sorry
#print axioms cheating        -- expected: sorryAx  (i.e. NOT a real proof)

end HW13