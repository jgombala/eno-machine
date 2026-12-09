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

See the original example in [Strudel](https://strudel.cc/). Its authored pattern and direct transcription are preserved with the private research material.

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
