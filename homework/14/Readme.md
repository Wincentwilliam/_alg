# Homework 14: Hilbert's Foundations of Geometry in Lean

Name: 洪偉升
Department: 資訊工程學系
Student ID: 111310523
Class: Introduction to Algorithms

> **AI-use disclosure.** This project (all `.lean` files and this README) was written with the help of an AI assistant (Claude, by Anthropic), as the assignment suggests ("use AI"). I compiled the project with **Lean 4.36.0** (the same version as minilib) and every output quoted below is real output from that build. The AI-generated work is my responsibility to understand, so section 9 lists what I should be able to explain.

---

## 1. The assignment

Week 14: use Lean to build a project. I chose **option 2**: *build the axioms and theorems of Hilbert's foundations of geometry* (the "hard" option).

In Hilbert's *Grundlagen der Geometrie* (1899), geometry is built from undefined notions (points, lines, "lies on", "between", "congruent") and a short list of axioms. Everything else must be **proved** from those axioms alone, with no appeal to pictures. This is exactly what Lean is good at: Lean checks that each step really follows.

## 2. What I built

A small Lean project (plane geometry, Lean core only, no Mathlib):

| File | Content |
|---|---|
| `Hilbert/Incidence.lean` | Group I: axioms of incidence, and 11 theorems |
| `Hilbert/Order.lean` | Group II: axioms of order (betweenness, Pasch), and 12 theorems |
| `Hilbert/Congruence.lean` | Group III: congruence of segments, and 8 theorems |
| `Hilbert/Parallel.lean` | Group IV: the parallel axiom (Playfair form), and 5 theorems |
| `Hilbert/Plane.lean` | `HilbertPlane`: all groups together, and one theorem that uses them together |
| `Hilbert/Model.lean` | a concrete model (3 points, 3 lines) showing the axioms are not contradictory |
| `Audit.lean` | prints which axioms each theorem depends on |
| `Hilbert.lean`, `lakefile.toml`, `lean-toolchain` | project setup |

About 430 lines in total, with **no `sorry`** anywhere (I searched for it).

## 3. How the axioms are written in Lean

Points and lines are two abstract types `Pt` and `Ln`. Each group of axioms is a **class**, and each axiom is a **field** of the class. A theorem is then proved for every type that satisfies the class, which is exactly "proved from the axioms".

```lean
class IncidenceGeometry (Pt : Type) (Ln : outParam Type) where
  Incident : Pt → Ln → Prop
  I1  : ∀ {A B : Pt}, A ≠ B → ∃ l : Ln, Incident A l ∧ Incident B l
  I2  : ∀ {A B : Pt} {l m : Ln}, A ≠ B → Incident A l → Incident B l →
          Incident A m → Incident B m → l = m
  I3a : ∀ l : Ln, ∃ A B : Pt, A ≠ B ∧ Incident A l ∧ Incident B l
  I3b : ∃ A B C : Pt, A ≠ B ∧ A ≠ C ∧ B ≠ C ∧
          ¬ ∃ l : Ln, Incident A l ∧ Incident B l ∧ Incident C l
```

Groups II, III and IV are classes that `extend` the one before (IV extends only Group I). `HilbertPlane` combines everything.

**Important point.** Hilbert's axioms are *hypotheses*, not new Lean `axiom` declarations. So Lean's audit shows no hidden assumption from geometry. The only axioms it reports are Lean's own standard ones (section 6).

### The axioms, by group

| Axiom | Lean field | Meaning |
|---|---|---|
| I.1 | `I1` | two distinct points lie on a line |
| I.2 | `I2` | two distinct points lie on at most one line |
| I.3a | `I3a` | every line has at least two points |
| I.3b | `I3b` | there are three distinct points not on one line |
| II.1 | `II1` | if B is between A and C: A, B, C are distinct, collinear, and B is between C and A |
| II.2a | `II2a` | between two distinct points there is another point |
| II.2b | `II2b` | a segment can be extended beyond its end |
| II.3 | `II3` | of three points at most one is between the other two |
| II.4 | `II4` | **Pasch's axiom**: a line that enters a triangle through one side leaves through another |
| III.1 | `III1` | a segment can be laid off beyond a point |
| III.2 | `III2a`, `III2b`, `III2c` | a segment is congruent to itself; endpoint order does not matter; if AB ≅ CD and AB ≅ EF then CD ≅ EF |
| III.3 | `III3` | addition of segments |
| IV | `IV` | through a point off a line there is at most one parallel to it |

