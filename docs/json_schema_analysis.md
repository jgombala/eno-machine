# Drift JSON Schema Analysis

**Date:** December 6, 2025  
**Purpose:** Analyze Strudel reference code and design optimal JSON structure

## Strudel Code Analysis

### Key Patterns Identified

#### 1. **Chaining Pattern** (Method Chaining)
```javascript
s("bd").struct("<[x*<1 2> [~@3 x]] x>")
```
- `s("bd")` - sets instrument
- `.struct(pattern)` - applies rhythm structure

**JSON Equivalent:**
```json
{
  "type": "layer",
  "instrument": "bd",
  "source": { "type": "pattern", "pattern": "<[x*<1 2> [~@3 x]] x>" }
}
```

#### 2. **Parameter Patterns** (Dynamic Values)
```javascript
.room("<0 .2>")
```
- Parameters can be patterns, not just static values
- Need to evaluate per-event

**JSON Equivalent:**
```json
"params": {
  "room": { "type": "pattern", "pattern": "<0 .2>" }
}
```

#### 3. **Stack Composition** (Polyphony)
```javascript
stack(
  s("bd"),
  s("rim"),
  s("hh")
)
```
- Multiple patterns playing simultaneously
- Each child is independent

**JSON:** Already correct with `type: "stack"` and `children: []`

#### 4. **Transformation Chains** (Sequential Processing)
```javascript
chords.offset(-1).voicing().s("gm_epiano1:1")
```
- Transformations applied left-to-right
- Each transformation modifies the pattern

**JSON Equivalent:**
```json
{
  "source": { "type": "ref", "name": "chords" },
  "transformations": [
    { "func": "offset", "args": [-1] },
    { "func": "voicing", "args": [] },
    { "func": "instrument", "args": ["gm_epiano1:1"] }
  ]
}
```

#### 5. **Nested Transformations** (Scope)
```javascript
stack(...).bank('crate').mask("<[0 1] 1 1 1>/16")
```
- Transformations can apply to entire stacks
- Affects all children

**JSON:** Already correct - transformations on stack nodes

#### 6. **LFO/Signal Patterns** (Continuous Modulation)
```javascript
.fm(sine.range(3,8).slow(8))
.lpf(sine.range(500,1000).slow(8))
```
- Continuous signals (sine, perlin, rand)
- Applied as parameter modulation

**JSON Equivalent:**
```json
"params": {
  "fm": {
    "type": "signal",
    "signal": "sine",
    "range": [3, 8],
    "transformations": [{ "func": "slow", "args": [8] }]
  }
}
```

#### 7. **Conditional/Probabilistic** (Stochastic)
```javascript
.rarely(ply("2"))
```
- Probabilistic application
- Higher-order function

**JSON Equivalent:**
```json
{
  "func": "rarely",
  "args": [
    { "func": "ply", "args": [2] }
  ]
}
```

## Proposed JSON Schema v2

### Core Principles

1. **Unified Pattern Type:** Everything is a pattern (values, signals, structures)
2. **Explicit Types:** Distinguish between discrete patterns, continuous signals, and references
3. **Transformation Chains:** Clear order of operations
4. **Composability:** Patterns can be nested and referenced

### Schema Definition

```typescript
// Base pattern types
type PatternSource = 
  | { type: "literal", value: any }
  | { type: "sequence", pattern: string }  // Mini-notation
  | { type: "signal", signal: "sine" | "saw" | "square" | "tri" | "rand" | "perlin", range?: [number, number] }
  | { type: "ref", name: string }  // Reference to definition
  | { type: "stack", children: Layer[] }

// Transformation
type Transformation = {
  func: string;
  args: (any | PatternSource)[];  // Args can be patterns too!
};

// Layer (leaf node)
type Layer = {
  type: "layer";
  name?: string;
  instrument?: string | PatternSource;  // Can be a pattern!
  source: PatternSource;
  params?: Record<string, any | PatternSource>;  // Params can be patterns
  transformations?: Transformation[];
};

// Stack (composite node)
type Stack = {
  type: "stack";
  transformations?: Transformation[];
  children: (Layer | Stack)[];
};

// Root configuration
type Configuration = {
  meta: {
    title?: string;
    cps?: number;
    [key: string]: any;
  };
  definitions?: Record<string, PatternSource>;
  root: Stack;
};
```

### Example: Simplified Coastline

