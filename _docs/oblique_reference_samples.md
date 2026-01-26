# **Drift Engine: Reference Specifications**

**Status:** Target Definition (Updated Dec 6, 2025)  
**Purpose:** Defines the standard JSON contract for the "Oblique" Agent to communicate with the "Drift" Engine. These examples serve as the primary test bench.

## **Schema Version 2.0 - Key Improvements**

### **Core Principles**
1. **Everything is a pattern** - Values, signals, and structures are all pattern sources
2. **Explicit typing** - Distinguish between `literal`, `sequence`, `signal`, and `ref` sources
3. **Pattern parameters** - Params can be patterns (e.g., `room: { type: "sequence", pattern: "<0 .2>" }`)
4. **Composable transformations** - Transformation args can be patterns or other transformations
5. **Unified transformation array** - No separate `pipeline` - use `transformations` for everything

### **Pattern Source Types**

```typescript
// Literal value (static)
{ "type": "literal", "value": 60 }

// Sequence pattern (mini-notation)
{ "type": "sequence", "pattern": "<0 2 4 [3 1]>*4" }

// Signal generator (continuous LFO/noise)
{ 
  "type": "signal", 
  "signal": "sine",  // sine|saw|square|tri|rand|perlin
  "range": [0.4, 0.8],
  "transformations": [{ "func": "slow", "args": [8] }]
}

// Reference to definition
{ "type": "ref", "name": "chords" }
```

## **Reference Case A: "Coastline" (Strict Architecture)**

Source: Strudel Example "Coastline" (@eddyflux)  
Complexity Level: Maximum (Recursion, Variables, LFOs, Conditional Logic)

### **1\. Source Code (Strudel)**

*This is the logic we are replicating.*

// "coastline" @by eddyflux  
// @version 1.0  
samples('github:eddyflux/crate')  
setcps(.75)  
let chords \= chord("\<Bbm9 Fm9\>/4").dict('ireal')  
stack(  
  stack( // DRUMS  
    s("bd").struct("\<\[x\*\<1 2\> \[\~@3 x\]\] x\>"),  
    s("\~ \[rim, sd:\<2 3\>\]").room("\<0 .2\>"),  
    n("\[0 \<1 3\>\]\*\<2\!3 4\>").s("hh"),  
    s("rd:\<1\!3 2\>\*2").mask("\<0 0 1 1\>/16").gain(.5)  
  ).bank('crate')  
  .mask("\<\[0 1\] 1 1 1\>/16".early(.5))  
  , // CHORDS  
  chords.offset(-1).voicing().s("gm\_epiano1:1")  
  .phaser(4).room(.5)  
  , // MELODY  
  n("\<0\!3 1\*2\>").set(chords).mode("root:g2")  
  .voicing().s("gm\_acoustic\_bass"),  
  chords.n("\[0 \<4 3 \<2 5\>\>\*2\](\<3 5\>,8)")  
  .anchor("D5").voicing()  
  .segment(4).clip(rand.range(.4,.8))  
  .room(.75).shape(.3).delay(.25)  
  .fm(sine.range(3,8).slow(8))  
  .lpf(sine.range(500,1000).slow(8)).lpq(5)  
  .rarely(ply("2")).chunk(4, fast(2))  
  .gain(perlin.range(.6, .9))  
  .mask("\<0 1 1 0\>/16")  
)  
.late("\[0 .01\]\*4").late("\[0 .01\]\*2").size(4)

### **2\. Drift JSON (Schema v2.0)**

**Key Changes from v1:**
- `type: "sequence"` instead of `type: "pattern"`
- Pattern parameters use explicit types
- Unified `transformations` array (no separate `pipeline`)
- Signal sources for LFOs

```json
{  
  "meta": {  
    "version": "2.0",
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
          },  
          {
            "type": "layer",
            "name": "Ride",
            "instrument": "rd",
            "source": {   
              "type": "sequence",   
              "pattern": "rd:<1!3 2>*2"   
            },
            "params": { "gain": 0.5 },
            "transformations": [  
              { "func": "mask", "args": [{ "type": "sequence", "pattern": "<0 0 1 1>/16" }] }  
            ]  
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
        "name": "Melody",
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
        "name": "Arp",  
        "instrument": "superpiano",
        "source": {  
          "type": "ref",
          "name": "chords"
        },
        "transformations": [  
          { "func": "n", "args": [{ "type": "sequence", "pattern": "[0 <4 3 <2 5>>*2](<3 5>,8)" }] },
          { "func": "anchor", "args": ["D5"] },  
          { "func": "voicing", "args": [] },  
          { "func": "segment", "args": [4] },  
          { "func": "rarely", "args": [{ "func": "ply", "args": [2] }] },  
          { "func": "chunk", "args": [4, { "func": "fast", "args": [2] }] },  
          { "func": "mask", "args": [{ "type": "sequence", "pattern": "<0 1 1 0>/16" }] }  
        ],
        "params": {  
          "room": 0.75,  
          "shape": 0.3,  
          "delay": 0.25,  
          "clip": { "type": "signal", "signal": "rand", "range": [0.4, 0.8] },
          "fm": { "type": "signal", "signal": "sine", "range": [3, 8], "transformations": [{ "func": "slow", "args": [8] }] },
          "lpf": { "type": "signal", "signal": "sine", "range": [500, 1000], "transformations": [{ "func": "slow", "args": [8] }] },
          "lpq": 5,  
          "gain": { "type": "signal", "signal": "perlin", "range": [0.6, 0.9] }
        }  
      }  
    ]  
  }  
}
```

### **3\. Gap Analysis (The Hard Truth)**

To support this JSON, **Drift Engine** needs significantly more than a MiniParser. It needs:

1. **Context Engine:** The ability to look up definitions.chords and use it as a data source for a layer.  
2. **Arpeggiator Logic:** Logic that knows how to map index 0 to the "Root of Bbm9".  
3. **Pipeline Processor:** A loop that passes events through a chain of modifier functions (rarely, chunk) *before* sending to OSC.  
4. **LFO Engine:** A system to evaluate "sine.range(3,8).slow(8)" continuously at every tick.

## **Reference Case B: "Airport 1/1" (The Mobile)**

Source: Brian Eno "Ambient 1"  
Style: Generative Phasing  
Complexity Level: Low (Primary Focus on Timing Math)

### **1\. Source Code (Concept)**

*Three layers of loops running on **Prime Number** cycle lengths.*

### **2\. The Drift Translation (Target JSON)**

{  
  "meta": { "version": "1.0", "title": "Airport 1/1" },  
  "root": {  
    "type": "stack",  
    "children": \[  
      {  
        "type": "layer",  
        "name": "Piano",  
        "instrument": "superpiano",  
        // Simple Source: No context needed  
        "source": { "type": "pattern", "pattern": "0 \~ \[4 7\] 2 \~ \~" },  
        // Simple Pipeline: Just time stretching  
        "pipeline": \[  
          { "func": "slow", "args": \[17\] }  
        \],  
        // Static Params  
        "params": { "speed": 0.5, "lpf": 800 }  
      },  
      {  
        "type": "layer",  
        "name": "Vocal\_Loop\_Mid",  
        "instrument": "voice\_pad",  
        "cycleSeconds": 23.0,   
        "source": { "type": "pattern", "pattern": "\~ 0 \~ \~" },  
        "params": { "attack": 4.0, "release": 8.0, "gain": 0.4 }  
      },  
      {  
        "type": "layer",  
        "name": "Vocal\_Loop\_High",  
        "instrument": "voice\_pad",  
        "cycleSeconds": 29.0,   
        "source": { "type": "pattern", "pattern": "\~ \~ \~ 4 \~" },  
        "params": { "attack": 5.0, "release": 9.0, "gain": 0.3, "speed": 1.5 }  
      }  
    \]  
  }  
}

## **Reference Case C: "The Jux Test" (Stereo Logic)**

Source: User Pressure Test  
Goal: Verify Higher-Order Functions (jux) and Stereo Splitting.

### **1\. Source Code (Strudel)**

n("\<0 2 4 \[3 1\] \-1\>\*4").scale("C4:minor").jux(rev).dec(.2).delay(.5)

### **2\. The Drift Translation**

{  
  "meta": { "version": "1.0", "title": "Pressure Test C" },  
  "root": {  
    "type": "layer",  
    "name": "Stereo\_Test",  
    "instrument": "superpiano", // Implicit default  
    "source": {  
      "type": "pattern",  
      "pattern": "\<0 2 4 \[3 1\] \-1\>\*4" // Requires Fast (\*) and Alt (\<\>) parsing  
    },  
    "pipeline": \[  
      { "func": "scale", "args": \["C4:minor"\] },  
      // JUX: Takes a FUNCTION as an argument  
      {   
        "func": "jux",   
        "args": \[{ "func": "rev" }\]   
      }  
    \],  
    "params": {  
      "decay": 0.2, // Mapped from .dec()  
      "delay": 0.5  
    }  
  }  
}

### **Gap Analysis for Case C**

1. **jux Implementation:** The Engine needs to fork the event stream.  
   * Stream A: Pan \-1 (Left), Original Pattern.  
   * Stream B: Pan 1 (Right), Transformed Pattern (via rev).  
2. **rev Implementation:** Needs to invert the time window: t becomes 1 \- t.  
3. **Function Arguments:** The JSON parser must recognize that { "func": "rev" } is executable logic, not just a string data payload.

---

## **Schema v2.0 Summary**

### **What Changed**

1. **Pattern Source Types** - Explicit typing for all pattern sources:
   - `{ type: "literal", value: 60 }` - Static values
   - `{ type: "sequence", pattern: "0 2 4" }` - Mini-notation patterns
   - `{ type: "signal", signal: "sine", range: [0, 1] }` - Continuous signals/LFOs
   - `{ type: "ref", name: "chords" }` - References to definitions

2. **Pattern Parameters** - Params can now be patterns:
   ```json
   "params": {
     "room": { "type": "sequence", "pattern": "<0 .2>" },
     "gain": { "type": "signal", "signal": "perlin", "range": [0.6, 0.9] }
   }
   ```

3. **Unified Transformations** - No separate `pipeline`:
   - All transformations use the `transformations` array
   - Transformations can take pattern arguments
   - Higher-order transformations supported (e.g., `rarely(ply(2))`)

4. **Definitions Support** - Top-level `definitions` object for reusable patterns

### **Migration from v1**

- `type: "pattern"` → `type: "sequence"`
- `type: "context"` → `type: "ref"`
- `pipeline: [...]` → `transformations: [...]`
- String params → Pattern source objects (for dynamic values)

### **Implementation Status**

✅ **Phase 1 Complete:**
- Core pattern primitives (`sequence`, `slow`, `fast`, `late`, `early`)
- Pattern repetition across cycles
- Basic mini-notation parser
- Schema v2.0 types defined

🚧 **Phase 2 In Progress:**
- `stack()` combinator
- Advanced mini-notation (`<>`, `[]`, `*`, `!`, `@`, `/`, `()`)
- Pattern parameter evaluation

📋 **Phase 3 Planned:**
- Signal generators (sine, rand, perlin)
- Context/definitions resolution
- Advanced transformations (mask, euclid, chunk, rarely)
- Arpeggiator and voicing logic
