# **The Eno Machine: Developer Requirements Specification**

Project: Oblique & Drift  
Version: 3.0   
Target Audience: Senior Backend Engineers (TypeScript/Node.js) & Audio Engineers.

# **1\. Executive Summary**

**The System:** Oblique is an infinite, non-repeating music generation system using a "Conductor \-\> Engine \-\> Voice" pipeline.

**The Architecture:**

* **Oblique (Proprietary):** An AI Agent that generates JSON configuration trees.  
* **Drift (GPL-3.0 Open Source):** A **standalone microservice** that acts as a "Clean Room" port of the TidalCycles pattern engine. It accepts JSON via HTTP and emits OSC.

**Critical Directive:** The Drift Engine is a **Strict Microservice**. It must be packaged as a Docker container with a LICENSE file (GPL-3.0) in the root. It must **never** be imported as a library into the Oblique codebase to strictly maintain the "GPL Firewall."

# **2\. Functional Specifications (Epics & Stories)**

## **Epic A: The Drift Engine (Core Runtime)**

**Goal:** Build the scheduler, parser, and network layer.

### **Story A1: The Recursive Interpreter**

As the Engine, I need to traverse a nested JSON tree so that I can execute a "Stack of Stacks" (e.g., Drums group \+ Melody group).

Technical Context:  
The Input is a Recursive JSON Tree (Stack \-\> Stack \-\> Layer).

* **Accumulator:** The traversal must pass a context object down the tree: { speed: number, bank: string, mask: Pattern\<boolean\> }.  
* **Logic:**  
  * If a node has transformations (e.g., slow: 2), modify the context.  
  * If a node is a layer, generate a Pattern using the accumulated context.

**Acceptance Criteria:**

* \[ \] **Recursion:** Supports arbitrary depth (e.g., Root \-\> Drums \-\> Kick Layer).  
* \[ \] **Context Inheritance:** A bank: 'crate' applied at the Root Stack must be visible to the deepest Leaf Layer.  
* \[ \] **Latency:** Interpreter compilation time must be \< 5ms for a tree of 50 nodes.

### **Story A2: The Hybrid Scheduler**

As the Scheduler, I need to maintain a precise timeline that supports both "Grid" (BPM) and "Mobile" (Prime Number) cycles simultaneously.

**Acceptance Criteria:**

* \[ \] **Clock Source:** Must use process.hrtime.bigint() (Nanoseconds). Date.now() is forbidden.  
* \[ \] **Drift Correction:** Must calculate expected\_time \- actual\_time and adjust the next setTimeout duration.  
* \[ \] **Lookahead:** Events are calculated 100ms in advance and dispatched with a timestamp bundle (if supported) or immediate dispatch.

### **Story A3: The Advanced Mini-Notation Parser**

As the Parser, I need to convert complex Tidal-syntax strings into Event Objects without using the @strudel/core library.

**Required Syntax Support:**

* **Sequence:** "0 1 2" (Equal parts)  
* **Rest:** "\~" (Silence)  
* **Subdivision:** "\[0 1\]" (Halves duration)  
* **Alternation:** "\<0 1\>" (Selects 0 on cycle 1, 1 on cycle 2\)  
* **Speed:** "0\*2" (Plays 0 twice in the slot)  
* **Elongation:** "0@2" (Extends duration)

**Acceptance Criteria:**

* \[ \] **Unit Test:** parse("\<0 1\>") returns 0 when cycle=0 and 1 when cycle=1.  
* \[ \] **Unit Test:** parse("\[0 1\]\*2") returns 4 events: 0, 1, 0, 1\.

**Design Notes (Uzu Problem Zoo):**

* **Alignment vs Operation:** Encoding *how* arguments align in time is distinct from *what* a function does. Avoid collapsing these into a single operator; model alignment explicitly in the AST or transformation pipeline.  
* **Patterns of Functions:** Treat functions as first-class pattern values (e.g., patterning `fast`, `ply`, `mask`), or explicitly block this feature until supported.  
* **Join/Bind Semantics:** Functions like `ply` depend on join order (e.g., `squeezeJoin` + `fast` + `pure`). Tests must pin exact event spans, not just counts.  
* **Notation Flexibility:** Users often try "uzu/mondo" notation in mini-notation contexts; keep the grammar extensible and avoid hardcoding parser decisions that block future syntax.  
* **Cross-Implementation Tests:** Prefer event-trace snapshot tests (pattern → spans/values) in addition to parser unit tests, so behavior stays consistent across ports.

### **Story A4: The Microservice Wrapper**

As the DevOps Engineer, I need to package Drift as a stateless HTTP server.

**Acceptance Criteria:**

* \[ \] **Endpoint:** POST /morph accepts the JSON Configuration.  
* \[ \] **Validation:** Returns 400 Bad Request if JSON fails Zod Schema validation.  
* \[ \] **State Management:** Hot-swaps the active pattern array atomically. The music does not stop when POST /morph is called.  
* \[ \] **Health Check:** GET /pulse returns 200 OK \+ Uptime.