```json
{
  "meta": {
    "title": "Coastline",
    "cps": 0.75
  },
  "definitions": {
    "chords": {
      "type": "sequence",
      "pattern": "<Bbm9 Fm9>/4",
      "transformations": [
        { "func": "dict", "args": ["ireal"] }
      ]
    }
  },
  "root": {
    "type": "stack",
    "transformations": [
      { "func": "late", "args": [{ "type": "sequence", "pattern": "[0 .01]*4" }] },
      { "func": "late", "args": [{ "type": "sequence", "pattern": "[0 .01]*2" }] },
      { "func": "size", "args": [4] }
    ],
    "children": [
      {
        "type": "stack",
        "transformations": [
          { "func": "bank", "args": ["crate"] },
          { "func": "mask", "args": [
            { "type": "sequence", "pattern": "<[0 1] 1 1 1>/16" },
            { "early": 0.5 }
          ]}
        ],
        "children": [
          {
            "type": "layer",
            "name": "Kick",
            "instrument": "bd",
            "source": {
              "type": "sequence",
              "pattern": "<[x*<1 2> [~@3 x]] x>"
            }
          },
          {
            "type": "layer",
            "name": "Snare_Rim",
            "instrument": "rim",
            "source": {
              "type": "sequence",
              "pattern": "~ [rim, sd:<2 3>]"
            },
            "params": {
              "room": { "type": "sequence", "pattern": "<0 .2>" }
            }
          },
          {
            "type": "layer",
            "name": "HiHat",
            "instrument": "hh",
            "source": {
              "type": "sequence",
              "pattern": "[0 <1 3>]*<2!3 4>"
            }
          }
        ]
      },
      {
        "type": "layer",
        "name": "Chord_Pad",
        "instrument": "gm_epiano1:1",
        "source": {
          "type": "ref",
          "name": "chords"
        },
        "transformations": [
          { "func": "offset", "args": [-1] },
          { "func": "voicing", "args": [] }
        ],
        "params": {
          "phaser": 4,
          "room": 0.5
        }
      },
      {
        "type": "layer",
        "name": "Lead",
        "instrument": "gm_acoustic_bass",
        "source": {
          "type": "sequence",
          "pattern": "<0!3 1*2>"
        },
        "transformations": [
          { "func": "set", "args": [{ "type": "ref", "name": "chords" }] },
          { "func": "mode", "args": ["root:g2"] },
          { "func": "voicing", "args": [] }
        ]
      },
      {
        "type": "layer",
        "name": "Melody",
        "source": {
          "type": "ref",
          "name": "chords"
        },
        "transformations": [
          { "func": "n", "args": [{ "type": "sequence", "pattern": "[0 <4 3 <2 5>>*2](<3 5>,8)" }] },
          { "func": "anchor", "args": ["D5"] },
          { "func": "voicing", "args": [] },
          { "func": "segment", "args": [4] },
          { "func": "clip", "args": [
            { "type": "signal", "signal": "rand", "range": [0.4, 0.8] }
          ]},
          { "func": "rarely", "args": [
            { "func": "ply", "args": [2] }
          ]},
          { "func": "chunk", "args": [
            4,
            { "func": "fast", "args": [2] }
          ]}
        ],
        "params": {
          "room": 0.75,
          "shape": 0.3,
          "delay": 0.25,
          "fm": {
            "type": "signal",
            "signal": "sine",
            "range": [3, 8],
            "transformations": [{ "func": "slow", "args": [8] }]
          },
          "lpf": {
            "type": "signal",
            "signal": "sine",
            "range": [500, 1000],
            "transformations": [{ "func": "slow", "args": [8] }]
          },
          "lpq": 5,
          "gain": {
            "type": "signal",
            "signal": "perlin",
            "range": [0.6, 0.9]
          }
        }
      }
    ]
  }
}
```

## Key Improvements

### 1. **Pattern Sources are Typed**
- `type: "literal"` - static value
- `type: "sequence"` - mini-notation string
- `type: "signal"` - continuous LFO/noise
- `type: "ref"` - reference to definition
- `type: "stack"` - composite pattern

### 2. **Parameters Can Be Patterns**
```json
"params": {
  "room": { "type": "sequence", "pattern": "<0 .2>" },
  "fm": { "type": "signal", "signal": "sine", "range": [3, 8] }
}
```

### 3. **Transformations Can Take Pattern Arguments**
```json
{ "func": "late", "args": [{ "type": "sequence", "pattern": "[0 .01]*4" }] }
```

### 4. **Higher-Order Transformations**
```json
{ 
  "func": "rarely", 
  "args": [
    { "func": "ply", "args": [2] }
  ]
}
```

### 5. **Definitions Can Have Transformations**
```json
"definitions": {
  "chords": {
    "type": "sequence",
    "pattern": "<Bbm9 Fm9>/4",
    "transformations": [
      { "func": "dict", "args": ["ireal"] }
    ]
  }
}
```

## Implementation Phases

### Phase 1: ✅ Core Patterns (DONE)
- Basic sequence
- slow/fast/late/early
- Pattern repetition across cycles

### Phase 2: Stack & Combinators (NEXT)
- `stack()` - polyphonic composition
- Pattern combination
- Event merging

### Phase 3: Advanced Mini-Notation
- `<a b>` - alternation
- `[a b]` - subdivision
- `*n` - repetition
- `!n` - replication
- `@n` - elongation
- `/n` - division
- `(k,n)` - Euclidean

### Phase 4: Pattern Parameters
- Parse pattern sources in params
- Evaluate per-event
- Signal generators (sine, rand, perlin)

### Phase 5: Definitions & Context
- Definition compilation
- Reference resolution
- Circular dependency detection

### Phase 6: Advanced Transformations
- `mask()` - filter events
- `chunk()` - segment and transform
- `rarely()` - probabilistic
- `euclid()` - Euclidean rhythms
- `offset()`, `voicing()`, etc.

## Migration Path

1. Update `schema.ts` with new types
2. Update `oblique_reference_samples.md` with v2 schema
3. Implement backward compatibility layer
4. Add tests for new schema
5. Document in API reference

## Open Questions

1. **Should `instrument` be a pattern?** 
   - Strudel: `s("bd hh sd")` - instrument can change per event
   - Answer: Yes, support both string and pattern

2. **How to handle `struct()`?**
   - Strudel: `s("bd").struct("<x x x x>")`
   - This applies a rhythm to a sound
   - Answer: Special transformation that modifies event timing

3. **Signal evaluation timing?**
   - When do we evaluate `sine.range(3,8)`?
   - Per-event? Per-cycle? Continuous?
   - Answer: Continuous, sampled at event onset time

4. **Transformation order?**
   - Are transformations always sequential?
   - Can they be parallel?
   - Answer: Sequential (left-to-right), matches Strudel

## Next Steps

1. Implement `stack()` combinator
2. Update schema.ts with v2 types
3. Update reference_samples.md
4. Add tests for stack composition
5. Begin advanced mini-notation parser
