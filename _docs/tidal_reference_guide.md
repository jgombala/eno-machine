# TidalCycles Reference Guide for Drift Development

**Source:** https://codeberg.org/uzu/tidal (GPL-3.0)  
**Local Clone:** `/tmp/tidal-reference`  
**Purpose:** Inform Drift implementation with proven algorithms and patterns

## Legal Framework

**TidalCycles License:** GPL-3.0  
**Drift License:** GPL-3.0 (compatible)  
**Approach:** Study algorithms and types, implement in original TypeScript

From TidalCycles README:
> "Ports and other projects making use of Tidal source code as a reference for e.g. algorithms and/or types are derivative works and bound by the same license."

Since Drift is GPL-3.0 and isolated from Oblique (proprietary), we can reference TidalCycles.

## Key Source Files to Study

### Core Pattern System
- **`tidal-core/src/Sound/Tidal/Pattern/Types.hs`** - Pattern type definitions
- **`tidal-core/src/Sound/Tidal/Pattern.hs`** - Core pattern functions
- **`tidal-core/src/Sound/Tidal/Time.hs`** - Time representation (Arc, Span)
- **`tidal-core/src/Sound/Tidal/Core.hs`** - Fundamental operations

### Pattern Transformations
- **`tidal-core/src/Sound/Tidal/UI.hs`** - User-facing functions (slow, fast, jux, etc.)
- **`tidal-core/src/Sound/Tidal/Control.hs`** - Control patterns
- **`tidal-core/src/Sound/Tidal/Bjorklund.hs`** - Euclidean rhythm algorithm

### Parsing
- **`tidal-core/src/Sound/Tidal/ParseBP.hs`** - Mini-notation parser
- **`tidal-core/src/Sound/Tidal/Simple.hs`** - Simplified parsing

### Utilities
- **`tidal-core/src/Sound/Tidal/Scales.hs`** - Musical scales
- **`tidal-core/src/Sound/Tidal/Chords.hs`** - Chord definitions
- **`tidal-core/src/Sound/Tidal/Utils.hs`** - Helper functions

## Implementation Strategy

### 1. Understand Haskell Concepts
TidalCycles is written in Haskell (functional programming). Key concepts to translate:

- **Pattern as Function:** `Pattern a = Arc -> [Event a]`
- **Lazy Evaluation:** Patterns generate events on-demand
- **Type Classes:** Functor, Applicative patterns
- **Immutability:** All transformations return new patterns

### 2. TypeScript Translation Approach

**Haskell:**
```haskell
data Arc = Arc {start :: Time, stop :: Time}
data Event a = Event {whole :: Arc, part :: Arc, value :: a}
type Pattern a = Arc -> [Event a]
```

**TypeScript (Drift):**
```typescript
interface Span { begin: Time; end: Time; }
interface Event<T> { whole: Span; part: Span; value: T; }
type Pattern<T> = (arc: Span) => Event<T>[];
```

### 3. Attribution Requirements

Every Drift file that implements concepts from TidalCycles must include:

```typescript
/**
 * Drift - Pattern Runtime Engine
 * Copyright (C) 2025 Eno Machine Contributors
 *
 * This implementation is informed by TidalCycles (GPL-3.0)
 * Original TidalCycles: (c) Alex McLean and contributors
 * https://codeberg.org/uzu/tidal
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */
```

## Key Algorithms to Study

### Euclidean Rhythms (Bjorklund)
**File:** `tidal-core/src/Sound/Tidal/Bjorklund.hs`  
**Purpose:** Distribute k beats evenly over n steps  
**Example:** `euclid(3, 8)` → `[x . . x . . x .]`

### Time Warping
**File:** `tidal-core/src/Sound/Tidal/UI.hs`  
**Functions:** `slow`, `fast`, `density`  
**Concept:** Query arc transformation

### Pattern Stacking
**File:** `tidal-core/src/Sound/Tidal/Pattern.hs`  
**Functions:** `stack`, `overlay`  
**Concept:** Merge multiple pattern event streams

### Mini-Notation Parser
**File:** `tidal-core/src/Sound/Tidal/ParseBP.hs`  
**Syntax:** `"0 [1 2] <3 4>"` → Pattern structure  
**Challenge:** Recursive descent parser for nested structures

## Development Workflow

1. **Study TidalCycles implementation** in Haskell
2. **Understand the mathematical concept** (not just the code)
3. **Write tests first** (TDD) based on expected behavior
4. **Implement in TypeScript** as original code
5. **Credit TidalCycles** in comments
6. **Verify behavior** matches reference examples

## What NOT to Do

❌ Copy-paste Haskell code and translate mechanically  
❌ Use Strudel (AGPL-3.0) as reference  
❌ Import TidalCycles as a dependency  
❌ Forget attribution in code comments

## What TO Do

✅ Study algorithms and understand principles  
✅ Implement in idiomatic TypeScript  
✅ Credit TidalCycles where concepts are borrowed  
✅ Test against reference examples  
✅ Keep Drift as standalone microservice

## Next Steps

1. Read `tidal-core/src/Sound/Tidal/Pattern/Types.hs` to understand core types
2. Study `tidal-core/src/Sound/Tidal/Time.hs` for time representation
3. Examine `tidal-core/src/Sound/Tidal/UI.hs` for transformation functions
4. Review `tidal-core/src/Sound/Tidal/ParseBP.hs` for parser implementation
5. Implement Drift components with proper attribution
