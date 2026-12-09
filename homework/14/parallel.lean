/-
  Hilbert's Foundations of Geometry, Group IV: the axiom of parallels (Playfair form).
  NOTE: written with the help of an AI assistant (Claude); every theorem is checked by Lean.
-/
import Hilbert.Incidence

namespace Hilbert

/-- Two lines are parallel when they have no point in common. -/
def Parallel (Pt : Type) {Ln : Type} [IncidenceGeometry Pt Ln] (l m : Ln) : Prop :=
  ¬ ∃ X : Pt, Incident X l ∧ Incident X m

class EuclideanGeometry (Pt : Type) (Ln : outParam Type) extends IncidenceGeometry Pt Ln where
  /-- IV  Through a point P not on l there is at most one line parallel to l. -/
  IV : ∀ {P : Pt} {l m n : Ln}, ¬ Incident P l → Incident P m → Incident P n →
         Parallel Pt m l → Parallel Pt n l → m = n

export EuclideanGeometry (IV)

section
variable {Pt Ln : Type} [IncidenceGeometry Pt Ln]

theorem parallel_symm {l m : Ln} (h : Parallel Pt l m) : Parallel Pt m l :=
  fun ⟨X, hm, hl⟩ => h ⟨X, hl, hm⟩

/-- A line is never parallel to itself (every line has a point). -/
theorem parallel_irrefl (l : Ln) : ¬ Parallel Pt l l := by
  intro h
  obtain ⟨A, _, _, hA, _⟩ := I3a (Pt := Pt) l
  exact h ⟨A, hA, hA⟩

/-- Parallel lines are different lines. -/
theorem ne_of_parallel {l m : Ln} (h : Parallel Pt l m) : l ≠ m := by
  intro hlm
  subst hlm
  exact parallel_irrefl l h
end

section
variable {Pt Ln : Type} [EuclideanGeometry Pt Ln]

/-- Two different lines through P cannot both be parallel to l. -/
theorem not_both_parallel {P : Pt} {l m n : Ln} (hP : ¬ Incident P l)
    (hm : Incident P m) (hn : Incident P n) (hmn : m ≠ n) :
    ¬ (Parallel Pt m l ∧ Parallel Pt n l) :=
  fun ⟨h1, h2⟩ => hmn (IV hP hm hn h1 h2)

/-- Hilbert's theorem: two lines parallel to a third are equal or parallel to each other. -/
theorem parallel_trans_or_eq {l m n : Ln} (hl : Parallel Pt l m) (hn : Parallel Pt n m) :
    l = n ∨ Parallel Pt l n := by
  by_cases h : ∃ X : Pt, Incident X l ∧ Incident X n
  · left
    obtain ⟨X, hXl, hXn⟩ := h
    have hXm : ¬ Incident X m := fun hXm => hl ⟨X, hXl, hXm⟩
    exact IV hXm hXl hXn hl hn
  · right
    exact h
end

end Hilbert