# TidalCycles Port Validation Checklist

## Functions Requiring Re-Verification

### HIGH PRIORITY - Primed Functions (may have wrong operations)
- [ ] `iterPrime` - FIXED (was using `late`, now uses `rotR`)
- [ ] `sometimesByPrime` - verify uses correct probability logic
- [ ] `sometimesPrime` - verify
- [ ] `oftenPrime` - verify
- [ ] `rarelyPrime` - verify
- [ ] `almostNeverPrime` - verify
- [ ] `almostAlwaysPrime` - verify
- [ ] `everyPrime` - verify
- [ ] `withinPrime` - verify
- [ ] `spreadPrime` - verify
- [ ] `juxPrime` - verify
- [ ] `toScalePrime` - verify

### MEDIUM PRIORITY - Complex Functions (need rigorous tests)
- [ ] `euclid` - tests use `>=` instead of `===`
- [ ] `euclidFull` - verify exact behavior
- [ ] `euclidOff` - verify exact behavior
- [ ] `unwrap` - verify arc munging is correct
- [ ] `innerJoin` - verify structure comes from inner
- [ ] `patternify` - verify pattern/value handling
- [ ] `compress` - verify time scaling
- [ ] `zoom` - verify time scaling
- [ ] `fastcat` - FIXED (cyclesInArc bug)
- [ ] `slowcat` - verify
- [ ] `stack` - verify polyphonic layering
- [ ] `overlay` - verify

### LOW PRIORITY - Simple Functions (likely correct)
- [ ] `pure` - verify cycle repetition
- [ ] `silence` - trivial
- [ ] `fast` - verify time warping
- [ ] `slow` - verify time warping
- [ ] `early` - verify time shift
- [ ] `late` - verify time shift
- [ ] `rev` - verify reversal
- [ ] `binary` - verify bit conversion
- [ ] `ascii` - verify char conversion
- [ ] `necklace` - verify interval pattern

## Validation Methods

### Method 1: Manual Haskell Comparison
```bash
# In TidalCycles REPL
ghci> import Sound.Tidal.Context
ghci> let p = euclid 3 8 $ pure 60
ghci> queryArc p (Arc 0 1)

# Compare with TypeScript output
```

### Method 2: Known Pattern Tests
Create tests with known outputs from TidalCycles documentation:
- Euclidean rhythms: (3,8), (5,8), (5,12)
- Iter patterns: iter 4 "a b c d"
- Time transformations: fast 2, slow 2

### Method 3: Property-Based Testing
- Pattern length preservation
- Time span coverage
- Value preservation through transformations

## Common Bugs to Check

### 1. Wrong Operation Used
- ❌ `late` instead of `rotR` (time shift vs value rotation)
- ❌ `early` instead of `rotL`
- ❌ `fast` instead of `compress`
- ❌ `slow` instead of `zoom`

### 2. Weak Tests
- ❌ Using `>=` instead of `===` for event counts
- ❌ Not checking exact timespans
- ❌ Not checking edge cases
- ❌ Not checking multi-cycle behavior

### 3. Missing Helper Functions
- ❌ Implementing function without checking dependencies
- ❌ Using wrong helper (e.g., `compress` vs `compressArcTo`)

### 4. Lazy vs Strict Issues
- ❌ Creating infinite arrays instead of lazy functions
- ❌ Not handling cycle repetition
- ❌ Computing too much (not query-driven)

## Re-Verification Schedule

### Phase 1: Critical Functions (Week 1)
- All primed functions
- Core combinators (unwrap, innerJoin, patternify)
- Time transformations (fast, slow, compress, zoom)

### Phase 2: Pattern Generators (Week 2)
- Euclidean rhythms
- Random functions
- Signal generators

### Phase 3: Advanced Functions (Week 3)
- Structure functions
- Advanced combinators
- Binary/ASCII functions

## Test Quality Metrics

For each function, tests must verify:
- ✅ **Exact event count** (===, not >=)
- ✅ **Exact timespans** (whole.begin, whole.end, part.begin, part.end)
- ✅ **Exact values**
- ✅ **Empty input** (returns empty or silence)
- ✅ **Single value** (edge case)
- ✅ **Multi-cycle** (pattern repeats correctly)
- ✅ **Boundary conditions** (arc edges)

## Status

**Last Updated:** Dec 7, 2025
**Functions Implemented:** 139/208
**Functions Verified:** 4/139 (binary, binaryN, ascii, necklace)
**Functions Needing Re-Verification:** 135/139
**Critical Bugs Found:** 1 (iterPrime using late instead of rotR)
