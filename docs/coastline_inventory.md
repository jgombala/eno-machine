# Coastline Function Inventory

**Generated:** Dec 8, 2025

## Functions Required by Coastline

### ✅ HAVE (Verified in codebase)

#### Signal Generators
- ✅ `sine` - src/patterns/signals.ts
- ✅ `saw` - src/patterns/signals.ts
- ✅ `rand` - src/patterns/signals.ts
- ✅ `perlin` - src/patterns/signals.ts
- ✅ `range` - src/patterns/signals.ts

#### Structure Functions
- ✅ `struct` - src/patterns/filters.ts
- ✅ `mask` - src/patterns/filters.ts
- ✅ `segment` - src/patterns/transformations.ts
- ✅ `chunk` - src/patterns/chunking.ts (and transformations.ts)
- ✅ `ply` - src/patterns/transformations.ts

#### Probabilistic
- ✅ `rarely` - src/patterns/probabilistic.ts

#### Time Transformations
- ✅ `slow` - src/patterns/primitives.ts
- ✅ `fast` - src/patterns/primitives.ts
- ✅ `early` - src/patterns/primitives.ts
- ✅ `late` - src/patterns/primitives.ts

#### Arithmetic
- ✅ `add` (for offset) - src/patterns/arithmetic.ts
- ✅ `multiply` - src/patterns/arithmetic.ts
- ✅ `divide` - src/patterns/arithmetic.ts

### ❌ MISSING (Need to implement or find)

#### Chord/Scale System
- ❌ `chord()` - Parse chord names to MIDI arrays
- ❌ `chordTable` - Lookup table for chord definitions
- ❌ Chord definitions (Bbm9, Fm9, etc.) - 58 chords from Chords.hs

#### Voice Leading
- ❌ `voicing()` - Apply voice leading algorithm
- ❌ `anchor()` - Set root note
- ❌ `mode()` - Apply scale/mode

#### Pattern Combinators
- ❌ `set()` - Set pattern values from another pattern
- ❌ `clip()` - Amplitude clipping

#### Audio Parameters
- ❌ `phaser()` - Phaser effect parameter
- ❌ `size()` - Reverb size parameter
- ❌ `lpf()` - Low-pass filter (parameter, not function)
- ❌ `lpq()` - Filter resonance (parameter, not function)
- ❌ `fm()` - FM synthesis (parameter, not function)

#### Mini-Notation Features
- ❌ Euclidean rhythms: `(x,y)` notation
- ❌ Chord name parsing: `"Bbm9"`
- ⚠️ Nested alternations: `<a <b c>>` (may already work)
- ⚠️ Polymeter: `[a b, c d]` (may already work)

---

## Implementation Priority

### Phase 1: Core Missing Functions (HIGH PRIORITY)
**Estimated: 8-12 hours**

1. **`chord()` function** (2 hours)
   - Parse chord name string
   - Look up in chord table
   - Return MIDI note array
   - Check: Does this exist in primitives.ts or elsewhere?

2. **Chord definitions** (3 hours)
   - Port 58 chord definitions from Chords.hs
   - Create TypeScript chord table
   - Check: Is there a chords.ts file we missed?

3. **`set()` function** (1 hour)
   - Combine patterns (like `#` operator)
   - Check: Is this `hash()` in control.ts?

4. **`clip()` function** (1 hour)
   - Amplitude clipping transformation
   - Check: Does this exist in filters.ts or transformations.ts?

5. **Euclidean rhythm parser** (2 hours)
   - Add `(x,y)` notation to mini-notation parser
   - Uses existing `euclid()` function
   - Check: Parser already supports this?

### Phase 2: Voice Leading (MEDIUM PRIORITY)
**Estimated: 6-10 hours**

6. **`voicing()` function** (4 hours)
   - Voice leading algorithm
   - Check: Is there a voicing.ts file?

7. **`anchor()` function** (2 hours)
   - Set root note for voicing
   - Check: Related to `mode()` or `scale()`?

8. **`mode()` function** (2 hours)
   - Apply scale/mode to pattern
   - Check: Is there a scales.ts file?

### Phase 3: Parameters (LOW PRIORITY)
**Estimated: 2 hours**

9. **Audio parameter names** (2 hours)
   - Add to parameter enum/schema
   - These are just pass-through to SuperDirt
   - Check: Are these already in schema?

---

## Search Strategy

Before implementing ANY function, search for:

1. **Exact function name:**
   ```bash
   grep -r "export function FUNCNAME" src/
   ```

2. **Similar function names:**
   ```bash
   grep -r "FUNCNAME\|funcname\|FuncName" src/
   ```

3. **In specific files:**
   - `primitives.ts` - Core pattern functions
   - `combinators.ts` - Pattern combinators
   - `transformations.ts` - Pattern transformations
   - `filters.ts` - Filtering functions
   - `control.ts` - Control pattern functions
   - `signals.ts` - Signal generators
   - `arithmetic.ts` - Arithmetic operators

4. **Check test files:**
   ```bash
   grep -r "FUNCNAME" src/**/*.test.ts
   ```

---

## Verification Checklist

For each function in Coastline JSON:

- [ ] `struct` - ✅ FOUND in filters.ts
- [ ] `mask` - ✅ FOUND in filters.ts
- [ ] `offset` - ⚠️ CHECK if `add()` + `pure()` works
- [ ] `voicing` - ❌ NOT FOUND
- [ ] `set` - ⚠️ CHECK if `hash()` in control.ts
- [ ] `mode` - ❌ NOT FOUND
- [ ] `anchor` - ❌ NOT FOUND
- [ ] `segment` - ✅ FOUND in transformations.ts
- [ ] `clip` - ⚠️ CHECK filters.ts
- [ ] `rarely` - ✅ FOUND in probabilistic.ts
- [ ] `ply` - ✅ FOUND in transformations.ts
- [ ] `chunk` - ✅ FOUND in chunking.ts
- [ ] `chord` - ❌ NOT FOUND
- [ ] `sine` - ✅ FOUND in signals.ts
- [ ] `perlin` - ✅ FOUND in signals.ts
- [ ] `rand` - ✅ FOUND in signals.ts
- [ ] `range` - ✅ FOUND in signals.ts
- [ ] `slow` - ✅ FOUND in primitives.ts
- [ ] `fast` - ✅ FOUND in primitives.ts
- [ ] `early` - ✅ FOUND in primitives.ts
- [ ] `late` - ✅ FOUND in primitives.ts
- [ ] `size` - ⚠️ CHECK if parameter only

---

## Next Actions

1. **Run search commands** to verify what exists
2. **Run Coastline benchmark** to see what actually fails
3. **Implement only missing functions** (don't duplicate)
4. **Test each function** with Coastline benchmark
5. **Update this inventory** as we find/implement functions
