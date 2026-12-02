/-
Homework 13, part 2: more proofs from the minilib Logic chapter, plus induction.
NOTE: written with the help of an AI assistant (Claude). Compiled with Lean 4.36.0
and minilib 0.61.0. Check with:   lake env lean Homework13More.lean
-/
import Minilib.Logic

namespace HW13b

/-! ## A. Implication and conjunction/disjunction (no axioms needed) -/

/-- Implication is transitive: chain two functions. -/
theorem my_imp_trans {p q r : Prop} (h1 : p → q) (h2 : q → r) : p → r :=
  fun hp => h2 (h1 hp)

/-- `p ∧ q` and `q ∧ p` are equivalent: swap the two halves of the pair. -/
theorem my_and_comm {p q : Prop} : p ∧ q ↔ q ∧ p :=
  ⟨fun h => ⟨h.right, h.left⟩, fun h => ⟨h.right, h.left⟩⟩

/-- `p ∨ q` and `q ∨ p` are equivalent: `Or.symm` swaps the two cases. -/
theorem my_or_comm {p q : Prop} : p ∨ q ↔ q ∨ p :=
  ⟨Or.symm, Or.symm⟩

/-- Associativity of `∧`: re-bracket a nested pair. -/
theorem my_and_assoc {p q r : Prop} : (p ∧ q) ∧ r ↔ p ∧ (q ∧ r) :=
  ⟨fun h => ⟨h.left.left, h.left.right, h.right⟩,
   fun h => ⟨⟨h.left, h.right.left⟩, h.right.right⟩⟩

/-! ## B. Quantifiers (no axioms needed) -/

/-- `∀` distributes over `∧`.  Forward needs two separate `x`, backward needs one. -/
theorem my_forall_and {α : Type} {P Q : α → Prop} :
    (∀ x, P x ∧ Q x) ↔ (∀ x, P x) ∧ (∀ x, Q x) :=
  ⟨fun h => ⟨fun x => (h x).left, fun x => (h x).right⟩,
   fun h x => ⟨h.left x, h.right x⟩⟩

/-- `∃` distributes over `∨`.  A witness is taken out with `Exists.elim`. -/
theorem my_exists_or {α : Type} {P Q : α → Prop} :
    (∃ x, P x ∨ Q x) ↔ (∃ x, P x) ∨ (∃ x, Q x) :=
  ⟨fun h => Exists.elim h fun x hx =>
      hx.elim (fun hp => Or.inl ⟨x, hp⟩) (fun hq => Or.inr ⟨x, hq⟩),
   fun h => h.elim
      (fun hp => Exists.elim hp fun x hx => ⟨x, Or.inl hx⟩)
      (fun hq => Exists.elim hq fun x hx => ⟨x, Or.inr hx⟩)⟩

/-! ## C. Classical reasoning (these need the axiom `em`) -/

/-- De Morgan for `∧`.  We must first decide whether `p` holds, so we split with `em`. -/
theorem my_demorgan_and {p q : Prop} : ¬ (p ∧ q) → ¬ p ∨ ¬ q := by
  intro h
  cases Minilib.em p with
  | inr hnp => exact Or.inl hnp                -- p is false: left side is true
  | inl hp  => exact Or.inr (fun hq => h ⟨hp, hq⟩)  -- p true, so q must be false

/-- `¬(p → q)` gives `p ∧ ¬q`.  Both halves need a classical step. -/
theorem my_not_imp {p q : Prop} : ¬ (p → q) → p ∧ ¬ q := by
  intro h
  cases Minilib.em p with
  | inl hp  => exact ⟨hp, fun hq => h (fun _ => hq)⟩
  | inr hnp => exact absurd (fun hp => absurd hp hnp) h

/-! ## D. Induction on the natural numbers, via minilib's `peano_induction` -/

/-- `0 + n = n`, by induction.  `P n` is the statement `0 + n = n`. -/
theorem zero_add_ind : ∀ n : Nat, 0 + n = n :=
  Minilib.peano_induction (P := fun n => 0 + n = n)
    rfl                                   -- base case: 0 + 0 = 0
    (fun n ih => by omega)                -- step: from 0 + n = n get 0 + (n+1) = n+1

/-- `n + n = 2 * n`, by induction. -/
theorem double_ind : ∀ n : Nat, n + n = 2 * n :=
  Minilib.peano_induction (P := fun n => n + n = 2 * n)
    rfl
    (fun n ih => by omega)

/-- Peano's third axiom: no number plus one is zero. -/
theorem succ_not_zero (n : Nat) : n + 1 ≠ 0 :=
  Minilib.succ_ne_zero n

/-! ## E. Axiom audit -/
#print axioms my_imp_trans       -- none
#print axioms my_and_comm        -- none
#print axioms my_or_comm         -- none
#print axioms my_and_assoc       -- none
#print axioms my_forall_and      -- none
#print axioms my_exists_or       -- none
#print axioms my_demorgan_and    -- em
#print axioms my_not_imp         -- em
#print axioms zero_add_ind       -- propext, Quot.sound (Lean core axioms, pulled in by `omega`)
#print axioms double_ind         -- propext, Quot.sound (same reason)
#print axioms succ_not_zero      -- propext (from Lean core's Nat.succ_ne_zero)

end HW13b