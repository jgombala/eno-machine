# TidalCycles Reference for Drift Port

This directory contains the full TidalCycles source code for reference during the port.

## Reference Location

**Full TidalCycles Repository:** `./reference-tidal/`
- Cloned from: https://codeberg.org/uzu/tidal
- License: GPL-3.0
- Version: Latest from main branch

## Key Source Files

### Core Pattern Engine
- `reference-tidal/tidal-core/src/Sound/Tidal/Core.hs` - Core pattern type, combinators
- `reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs` - Pattern functions
- `reference-tidal/tidal-core/src/Sound/Tidal/UI.hs` - User-facing functions (main API)

### Specialized Modules
- `reference-tidal/tidal-core/src/Sound/Tidal/Time.hs` - Time utilities
- `reference-tidal/tidal-core/src/Sound/Tidal/Bjorklund.hs` - Euclidean rhythms
- `reference-tidal/tidal-core/src/Sound/Tidal/ParseBP.hs` - Mini-notation parser
- `reference-tidal/tidal-core/src/Sound/Tidal/Control.hs` - Control patterns

## Port Verification Strategy

### 1. Read Haskell Source
Before implementing any function, read the TidalCycles source:
```bash
# Example: Check palindrome implementation
grep -A 10 "^palindrome ::" reference-tidal/tidal-core/src/Sound/Tidal/UI.hs
```

### 2. Trace Dependencies
Follow the implementation chain:
```haskell
palindrome p = slowAppend p (rev p)
  -> slowAppend = append
  -> append a b = cat [a, b]
  -> cat ps = pattern q where ...
```

### 3. Add Tests to Verify Behavior
Add comprehensive tests in `*.test.ts` files that verify:
- Basic behavior matches TidalCycles
- Edge cases (empty patterns, zero values, etc.)
- Cross-cycle queries
- Partial cycle handling
- Time offset calculations

### 4. Cross-Reference Comments
Every Drift function should include:
```typescript
/**
 * Function description
 * 
 * Inspired by TidalCycles: <Haskell implementation>
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/<File>.hs
 */
```

## Verification Examples

### Example 1: Verify palindrome
```typescript
// In test file
describe('palindrome', () => {
  it('should match TidalCycles behavior', () => {
    // TidalCycles: palindrome "a b c d"
    // Cycle 0: a b c d (forward)
    // Cycle 1: d c b a (reversed)
    const pattern = sequence(['a', 'b', 'c', 'd']);
    const pal = palindrome(pattern);
    
    const cycle0 = pal({ begin: 0, end: 1 });
    expect(cycle0.map(e => e.value)).toEqual(['a', 'b', 'c', 'd']);
    
    const cycle1 = pal({ begin: 1, end: 2 });
    expect(cycle1.map(e => e.value)).toEqual(['d', 'c', 'b', 'a']);
  });
});
```

### Example 2: Verify complex function
```typescript
// For complex functions, trace the full implementation:
// 1. Read Haskell source
// 2. Understand helper functions
// 3. Verify time calculations
// 4. Test edge cases
```

## Common Pitfalls

1. **Don't simplify** - Port the full complexity, even if it seems redundant
2. **Check aliases** - `slowCat = cat`, `slowAppend = append` in TidalCycles
3. **Verify time semantics** - `whole` vs `part`, cycle boundaries, offsets
4. **Test cross-cycle** - Patterns repeat infinitely across cycles
5. **Handle edge cases** - Empty patterns, zero values, negative numbers

## Attribution

All Drift implementations are derived from studying TidalCycles source code.

**TidalCycles:**
- Copyright (C) 2024 Alex McLean and contributors
- License: GPL-3.0
- Repository: https://codeberg.org/uzu/tidal

**Drift:**
- Copyright (C) 2024 Drift Contributors
- License: GPL-3.0 (required by TidalCycles license)
- Clean-room TypeScript port informed by TidalCycles concepts
