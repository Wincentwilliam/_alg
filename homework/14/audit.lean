/-
  Axiom audit: run with   lake env lean Audit.lean
  Hilbert's axioms are hypotheses (fields of the classes), NOT Lean axioms, so the lists
  below show only Lean's own standard axioms (or none).
  NOTE: written with the help of an AI assistant (Claude).
-/
import Hilbert
open Hilbert

-- Group I
#print axioms eq_of_common_points
#print axioms exists_line_through
#print axioms exists_point_off_line
#print axioms ne_of_not_collinear_12
#print axioms incident_of_collinear
-- Group II
#print axioms between_symm
#print axioms not_between_ACB
#print axioms three_points_on_line
#print axioms four_points_on_line
#print axioms cevian_exists
-- Group III
#print axioms cong_symm
#print axioms cong_trans
#print axioms double_segment
#print axioms double_respects_cong
-- Group IV
#print axioms parallel_symm
#print axioms ne_of_parallel
#print axioms not_both_parallel
#print axioms parallel_trans_or_eq
-- all groups together, and the model
#print axioms plane_summary
#print axioms triangleIncidence
#print axioms triangleEuclidean