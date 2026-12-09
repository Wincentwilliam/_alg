/-
  Hilbert's Foundations of Geometry, Group I: axioms of incidence (plane version).
  NOTE: written with the help of an AI assistant (Claude); every theorem is checked by Lean.

  Points and lines are two types.  `Incident A l` means "point A lies on line l".
  The axioms are fields of a class, so every theorem below is proved FROM them
  (as hypotheses), without adding any new Lean `axiom`.
-/
namespace Hilbert

class IncidenceGeometry (Pt : Type) (Ln : outParam Type) where
  Incident : Pt → Ln → Prop
  /-- I.1  Two distinct points lie on a line. -/
  I1  : ∀ {A B : Pt}, A ≠ B → ∃ l : Ln, Incident A l ∧ Incident B l
  /-- I.2  Two distinct points lie on at most one line. -/
  I2  : ∀ {A B : Pt} {l m : Ln}, A ≠ B →
          Incident A l → Incident B l → Incident A m → Incident B m → l = m
  /-- I.3a  Every line has at least two points. -/
  I3a : ∀ l : Ln, ∃ A B : Pt, A ≠ B ∧ Incident A l ∧ Incident B l
  /-- I.3b  There are three distinct points that do not lie on one line. -/
  I3b : ∃ A B C : Pt, A ≠ B ∧ A ≠ C ∧ B ≠ C ∧
          ¬ ∃ l : Ln, Incident A l ∧ Incident B l ∧ Incident C l

export IncidenceGeometry (Incident I1 I2 I3a I3b)

variable {Pt Ln : Type} [IncidenceGeometry Pt Ln]

/-- Three points are collinear when one line contains all of them. -/
def Collinear (A B C : Pt) : Prop :=
  ∃ l : Ln, Incident A l ∧ Incident B l ∧ Incident C l

theorem collinear_swap12 {A B C : Pt} : Collinear A B C → Collinear B A C :=
  fun ⟨l, a, b, c⟩ => ⟨l, b, a, c⟩

theorem collinear_swap23 {A B C : Pt} : Collinear A B C → Collinear A C B :=
  fun ⟨l, a, b, c⟩ => ⟨l, a, c, b⟩

theorem collinear_swap13 {A B C : Pt} : Collinear A B C → Collinear C B A :=
  fun ⟨l, a, b, c⟩ => ⟨l, c, b, a⟩

/-- Theorem 1 (Hilbert): two distinct lines have at most one common point. -/
theorem eq_of_common_points {A B : Pt} {l m : Ln} (hlm : l ≠ m)
    (hAl : Incident A l) (hAm : Incident A m)
    (hBl : Incident B l) (hBm : Incident B m) : A = B := by
  by_cases h : A = B
  · exact h
  · exact absurd (I2 h hAl hBl hAm hBm) hlm

/-- Every point lies on some line. -/
theorem exists_line_through (A : Pt) : ∃ l : Ln, Incident A l := by
  obtain ⟨X, Y, _, hXY, _, _, _⟩ := I3b (Pt := Pt)
  by_cases h : A = X
  · subst h
    obtain ⟨l, hl, _⟩ := I1 hXY
    exact ⟨l, hl⟩
  · obtain ⟨l, hl, _⟩ := I1 h
    exact ⟨l, hl⟩

/-- For every line there is a point that is not on it. -/
theorem exists_point_off_line (l : Ln) : ∃ P : Pt, ¬ Incident P l := by
  obtain ⟨X, Y, Z, _, _, _, hnc⟩ := I3b (Pt := Pt)
  by_cases hX : Incident X l
  · by_cases hY : Incident Y l
    · by_cases hZ : Incident Z l
      · exact absurd ⟨l, hX, hY, hZ⟩ hnc
      · exact ⟨Z, hZ⟩
    · exact ⟨Y, hY⟩
  · exact ⟨X, hX⟩

/-- A point repeated is still collinear with any other point. -/
theorem collinear_dup (A B : Pt) : Collinear A A B := by
  by_cases h : A = B
  · subst h
    obtain ⟨l, hl⟩ := exists_line_through (Pt := Pt) A
    exact ⟨l, hl, hl, hl⟩
  · obtain ⟨l, ha, hb⟩ := I1 h
    exact ⟨l, ha, ha, hb⟩

/-- Non-collinear points are pairwise distinct. -/
theorem ne_of_not_collinear_12 {A B C : Pt} (h : ¬ Collinear A B C) : A ≠ B := by
  intro hAB
  subst hAB
  exact h (collinear_dup A C)

theorem ne_of_not_collinear_13 {A B C : Pt} (h : ¬ Collinear A B C) : A ≠ C := by
  intro hAC
  subst hAC
  exact h (collinear_swap23 (collinear_dup A B))

theorem ne_of_not_collinear_23 {A B C : Pt} (h : ¬ Collinear A B C) : B ≠ C := by
  intro hBC
  subst hBC
  exact h (collinear_swap13 (collinear_dup B A))

/-- If A ≠ B are on line l and A, B, C are collinear, then C is on l too. -/
theorem incident_of_collinear {A B C : Pt} {l : Ln} (hAB : A ≠ B)
    (hA : Incident A l) (hB : Incident B l) (hc : Collinear A B C) : Incident C l := by
  obtain ⟨m, ha, hb, hcm⟩ := hc
  have : l = m := I2 hAB hA hB ha hb
  subst this
  exact hcm

end Hilbert