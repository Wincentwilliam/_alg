/-
  A Hilbert plane: all four groups of axioms together.
  NOTE: written with the help of an AI assistant (Claude).
-/
import Hilbert.Congruence
import Hilbert.Parallel

namespace Hilbert

/-- Groups I, II, III (segments) and IV in one class. -/
class HilbertPlane (Pt : Type) (Ln : outParam Type)
    extends CongruenceGeometry Pt Ln, EuclideanGeometry Pt Ln

variable {Pt Ln : Type} [HilbertPlane Pt Ln]

/-- The theorems of all groups can be used together in a Hilbert plane.
    Here: a line has four points (Groups I and II), and for two parallels to a
    third line we get "equal or parallel" (Groups I and IV). -/
theorem plane_summary (l m n : Ln) :
    (∃ A B C D : Pt, A ≠ B ∧ A ≠ C ∧ A ≠ D ∧ B ≠ C ∧ B ≠ D ∧ C ≠ D ∧
        Incident A l ∧ Incident B l ∧ Incident C l ∧ Incident D l) ∧
    (Parallel Pt l m → Parallel Pt n m → l = n ∨ Parallel Pt l n) :=
  ⟨four_points_on_line l, parallel_trans_or_eq⟩

end Hilbert