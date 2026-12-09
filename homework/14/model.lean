/-
  A concrete model: the "triangle plane" with 3 points and 3 lines.
  It shows that the incidence axioms (Group I) and Playfair's axiom (Group IV)
  are consistent: they have a real model, so they are not contradictory.
  NOTE: written with the help of an AI assistant (Claude).

  Points are 0, 1, 2.  Line i is the set of the two points different from i.
  So "point p is on line l" means p ≠ l.
-/
import Hilbert.Parallel

namespace Hilbert

instance triangleIncidence : IncidenceGeometry (Fin 3) (Fin 3) where
  Incident p l := p ≠ l
  I1  := by decide
  I2  := by decide
  I3a := by decide
  I3b := by decide

/-- In the triangle plane any two lines meet, so no parallels exist at all and
    Playfair's axiom holds (vacuously). -/
instance triangleEuclidean : EuclideanGeometry (Fin 3) (Fin 3) where
  toIncidenceGeometry := triangleIncidence
  IV := by
    intro P l m n _ _ _ hm _
    exfalso
    -- any two lines of the triangle plane have a common point
    have key : ∀ a b : Fin 3, ∃ X : Fin 3, X ≠ a ∧ X ≠ b := by decide
    exact hm (key m l)

end Hilbert