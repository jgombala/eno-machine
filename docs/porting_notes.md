# Porting Notes: Parser, AST, Semantics

## Parser -> AST -> Evaluator
- Parse mini-notation into an explicit AST before evaluation.
- Treat AST shape as part of the spec; add AST snapshot tests.
- Keep grammar extensible for future uzu/mondo syntax.
  - Vortex uses a PEG mini-notation grammar and validates AST shape in tests; this is a good template.

## Semantics Baselines
- Use TimeSpan/Event semantics with exact spans (begin/end, part/whole).
- Intersection rules must be consistent (exclude zero-width endpoints).
- Join/bind order matters for functions like `ply` (test exact spans).
  - Vortex uses rational time (`fractions.Fraction`) with `TimeSpan`/`Event` semantics similar to Tidal.

## Testing Strategy
- Prefer event-trace snapshot tests for canonical patterns.
- Verify exact event counts, spans, and values (no >= assertions).
- Define whether Drift is stepcount-aware and match tests accordingly.
  - Vortex’s test suite compares parser ASTs and pattern behavior; use this as a structure model (not code).

## Reference Sources
- TidalCycles (GPL-3.0): primary behavioral reference.
- Strudel (AGPL-3.0): behavior inspiration only, no copying.
- Vortex (GPL-3.0): feature checklist and testing approach only.

## Feature Checklist (from Vortex, for future Drift parity)
- Polyrhythm `[]`, polymeter `{}`, one-cycle polymeter `<>`.
- Euclid `(k,n[,rot])`.
- Modifiers: fast `*`, slow `/`, repeat `!`, degrade `?`, weight `@`.

## Strudel Behavioral Notes (for inspiration only)
- Mini-notation is PEG-based (`packages/mini/krill.pegjs`) and produces a structured AST.
- Alignment constructs: stack (comma), choose (pipe), feet (dot), polymeter `{}` with `%steps`, and slow-sequence `< >`.
- Element operators include stretch (`*`/`/`), replicate (`!`), Euclid `(p, s[, r])`, degrade (`?`), weight (`@`/`_`), tail (`:`), and range (`..`).
- Core patterns use TimeSpan intersection rules that exclude zero-width overlaps at the end of a non-zero span.
- Step-aware mode tracks steps per cycle and uses LCM when combining patterns.
- Tidal-style infix operators map to core functions with alignment variants (in/out/mix), plus early/late shifts.
