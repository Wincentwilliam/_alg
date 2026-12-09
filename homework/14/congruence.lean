/-
  Hilbert's Foundations of Geometry, Group III: axioms of congruence (segments).
  NOTE: written with the help of an AI assistant (Claude); every theorem is checked by Lean.
  `Cong A B C D` means "segment AB is congruent to segment CD".

  Simplification: Hilbert's III.1 is about laying a segment on an arbitrary ray; here we
  use the "extension" form (lay the segment beyond B on the ray from A through B).
  Only segment axioms are included, not angle congruence (III.4 to III.6).
-/
import Hilbert.Order

namespace Hilbert

class CongruenceGeometry (Pt : Type) (Ln : outParam Type) extends OrderGeometry Pt Ln where
  Cong : Pt → Pt → Pt → Pt → Prop
  /-- III.1  Segment construction: a segment can be laid beyond B on the ray A→B. -/
  III1 : ∀ {A B C D : Pt}, A ≠ B → C ≠ D → ∃ E, Between A B E ∧ Cong B E C D
  /-- III.2a  Every segment is congruent to itself. -/
  III2a : ∀ A B : Pt, Cong A B A B
  /-- III.2b  A segment does not depend on the order of its endpoints. -/
  III2b : ∀ A B : Pt, Cong A B B A
  /-- III.2c  Hilbert's III.2: if AB ≅ CD and AB ≅ EF then CD ≅ EF. -/
  III2c : ∀ {A B C D E F : Pt}, Cong A B C D → Cong A B E F → Cong C D E F
  /-- III.3  Addition of segments. -/
  III3 : ∀ {A B C A' B' C' : Pt}, Between A B C → Between A' B' C' →
          Cong A B A' B' → Cong B C B' C' → Cong A C A' C'

export CongruenceGeometry (Cong III1 III2a III2b III2c III3)

variable {Pt Ln : Type} [CongruenceGeometry Pt Ln]

/-- Congruence of segments is symmetric (DERIVED, not assumed). -/
theorem cong_symm {A B C D : Pt} (h : Cong A B C D) : Cong C D A B :=
  III2c h (III2a A B)

/-- Congruence of segments is transitive (DERIVED, not assumed). -/
theorem cong_trans {A B C D E F : Pt} (h1 : Cong A B C D) (h2 : Cong C D E F) :
    Cong A B E F :=
  III2c (cong_symm h1) h2

theorem cong_refl (A B : Pt) : Cong A B A B := III2a A B

/-- Swapping the endpoints of the first segment. -/
theorem cong_swap_left {A B C D : Pt} (h : Cong A B C D) : Cong B A C D :=
  cong_trans (III2b B A) h

/-- Swapping the endpoints of the second segment. -/
theorem cong_swap_right {A B C D : Pt} (h : Cong A B C D) : Cong A B D C :=
  cong_trans h (III2b C D)

/-- Every segment AB can be doubled: there is C with B between A and C and AB ≅ BC. -/
theorem double_segment {A B : Pt} (h : A ≠ B) :
    ∃ C : Pt, Between A B C ∧ Cong A B B C := by
  obtain ⟨E, hE, hcong⟩ := III1 h h
  exact ⟨E, hE, cong_symm hcong⟩

/-- Doubling respects congruence: if AB ≅ A'B' and both are doubled, the doubles are congruent. -/
theorem double_respects_cong {A B C A' B' C' : Pt}
    (hABC : Between A B C) (hA'B'C' : Between A' B' C')
    (hd : Cong A B B C) (hd' : Cong A' B' B' C') (hAB : Cong A B A' B') :
    Cong A C A' C' := by
  have hBC : Cong B C B' C' :=
    cong_trans (cong_trans (cong_symm hd) hAB) hd'
  exact III3 hABC hA'B'C' hAB hBC

/-- A segment of any given length can be laid off beyond B on the line through A and B. -/
theorem lay_off_on_line {A B C D : Pt} {l : Ln} (hAB : A ≠ B) (hCD : C ≠ D)
    (hA : Incident A l) (hB : Incident B l) :
    ∃ E : Pt, Incident E l ∧ Between A B E ∧ Cong B E C D := by
  obtain ⟨E, hE, hc⟩ := III1 hAB hCD
  exact ⟨E, incident_of_between_ext hA hB hE, hE, hc⟩

end Hilbert