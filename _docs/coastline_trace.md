# Coastline Pattern Trace - Haskell to OSC

**Goal:** Understand the complete execution path from Strudel code → TidalCycles → SuperDirt OSC

## Source Code Analysis

```javascript
// "coastline" @by eddyflux
samples('github:eddyflux/crate')
setcps(.75)
let chords = chord("<Bbm9 Fm9>/4").dict('ireal')
stack(
  stack( // DRUMS
    s("bd").struct("<[x*<1 2> [~@3 x]] x>"),
    s("~ [rim, sd:<2 3>]").room("<0 .2>"),
    n("[0 <1 3>]*<2!3 4>").s("hh"),
    s("rd:<1!3 2>*2").mask("<0 0 1 1>/16").gain(.5)
  ).bank('crate')
  .mask("<[0 1] 1 1 1>/16".early(.5))
  , // CHORDS
  chords.offset(-1).voicing().s("gm_epiano1:1")
  .phaser(4).room(.5)
  , // MELODY
  n("<0!3 1*2>").set(chords).mode("root:g2")
  .voicing().s("gm_acoustic_bass"),
  chords.n("[0 <4 3 <2 5>>*2](<3 5>,8)")
  .anchor("D5").voicing()
  .segment(4).clip(rand.range(.4,.8))
  .room(.75).shape(.3).delay(.25)
  .fm(sine.range(3,8).slow(8))
  .lpf(sine.range(500,1000).slow(8)).lpq(5)
  .rarely(ply("2")).chunk(4, fast(2))
  .gain(perlin.range(.6, .9))
  .mask("<0 1 1 0>/16")
)
.late("[0 .01]*4").late("[0 .01]*2").size(4)
```

---

## Step-by-Step Trace

### 1. Chord Definition
```javascript
let chords = chord("<Bbm9 Fm9>/4").dict('ireal')
```

**Haskell equivalent:**
```haskell
chords :: Pattern ValueMap
chords = chord (parseBP "<Bbm9 Fm9>/4") # dict "ireal"
```

**What happens:**
1. `parseBP "<Bbm9 Fm9>/4"` → Pattern that alternates "Bbm9" and "Fm9" every 4 cycles
2. `chord` → Looks up chord in chord table, returns MIDI note array
   - Bbm9 = [58, 61, 65, 68, 72] (Bb, Db, F, Ab, C)
   - Fm9 = [53, 56, 60, 63, 67] (F, Ab, C, Eb, G)
3. `dict "ireal"` → Applies iReal Pro voicing rules

**Missing in Drift:**
- ❌ Chord table (Chords.hs - 58 chords)
- ❌ `chord()` function
- ❌ `dict()` function
- ❌ Voicing algorithms

---

### 2. Drum Layer - Kick Drum
```javascript
s("bd").struct("<[x*<1 2> [~@3 x]] x>")
```

**Haskell equivalent:**
```haskell
s "bd" # struct (parseBP "<[x*<1 2> [~@3 x]] x>")
```

**What happens:**
1. `parseBP "<[x*<1 2> [~@3 x]] x>"` → Boolean pattern
   - Cycle 1: `[x x]` (2 hits)
   - Cycle 2: `[~ ~ ~ x]` (1 hit at end)
   - Cycle 3: `x` (1 hit)
   - Repeats
2. `struct` → Uses boolean pattern as structure for "bd"
3. `s "bd"` → Sets sample name to "bd"

**Haskell code:**
```haskell
-- From UI.hs
struct :: Pattern Bool -> Pattern a -> Pattern a
struct ps pv = innerJoin $ (\b v -> if b then pure v else silence) <$> ps <*> pv
```

**Missing in Drift:**
- ❌ `struct()` function
- ❌ Boolean patterns in mini-notation
- ⚠️ `innerJoin` (partially implemented)

---

### 3. Chord Layer with Offset
```javascript
chords.offset(-1).voicing().s("gm_epiano1:1")
```

**Haskell equivalent:**
```haskell
(chords # offset (-1)) # voicing # s "gm_epiano1:1"
```

**What happens:**
1. `offset (-1)` → Transpose all notes down 1 semitone
   ```haskell
   offset :: Num a => a -> Pattern a -> Pattern a
   offset n p = p |+| pure n
   ```
2. `voicing()` → Apply voice leading algorithm
3. `s "gm_epiano1:1"` → Set sample to GM electric piano

**Missing in Drift:**
- ✅ `offset()` - Can implement with `add()`
- ❌ `voicing()` - Complex voice leading algorithm
- ❌ GM sample bank support

---

### 4. Complex Melody with Nested Patterns
```javascript
chords.n("[0 <4 3 <2 5>>*2](<3 5>,8)")
  .anchor("D5").voicing()
  .segment(4).clip(rand.range(.4,.8))
```

**Haskell equivalent:**
```haskell
chords 
  # n (parseBP "[0 <4 3 <2 5>>*2](<3 5>,8)")
  # anchor "D5"
  # voicing
  # segment 4
  # clip (rand # range 0.4 0.8)
```

**What happens:**
1. `n "[0 <4 3 <2 5>>*2](<3 5>,8)"` → Note index pattern with euclidean rhythm
   - `[0 <4 3 <2 5>>*2]` → Sequence with nested alternations
   - `(<3 5>,8)` → Euclidean rhythm: 3 or 5 hits in 8 steps
2. `anchor "D5"` → Set root note to D5 (MIDI 74)
3. `voicing` → Apply voice leading
4. `segment 4` → Divide into 4 segments per cycle
5. `clip(rand.range(.4,.8))` → Random amplitude clipping

