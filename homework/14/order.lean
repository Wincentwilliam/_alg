/-
  Hilbert's Foundations of Geometry, Group II: axioms of order (betweenness).
  NOTE: written with the help of an AI assistant (Claude); every theorem is checked by Lean.
  `Between A B C` means "B lies between A and C".
-/
import Hilbert.Incidence

namespace Hilbert

class OrderGeometry (Pt : Type) (Ln : outParam Type) extends IncidenceGeometry Pt Ln where
  Between : Pt → Pt → Pt → Prop
  /-- II.1  If B is between A and C, the three points are distinct, collinear,
      and B is also between C and A. -/
  II1 : ∀ {A B C : Pt}, Between A B C →
          A ≠ B ∧ A ≠ C ∧ B ≠ C ∧ Collinear A B C ∧ Between C B A
  /-- II.2a  Between two distinct points there is another point. -/
  II2a : ∀ {A C : Pt}, A ≠ C → ∃ B, Between A B C
  /-- II.2b  Every segment can be extended beyond its end. -/
  II2b : ∀ {A C : Pt}, A ≠ C → ∃ D, Between A C D
  /-- II.3  Of three points, at most one is between the other two
      (stated for the two cyclic rotations). -/
  II3 : ∀ {A B C : Pt}, Between A B C → ¬ Between B C A ∧ ¬ Between C A B
  /-- II.4  Pasch's axiom: a line entering a triangle through one side
      (and missing all vertices) leaves through another side. -/
  II4 : ∀ {A B C : Pt} {l : Ln}, ¬ Collinear A B C →
          ¬ Incident A l → ¬ Incident B l → ¬ Incident C l →
          (∃ D, Incident D l ∧ Between A D B) →
          (∃ D, Incident D l ∧ Between A D C) ∨ (∃ D, Incident D l ∧ Between B D C)

export OrderGeometry (Between II1 II2a II2b II3 II4)

variable {Pt Ln : Type} [OrderGeometry Pt Ln]

theorem between_symm {A B C : Pt} (h : Between A B C) : Between C B A :=
  (II1 h).2.2.2.2

theorem between_ne_left {A B C : Pt} (h : Between A B C) : A ≠ B := (II1 h).1
theorem between_ne_ends {A B C : Pt} (h : Between A B C) : A ≠ C := (II1 h).2.1
theorem between_ne_right {A B C : Pt} (h : Between A B C) : B ≠ C := (II1 h).2.2.1

theorem between_collinear {A B C : Pt} (h : Between A B C) : Collinear A B C :=
  (II1 h).2.2.2.1

/-- Theorem (Hilbert): if B is between A and C, then C is not between A and B. -/
theorem not_between_ACB {A B C : Pt} (h : Between A B C) : ¬ Between A C B :=
  fun h' => (II3 h).1 (between_symm h')

/-- Theorem (Hilbert): if B is between A and C, then A is not between B and C. -/
theorem not_between_BAC {A B C : Pt} (h : Between A B C) : ¬ Between B A C :=
  fun h' => (II3 h).2 (between_symm h')

/-- A point between two points of a line is on that line. -/
theorem incident_of_between {A B C : Pt} {l : Ln} (hA : Incident A l)
    (hC : Incident C l) (h : Between A B C) : Incident B l :=
  incident_of_collinear (between_ne_ends h) hA hC (collinear_swap23 (between_collinear h))

/-- A point beyond the end of a segment lies on the line of the segment. -/
theorem incident_of_between_ext {A B C : Pt} {l : Ln} (hA : Incident A l)
    (hB : Incident B l) (h : Between A B C) : Incident C l :=
  incident_of_collinear (between_ne_left h) hA hB (between_collinear h)

/-- Every line contains at least three distinct points. -/
theorem three_points_on_line (l : Ln) :
    ∃ A B C : Pt, A ≠ B ∧ A ≠ C ∧ B ≠ C ∧
      Incident A l ∧ Incident B l ∧ Incident C l := by
  obtain ⟨A, C, hAC, hA, hC⟩ := I3a (Pt := Pt) l
  obtain ⟨B, hABC⟩ := II2a hAC
  exact ⟨A, B, C, between_ne_left hABC, hAC, between_ne_right hABC,
    hA, incident_of_between hA hC hABC, hC⟩

/-- Every line contains at least four distinct points (a first step toward
    Hilbert's theorem that a line has infinitely many points). -/
theorem four_points_on_line (l : Ln) :
    ∃ A B C D : Pt, A ≠ B ∧ A ≠ C ∧ A ≠ D ∧ B ≠ C ∧ B ≠ D ∧ C ≠ D ∧
      Incident A l ∧ Incident B l ∧ Incident C l ∧ Incident D l := by
  obtain ⟨A, C, hAC, hA, hC⟩ := I3a (Pt := Pt) l
  obtain ⟨B, hABC⟩ := II2a hAC
  obtain ⟨D, hACD⟩ := II2b hAC
  have hBD : B ≠ D := by
    intro hBD
    subst hBD
    exact not_between_ACB hABC hACD
  exact ⟨A, B, C, D,
    between_ne_left hABC, hAC, (II1 hACD).2.1, between_ne_right hABC, hBD,
    (II1 hACD).2.2.1,
    hA, incident_of_between hA hC hABC, hC, incident_of_between_ext hA hC hACD⟩

/-- Using Group I and II together: if D is strictly between A and B of a triangle ABC,
    then the vertex C is different from D, so a line through C and D exists. -/
theorem cevian_exists {A B C D : Pt} (hABC : ¬ Collinear A B C) (hD : Between A D B) :
    C ≠ D ∧ ∃ l : Ln, Incident C l ∧ Incident D l := by
  have hCD : C ≠ D := by
    intro h
    subst h
    exact hABC (collinear_swap23 (between_collinear hD))
  exact ⟨hCD, I1 hCD⟩

end Hilbert