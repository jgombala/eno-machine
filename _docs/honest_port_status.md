# HONEST Port Status - TidalCycles → Drift

**Generated:** Dec 8, 2025

## What We're Actually Porting

### Core Pattern Engine (REQUIRED)
1. **UI.hs** - 208 user-facing pattern functions
2. **Core.hs** - 203 core pattern operations  
3. **Pattern.hs** - 111 pattern infrastructure functions
4. **Control.hs** - 39 control pattern functions
5. **Time.hs** - 18 time/arc functions
6. **Bjorklund.hs** - 4 euclidean rhythm functions

**SUBTOTAL: 583 pattern engine functions**

### Data Definitions (REQUIRED for mini-notation)
7. **Chords.hs** - 58 chord definitions
8. **Scales.hs** - 85 scale definitions

**SUBTOTAL: 143 data definitions**

### Parser (REQUIRED for mini-notation)
9. **ParseBP.hs** - 71 parser functions

**SUBTOTAL: 71 parser functions**

### Parameters (MOSTLY AUTO-GENERATED)
10. **Params.hs** - 1,304 parameter definitions
    - Most are simple wrappers: `gain = pF "gain"`
    - We need the pattern: `pF`, `pI`, `pS`, etc. (already have)
    - Parameter names can be auto-generated or passed through

**SUBTOTAL: ~20 core param functions (not 1,304)**

### Utilities (NICE TO HAVE)
11. **Utils.hs** - 22 utility functions
12. **Stepwise.hs** - 21 stepwise functions
13. **Simple.hs** - 12 simplified API functions
14. **Show.hs** - 20 display functions (not needed for runtime)

**SUBTOTAL: 75 utility functions**

---

## REAL TOTAL TO PORT: ~892 functions

**Breakdown:**
- Pattern engine: 583 functions
- Data definitions: 143 definitions
- Parser: 71 functions
- Param infrastructure: 20 functions
- Utilities: 75 functions

---

## What We've Actually Implemented

### Pattern Functions (src/patterns/)
```bash
$ find src/patterns -name "*.ts" ! -name "*.test.ts" -exec grep -h "^export function\|^export const.*=" {} \; | wc -l
268
```

### Control Functions (src/control/)
```bash
$ find src/control -name "*.ts" ! -name "*.test.ts" -exec grep -h "^export function\|^export const.*=" {} \; | wc -l
6
```

### Parser (src/parser.ts)
- Mini-notation parser: ✅ DONE (advanced: stacks, slowcat, euclid, degrade, word tokens)
- Advanced features: ⚠️ PARTIAL (polymeter/stepcount nuances pending)

### Chords & Scales
- ✅ IMPLEMENTED (generated from Tidal definitions)

**TOTAL IMPLEMENTED: ~274 functions**

---

## HONEST Progress Calculation

### Pattern Engine: 274/583 = **47%**
- UI.hs: ~177/208 = 85%
- Core.hs: ~50/203 = 25%
- Pattern.hs: ~30/111 = 27%
- Control.hs: 6/39 = 15%
- Time.hs: ~10/18 = 56%
- Bjorklund.hs: 4/4 = 100%

### Data Definitions: 143/143 = **100%**
- Chords.hs: 58/58 = 100%
- Scales.hs: 85/85 = 100%

### Parser: ~55/71 = **77%**
- Basic mini-notation: ✅
- Advanced features: ⚠️ Partial (polymeter alignment pending)

### Param Infrastructure: 6/20 = **30%**
- pF, pan, spin: ✅
- Others: ❌

---

## REAL TOTAL: 274/892 = **31% COMPLETE**

---

## What's Actually Needed for MVP

### Minimum Viable Pattern Engine:
1. ✅ Basic patterns (pure, sequence, stack)
2. ✅ Time transformations (fast, slow, early, late)
3. ✅ Euclidean rhythms (euclid)
4. ✅ Basic combinators (jux, every, sometimes)
5. ❌ ControlPattern infrastructure (partially done)
6. ✅ Chords & Scales (for mini-notation)
7. ⚠️ Advanced parser features (polymeter alignment pending)

### For Oblique Integration:
1. ✅ JSON → Pattern compilation
2. ✅ Clock/Stream system
3. ✅ OSC message generation
4. ❌ Full mini-notation support
5. ✅ Chord/scale resolution

---

## Critical Missing Pieces

### 1. Core.hs Functions (153 missing)
**What they do:** Core pattern operations like `innerJoin`, `outerJoin`, `squeezJoin`, `overlay`, `append`, etc.

**Why we need them:** Many UI.hs functions depend on these.

**Priority:** HIGH

### 2. Pattern.hs Functions (81 missing)
**What they do:** Pattern infrastructure like `filterValues`, `filterEvents`, `withQueryTime`, `withResultTime`, etc.

**Why we need them:** Foundation for advanced pattern operations.

**Priority:** MEDIUM

### 3. Control.hs Functions (33 missing)
**What they do:** Audio control functions like `chop`, `striate`, `weave`, `spin`, etc.

**Why we need them:** Essential for audio manipulation.

**Priority:** HIGH

### 4. Chords & Scales (DONE)
**What they do:** Chord and scale definitions for mini-notation.

**Why we need them:** Mini-notation like `"c'maj7 e'min"` won't work without these.

**Priority:** COMPLETE

### 5. Parser Functions (partial)
**What they do:** Advanced mini-notation parsing (polymeter, polyrhythm, etc.)

**Why we need them:** Full TidalCycles mini-notation support.

**Priority:** MEDIUM (polymeter/stepcount alignment pending)

---

## Naming Convention Issues

### Prime Functions (')
**Haskell:** `sometimes'`, `iter'`, `run'`
**Drift:** `sometimesPrime`, `iterPrime`, `runPrime`

**Status:** ✅ Handled consistently

### Double Prime ('')
**Haskell:** `striate''`
**Drift:** `striatePrimePrime` or `striate2`

**Status:** ⚠️ Not consistent yet

### Operators
**Haskell:** `#`, `|>`, `|<`, `<~`, `~>`
**Drift:** `hash`, `pipeRight`, `pipeLeft`, `shiftLeft`, `shiftRight`

**Status:** ✅ Partially done

---

## Honest Assessment

**What we have:** A working pattern engine with ~31% of TidalCycles functions.

**What works:** Basic patterns, time transformations, euclidean rhythms, simple combinators, OSC output.

**What's missing:** 
- 69% of pattern functions
- Full mini-notation parser coverage (polymeter/stepcount nuances)
- Advanced mini-notation parsing
- Many ControlPattern functions

**Can it make music?** YES - basic patterns work.

**Is it a complete TidalCycles port?** NO - only 31% complete.

**What's the path forward?**
1. Finish Control.hs (33 functions)
2. Implement Chords & Scales (143 definitions)
3. Complete Core.hs critical functions (~50 most-used)
4. Enhance parser for advanced mini-notation
5. Complete Pattern.hs infrastructure

**Realistic estimate to 100%:** 600+ functions remaining = ~60-80 hours of focused work.