**Missing in Drift:**
- ❌ Euclidean rhythm in mini-notation `(x,y)`
- ❌ `anchor()` function
- ❌ `segment()` function
- ❌ `clip()` function
- ❌ `rand` signal generator

---

### 5. LFO Modulation
```javascript
.fm(sine.range(3,8).slow(8))
.lpf(sine.range(500,1000).slow(8)).lpq(5)
```

**Haskell equivalent:**
```haskell
# fm (sine # range 3 8 # slow 8)
# lpf (sine # range 500 1000 # slow 8)
# lpq 5
```

**What happens:**
1. `sine` → Continuous sine wave pattern (-1 to 1)
   ```haskell
   sine :: Pattern Double
   sine = sig $ \t -> sin (pi * 2 * fromRational t)
   ```
2. `range 3 8` → Scale to 3-8 range
   ```haskell
   range :: Num a => a -> a -> Pattern a -> Pattern a
   range from to p = (p |*| pure (to - from)) |+| pure from
   ```
3. `slow 8` → Slow down 8x (one cycle = 8 cycles)
4. `fm` → Frequency modulation parameter
5. `lpf` → Low-pass filter cutoff
6. `lpq 5` → Filter resonance

**Missing in Drift:**
- ❌ `sine`, `saw`, `square`, `tri` signal generators
- ❌ `sig()` function for custom signals
- ✅ `range()` - Can implement with arithmetic
- ✅ `slow()` - Already have

---

### 6. Probabilistic Transformations
```javascript
.rarely(ply("2")).chunk(4, fast(2))
```

**Haskell equivalent:**
```haskell
# rarely (ply 2)
# chunk 4 (fast 2)
```

**What happens:**
1. `rarely` → Apply transformation 25% of the time
   ```haskell
   rarely :: (Pattern a -> Pattern a) -> Pattern a -> Pattern a
   rarely = sometimesBy 0.25
   ```
2. `ply 2` → Repeat each event 2 times
3. `chunk 4 (fast 2)` → Divide into 4 chunks, apply `fast 2` to each

**Missing in Drift:**
- ✅ `rarely()` - Already have
- ❌ `ply()` function
- ❌ `chunk()` function

---

### 7. Final OSC Output

**For a single kick drum hit at time 0.0:**

```
OSC Message to 127.0.0.1:57120
Address: /play2
Args:
  - cps: 0.75
  - cycle: 0.0
  - delta: 0.25
  - s: "bd"
  - bank: "crate"
  - gain: 1.0
  - orbit: 0
```

**For the melody with FM modulation at time 0.5:**

```
OSC Message to 127.0.0.1:57120
Address: /play2
Args:
  - cps: 0.75
  - cycle: 0.5
  - delta: 0.125
  - s: "gm_epiano1"
  - n: 1
  - note: 62  (D4 after offset and voicing)
  - fm: 5.3   (sine wave value at this time)
  - lpf: 750  (sine wave value at this time)
  - lpq: 5
  - room: 0.75
  - shape: 0.3
  - delay: 0.25
  - gain: 0.73  (perlin noise value)
  - orbit: 0
```

---

## Critical Missing Functions

### High Priority (Blocks Coastline)
1. **Chord/Scale System** (143 definitions)
   - `chord()`, `scale()`, `chordTable`, `scaleTable`
2. **Signal Generators** (5 functions)
   - `sine`, `saw`, `square`, `tri`, `rand`, `perlin`
3. **Structure Functions** (10 functions)
   - `struct()`, `mask()`, `segment()`, `chunk()`
4. **Voice Leading** (5 functions)
   - `voicing()`, `anchor()`, `mode()`
5. **Audio Effects** (20 functions)
   - `clip()`, `ply()`, `phaser()`, etc.

### Medium Priority
6. **Advanced Mini-Notation** (30 parser features)
   - Euclidean rhythms `(x,y)`
   - Nested alternations `<a <b c>>`
   - Polymeter `[a b c, d e]`
7. **Pattern Combinators** (50 functions)
   - `innerJoin`, `outerJoin`, `squeezJoin`

---

## Architectural Decision Required

**Option A: JSON + Limited Expressiveness**
- Pro: Type-safe, validated
- Con: Can't reproduce complex Strudel patterns

**Option B: Mini-Notation + Function Chaining**
- Pro: Full TidalCycles expressiveness
- Con: Harder to validate, more complex parser

**Option C: Hybrid**
- JSON for structure (stacks, layers)
- Mini-notation strings for patterns
- Function names in transformations array
- Example:
  ```json
  {
    "type": "layer",
    "source": {
      "type": "sequence",
      "pattern": "[0 <4 3 <2 5>>*2](<3 5>,8)"
    },
    "transformations": [
      { "func": "anchor", "args": ["D5"] },
      { "func": "voicing", "args": [] },
      { "func": "segment", "args": [4] }
    ],
    "params": {
      "fm": {
        "type": "signal",
        "signal": "sine",
        "range": [3, 8],
        "transformations": [{ "func": "slow", "args": [8] }]
      }
    }
  }
  ```

**RECOMMENDATION: Option C** - It's what we're already doing, we just need to implement the missing functions.

---

## Next Steps

1. **Implement signal generators** (`sine`, `saw`, `rand`, `perlin`)
2. **Port Chords.hs and Scales.hs** (143 definitions)
3. **Implement structure functions** (`struct`, `mask`, `segment`, `chunk`)
4. **Implement voice leading** (`voicing`, `anchor`, `mode`)
5. **Enhance mini-notation parser** (euclidean rhythms, nested patterns)
6. **Test with Coastline reproduction**

**Estimated work: 40-60 hours for full Coastline support**