## 4. The theorems and why they hold

All of these are proved in the files and accepted by Lean.

### Group I (incidence)

| Theorem | Statement | Idea |
|---|---|---|
| `eq_of_common_points` | two distinct lines share at most one point (Hilbert's Theorem 1) | if they shared two different points, I.2 would make the lines equal |
| `exists_line_through` | every point is on some line | use I.1 with one of the three points from I.3b |
| `exists_point_off_line` | every line misses some point | if all three points of I.3b were on `l`, they would be collinear, contradicting I.3b |
| `collinear_dup` | `A, A, B` are collinear | use I.1, or a line through `A` if `A = B` |
| `ne_of_not_collinear_12/13/23` | non-collinear points are pairwise distinct | equal points would be collinear by `collinear_dup` |
| `incident_of_collinear` | if `A ≠ B` are on `l` and `A, B, C` are collinear then `C` is on `l` | the line through them is `l` by I.2 |

### Group II (order)

| Theorem | Statement | Idea |
|---|---|---|
| `between_symm`, `between_ne_*`, `between_collinear` | basic consequences of II.1 | read off from II.1 |
| `not_between_ACB`, `not_between_BAC` | if B is between A and C then neither C is between A and B nor A between B and C | II.3 plus symmetry |
| `incident_of_between`, `incident_of_between_ext` | points between (or beyond) two points of a line are on that line | `incident_of_collinear` |
| `three_points_on_line` | every line has at least 3 points | I.3a gives two, II.2a gives one between them |
| `four_points_on_line` | every line has at least 4 points | add II.2b; the fourth differs from the middle one by II.3 |
| `cevian_exists` | for a triangle `ABC` and `D` between `A` and `B`, `C ≠ D` and a line through `C, D` exists | if `C = D` the triangle would be collinear |

### Group III (congruence of segments)

| Theorem | Statement | Idea |
|---|---|---|
| `cong_symm` | AB ≅ CD implies CD ≅ AB | III.2c applied to AB ≅ CD and AB ≅ AB |
| `cong_trans` | AB ≅ CD and CD ≅ EF imply AB ≅ EF | `cong_symm`, then III.2c |
| `cong_swap_left/right` | endpoint order can be swapped | III.2b and `cong_trans` |
| `double_segment` | every segment AB can be doubled: there is C with B between A and C and AB ≅ BC | III.1 and `cong_symm` |
| `double_respects_cong` | doubling respects congruence | III.3 (segment addition) |
| `lay_off_on_line` | the segment laid off stays on the same line | III.1 and `incident_of_between_ext` |

### Group IV (parallels)

| Theorem | Statement | Idea |
|---|---|---|
| `parallel_symm` | parallel is symmetric | swap the two membership facts |
| `ne_of_parallel` | parallel lines are different lines | every line has a point (I.3a) |
| `not_both_parallel` | two different lines through P cannot both be parallel to `l` | this is axiom IV read backwards |
| `parallel_trans_or_eq` | two lines parallel to a third are equal or parallel (Hilbert) | see below |

### A closer look at three proofs

**Congruence is an equivalence relation (derived, not assumed).** Many textbooks and the reference project `minimath` simply *assume* symmetry and transitivity of congruence. In Hilbert's system they are theorems. From the axiom "if AB ≅ CD and AB ≅ EF then CD ≅ EF" and "AB ≅ AB":

- symmetry: take `AB ≅ CD` and `AB ≅ AB`, the axiom gives `CD ≅ AB`;
- transitivity: from `AB ≅ CD` get `CD ≅ AB`, then with `CD ≅ EF` the axiom gives `AB ≅ EF`.

```lean
theorem cong_symm {A B C D : Pt} (h : Cong A B C D) : Cong C D A B :=
  III2c h (III2a A B)

theorem cong_trans {A B C D E F : Pt} (h1 : Cong A B C D) (h2 : Cong C D E F) :
    Cong A B E F :=
  III2c (cong_symm h1) h2
```

**A line has at least four points.** Take two points `A ≠ C` on `l` (I.3a). II.2a gives `B` with `Between A B C`. II.2b gives `D` with `Between A C D`. All of them are on `l` because betweenness implies collinearity and a line is determined by two points (I.2). `A, B, C` are pairwise distinct by II.1, and `D` is distinct from `A, C` by II.1. For `D ≠ B`: if `D = B` we would have both `Between A B C` and `Between A C B`, and II.3 forbids that. So the four points are distinct.

**Parallel lines (Hilbert's theorem).** Let `l ∥ m` and `n ∥ m`. Either `l` and `n` have a common point `X` or they do not. If not, then `l ∥ n`. If yes, then `X` is not on `m` (otherwise `l` and `m` would meet), and both `l` and `n` go through `X` and are parallel to `m`. By axiom IV they are equal.

## 5. The model: the axioms are not contradictory

An axiom system is only useful if it can be satisfied. `Hilbert/Model.lean` gives a concrete example, the **triangle plane**: points `0, 1, 2`, and line `i` is the set of the two points other than `i` (so "p is on l" means `p ≠ l`).

```lean
instance triangleIncidence : IncidenceGeometry (Fin 3) (Fin 3) where
  Incident p l := p ≠ l
  I1  := by decide
  I2  := by decide
  I3a := by decide
  I3b := by decide
```

Lean checks all four incidence axioms by computation (`decide`). It also proves that this model satisfies Playfair's axiom (IV): in the triangle any two lines meet, so no parallel lines exist and the "at most one parallel" condition holds vacuously. So **Groups I and IV have a model**, which means they cannot lead to a contradiction.

I did *not* build a model for Groups II and III, since it needs an ordered structure such as the real plane. That would be future work.

## 6. What "proved" means here, and the axiom audit

A theorem is accepted when Lean's kernel type-checks its proof. There is no `sorry`. To see what each proof relies on, `Audit.lean` uses `#print axioms`. The real output:

```
'Hilbert.eq_of_common_points' depends on axioms: [propext, Classical.choice, Quot.sound]
'Hilbert.exists_line_through' depends on axioms: [propext, Classical.choice, Quot.sound]
'Hilbert.exists_point_off_line' depends on axioms: [propext, Classical.choice, Quot.sound]
'Hilbert.ne_of_not_collinear_12' depends on axioms: [propext, Classical.choice, Quot.sound]
'Hilbert.incident_of_collinear' does not depend on any axioms
'Hilbert.between_symm' does not depend on any axioms
'Hilbert.not_between_ACB' does not depend on any axioms
'Hilbert.three_points_on_line' does not depend on any axioms
'Hilbert.four_points_on_line' does not depend on any axioms
'Hilbert.cevian_exists' does not depend on any axioms
'Hilbert.cong_symm' does not depend on any axioms
'Hilbert.cong_trans' does not depend on any axioms
'Hilbert.double_segment' does not depend on any axioms
'Hilbert.double_respects_cong' does not depend on any axioms
'Hilbert.parallel_symm' does not depend on any axioms
'Hilbert.ne_of_parallel' does not depend on any axioms
'Hilbert.not_both_parallel' does not depend on any axioms
'Hilbert.parallel_trans_or_eq' depends on axioms: [propext, Classical.choice, Quot.sound]
'Hilbert.plane_summary' depends on axioms: [propext, Classical.choice, Quot.sound]
'Hilbert.triangleIncidence' depends on axioms: [propext, Quot.sound]
'Hilbert.triangleEuclidean' depends on axioms: [propext, Quot.sound]
```

How to read it:

- "does not depend on any axioms": the proof uses only the hypotheses (Hilbert's axioms, which are class fields) and pure logic.
- `propext, Classical.choice, Quot.sound` are Lean's three standard axioms. They appear exactly in the proofs that use `by_cases` on a statement such as `A = B` or "do these lines meet?". Points have no decidable equality, so Lean uses classical logic for that case split. This matches Week 13: excluded middle is needed to *decide* a statement nobody gave us.
- Nothing from geometry hides in the list, because the geometry axioms are hypotheses.

## 7. Design decisions and honest limitations

These choices simplify Hilbert's system. I list them so the project is not claiming more than it proves.

1. **Plane geometry only.** Hilbert's Group I also has axioms about planes in space. I use the plane version.
2. **I.3b states "three distinct points not on one line".** The word *distinct* is added. Without it, I would first need a line to exist through any point to prove distinctness.
3. **III.1 uses the extension form.** Hilbert lays a segment on an arbitrary ray. Here the segment is laid beyond `B` on the ray from `A` through `B`. Uniqueness of that point is not asserted (it needs the notion of a ray).
4. **Only segment congruence.** Hilbert's angle-congruence axioms (III.4 to III.6) are not included.
5. **Axiom IV is the "at most one parallel" form.** Existence of a parallel is a theorem in Hilbert's system, but it needs angles, so it is not proved here.
6. **No continuity axioms (Group V).** Archimedes and completeness are missing.
7. **A line has at least four points, not infinitely many.** Hilbert proves infinitely many, but that needs the transitivity of betweenness, which in turn needs a careful Pasch argument.
8. **Hilbert's Theorem 3 is missing**: of three collinear points exactly one is between the other two. I proved the "at most one" half (II.3), not the "at least one" half. The standard proof uses Pasch's axiom several times and is long.

## 8. Comparison with the reference project

The teacher's `minimath` geometry (`geometry/Basic.lean`) is a single `structure Plane` whose fields include incidence, order, congruence and Playfair, and it has about 140 lines. Differences in my version:

| | `minimath` geometry | this project |
|---|---|---|
| organization | one structure | one class per group of axioms, plus `HilbertPlane` |
| symmetry and transitivity of congruence | **assumed** as axioms | **proved** from III.2 |
| betweenness axioms | several separate ones | Hilbert's II.1 to II.4, including **Pasch** |
| segment construction and addition | not present | III.1 and III.3 included, with consequences |
| consistency | none | a concrete model, checked by Lean |
| audit of axioms | none | `Audit.lean` |

## 9. How to run it, and what I should be able to explain

Run it (Windows, VS Code, with Lean installed as in Homework 13):

```powershell
cd "C:\Users\Wincent\Wincent VS Code\_alg\homework\14\hilbert"
lake build
lake env lean Audit.lean
```

`lake build` should end with `Build completed successfully`, and `Audit.lean` prints the list in section 6. In VS Code, open the `hilbert` folder (not a single file) and click a `.lean` file. A red underline means an error, no underline means Lean accepts it.

Because AI helped write this, I should be able to explain at least:

- why axioms are class fields and not Lean `axiom`s;
- the proofs of `cong_symm`, `four_points_on_line` and `parallel_trans_or_eq`;
- why `by_cases` makes the audit show classical axioms;
- what the triangle model shows (that the axioms are not contradictory).

## 10. Reflection

*(Write 3 to 4 sentences yourself. Suggestions: what surprised you about proving things "from nothing but axioms", why deriving `cong_symm` felt different from assuming it, and whether seeing the audit changed how you trust a Lean proof.)*

## 11. References

1. D. Hilbert, *Grundlagen der Geometrie* (Foundations of Geometry), 1899.
2. R. Hartshorne, *Geometry: Euclid and Beyond*, Springer (modern treatment of Hilbert's axioms).
3. `ccc-lean/minimath` (course reference project) and `ccc-lean/lean-minilib` (Week 13).
4. Lean 4 manual: https://lean-lang.org/