## **Epic B: The Drift Standard Library (The "Port")**

Goal: Implement the mathematical functions required to play the Reference Examples.  
Constraint: Do not copy Tidal/Strudel source code. Re-implement the logic based on the descriptions below.

### **Story B1: Time Functions**

Implement the core time-warping logic.

* **slow(n):** Stretches time by factor n. (Query window becomes t / n).  
* **fast(n):** Compresses time by factor n.  
* **late(t):** Shifts time forward by t cycles.

### **Story B2: Structural Functions**

Implement functions that alter the pattern topology.

* **stack(\[p1, p2\]):** Plays multiple patterns simultaneously (Merge).  
* **jux(fn):** Creates stereo complexity.  
  * *Logic:* Spans the pattern into two. Left \= Original. Right \= fn(Original).  
* **chunk(n, fn):** Divides the cycle into n parts and applies fn to one part per cycle.

### **Story B3: Signal Functions (LFOs)**

Implement continuous control signals for parameters.

* **sine:** Returns a value 0.0 to 1.0 based on Math.sin(time).  
* **rand:** Returns a deterministic pseudo-random number based on the cycle count (must be seeded by time, so it's repeatable per cycle).  
* **perlin:** Returns Perlin noise based on time.

### **Story B4: Conditional Logic**

Implement probability and gating.

* **mask(pattern):** Only plays events when the boolean pattern is True.  
* **rarely(fn):** Applies fn with a probability of \~10%.  
* **degrade:** randomly drops 50% of events.

## **Epic C: The Oblique Agent (Cognitive Layer)**

**Tech Stack:** Python/Node.js (AI Logic).

### **Story C1: The "Recipe Book" RAG**

As the Agent, I need to verify my generated code against a library of known-good patterns to prevent hallucinations.

**Acceptance Criteria:**

* \[ \] **Vector Store:** Contains the drift\_reference\_spec.md examples.  
* \[ \] **Injection:** When user asks for "Polyrythm," the system injects the JSON snippet for {"func": "jux", "args": \[{"func": "rev"}\]}.

## **Epic D: Audio Infrastructure (SuperDirt)**

### **Story D1: SuperCollider Bootstrap**

As the System, I need SuperCollider to boot into a ready state without manual intervention.

**Technical Context:** startup.scd script.

* **Port:** 57120\.  
* **Buffers:** Allocate enough buffers for Dirt (s.options.numBuffers \= 1024 \* 256).  
* **Samples:** Load standard Dirt samples.

### **Story D2: Xenharmonic Support**

As the Audio Engine, I need to support microtonal scales.

**Acceptance Criteria:**

* \[ \] **Scala Loading:** Script must execute \~dirt.loadScalaFiles.  
* \[ \] **OSC Mapping:** When Drift sends tune: 'iraq', SuperDirt must apply the frequency map.

# **3\. Non-Functional Specifications**

### **3.1 Licensing & Compliance (The GPL Firewall)**

* **Repository:** Drift must be in its own public repository (drift-engine).  
* **License File:** The root of the Drift repo must contain LICENSE (GPL-3.0).  
* **Docker:** The Drift Docker image must include the source code or a link to it (to satisfy GPL distribution rules).  
* **Oblique:** Must reside in a separate private repository and *never* reference Drift classes directly.

### **3.2 Performance**

* **Polyphony:** Engine must support 100+ concurrent events per second without event loop lag \> 5ms.  
* **Memory:** Garbage collection must be optimized. Do not create new Closures inside the tick loop.

# **4\. Data Models (Zod Schema)**

The Drift Microservice must validate all inputs against this schema before processing.

import { z } from 'zod';

const LayerSchema \= z.object({  
  type: z.literal('layer'),  
  name: z.string(),  
  instrument: z.string(),  
    
  // Source: The "Mini-Notation" String  
  source: z.object({  
    type: z.literal('pattern'),  
    pattern: z.string()  
  }),

  // Physics: Sent to SuperDirt (DSP)  
  params: z.record(z.union(\[z.number(), z.string()\])).optional(),  
    
  // Logic: Functional Transformations (CPU)  
  transformations: z.array(z.object({  
    func: z.enum(\['slow', 'fast', 'late', 'mask', 'euclid', 'jux', 'chunk', 'rarely'\]),  
    args: z.array(z.any())  
  })).optional()  
});

const StackSchema \= z.object({  
  type: z.literal('stack'),  
  transformations: z.array(z.any()).optional(),  
  children: z.array(z.lazy(() \=\> z.union(\[LayerSchema, StackSchema\])))  
});

export const ConfigurationSchema \= z.object({  
  meta: z.object({ title: z.string(), cps: z.number().optional() }),  
  root: StackSchema  
});  
