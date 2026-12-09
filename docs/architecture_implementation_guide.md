# **The Eno Machine: "Oblique & Drift"**

**Architecture & Implementation Guide**

## **1\. Conceptual Architecture Map**

**The System:** "Oblique" is a Generative Music Pipeline that translates human imagination into infinite audio streams. It is composed of three distinct systems, isolated by network protocols to manage licensing and complexity.

\[ USER INTENT \]  
       |  
       |  (Natural Language: "Make it sound like Mars in 1950")  
       v  
\+---------------------------------------------------------------+  
|  1\. OBLIQUE (The Brain)                                       |  
|  \-----------------------------------------------------------  |  
|  • Responsibility: Composition, Strategy, Vibe Translation    |  
|  • Build Type:     Proprietary AI Wrapper (Build)             |  
|  • Dependencies:   OpenAI GPT-4/5 Agents, Vector DB (RAG)     |  
|  • Output:         Recursive JSON Configuration               |  
\+---------------------------------------------------------------+  
       |  
       |  (HTTP / JSON Payload)  \<-- THE GPL FIREWALL  
       v  
\+---------------------------------------------------------------+  
|  2\. DRIFT (The Engine)                                        |  
|  \-----------------------------------------------------------  |  
|  • Responsibility: Timing, Phasing Logic, Pattern Math        |  
|  • Build Type:     Clean Room Port of TidalCycles (Build)     |  
|  • Tech Stack:     TypeScript / Node.js Microservice          |  
|  • License:        GPL-3.0 (Open Source)                      |  
|  • Output:         OSC Bundles (Timestamped Events)           |  
\+---------------------------------------------------------------+  
       |  
       |  (OSC / UDP Port 57120\)  
       v  
\+---------------------------------------------------------------+  
|  3\. SUPERDIRT (The Voice)                                     |  
|  \-----------------------------------------------------------  |  
|  • Responsibility: Synthesis, Sampling, DSP Effects (Physics) |  
|  • Build Type:     3rd Party Package (Configure Only)         |  
|  • Tech Stack:     SuperCollider / SuperDirt Quark            |  
|  • Output:         High-Fidelity Stereo Audio                 |  
\+---------------------------------------------------------------+

## **2\. Scope and Vision**

**The Goal:** To build **Oblique**, a "Living Music Channel System."

Unlike a static playlist or a genre-morphing tool, Oblique allows users to define **Streaming Channels** based on pure imagination. A user prompts a channel (e.g., *"A 1950s kitchen radio playing in an empty mall"*), and the system generates an infinite, non-repeating audio stream.

### **Component Breakdown**

1. **Oblique (The Conductor):**  
   * **What we build:** A Multi-Agent orchestration layer (Director/Composer/Critic).  
   * **Dependencies:** Requires access to LLM APIs (OpenAI) and a Vector Store for musical strategies.  
   * **Constraint:** Must never import Drift code directly (License Safety).  
2. **Drift (The Engine):**  
   * **What we build:** A **Pattern Runtime Interpreter**. This is a "Clean Room" implementation of the TidalCycles mathematical core (slow, euclid, stack) rewritten in TypeScript.  
   * **Why build it?** We cannot use Strudel (AGPL) libraries directly in a proprietary product. We must build our own engine that *behaves* like Tidal but is architecturally distinct (Microservice).  
3. **SuperDirt (The Voice):**  
   * **What we build:** Nothing. We configure it.  
   * **Role:** It is the standard audio engine used by the Live Coding community. We treat it as a "Black Box" that turns OSC commands into sound.

## **3\. Core Concepts: Time & Harmony**

The system supports distinct architectures for both **Time** (Rhythm) and **Harmony** (Pitch).

### **Time Architecture Requirements**

* **Concept:** The engine must support two timing modes simultaneously.  
  * **The Mobile (Eno/Ambient):** Layers have **Incommensurable (Coprime)** loop lengths (e.g., 17s vs 23s). They drift freely.  
  * **The Grid (Techno/Bossa):** Layers have **Divisible** loop lengths (Bars/Beats). They lock to a master clock.  
* **Engineering Requirement (Drift Mitigation):** Node.js setInterval is imprecise. The engine must implement a **Self-Correcting Clock**.  
  * *Mechanism:* Use process.hrtime (High Resolution Time) to calculate the delta between the *expected* wake-up time and the *actual* wake-up time, adjusting the next timeout to compensate.  
  * *Lookahead:* The engine schedules events 100ms into the future to ensure SuperCollider receives them before the audio cursor passes.

### **Harmonic Architecture Requirements**

* **Standard** (12-TET): Uses scale() (e.g., Minor, Lydian).  
  * *Requirement:* Drift Engine must contain a **Scale Dictionary** (Map of ScaleName \-\> Integer\[\]). It must calculate MIDI note offsets *before* sending OSC (e.g., scale('minor', 2\) \-\> Note \+ 3).  
* **Xenharmonic (Microtonal):** Uses tune() (e.g., iraq, hexany1).  
  * *Requirement:* Drift Engine acts as a **Pass-Through**. It sends the tune string directly to SuperDirt via OSC. It does *not* calculate frequencies; it relies on SuperDirt's Scala Archive.

## **4\. The "Cartridges": Pattern Types**

Each "Layer" in the JSON is a cartridge. The Engine must validate distinct parameters for each type.

| Type | Description | Mandatory Params | Optional Physics |
| :---- | :---- | :---- | :---- |
| **A. Texture** | Static drones. Sustain infinite. | s, legato: 1 | lpf, room |
| **B. Stem** | Pre-recorded samples. | s, speed | gain, pan |
| **C. Structure** | Melodic phrases/Rhythms. | s, n, scale/tune | vowel, shape |

## **5\. The Stack: Build Strategy & Architecture**

### **The "Clean Room" Build Protocol**

We are **NOT** doing a line-by-line port of Tidal/Strudel source code (Risk: GPL Infection of proprietary logic). We are implementing a **Behavioral Specification**.

1. **Input:** The drift\_reference\_spec.json (Reference Examples).  
2. **Process:** Test-Driven Development (TDD).  
   * *Write a Test:* "Given JSON Input X, the Engine must emit OSC Message Y at Time T."  
   * *Write Code:* Implement the TypeScript logic to pass the test.  
   * *Constraint:* Developers must **not** copy logic from Tidal's Haskell source. They must re-derive the math (e.g., "How do I distribute 3 beats over 8 steps?") from mathematical principles.

**Uzu Notation Considerations (Problem Zoo):**

* **Alignment vs Operation:** Do not conflate "how arguments align in time" with "what a function does." If alignment affects behavior, model it explicitly (AST or transformation pipeline).  
* **Patterns of Functions:** Function values should be first-class patterns or explicitly forbidden until supported.  
* **Join/Bind Semantics:** Combinators like `ply` depend on join order (e.g., `squeezeJoin` + `fast` + `pure`). Tests must verify exact spans, not just event counts.  
* **Notation Flexibility:** Expect users to try mondo/uzu-style notation. Keep the grammar extensible; avoid irreversible parser choices.  
* **Cross-Implementation Tests:** Add event-trace snapshots (pattern → spans/values) to lock behavior across ports.  
* **Stepcount Awareness:** State whether Drift is stepcount-aware; tests should match that choice to avoid false equivalence.
* **Porting Notes:** See _docs/porting_notes.md for parser/AST and semantics baselines.

### **Tech Stack**

* **Runtime:** Node.js v20+ (Required for stable hrtime).  
* **Language:** TypeScript 5.0+ (Strict Mode).  
* **Validation:** Zod 3.x (Runtime Schema Validation).  
* **Network:** node-osc (UDP Communication).  
* **Server:** Express 4.x (HTTP API for Oblique).

### **The Firewall Strategy (Licensing)**

* **Drift (The Engine):** **GPL-3.0**. It is a standalone microservice. This allows us to use a "Clean Room" port of Tidal logic concepts without legal risk to the proprietary layer.  
* **Oblique (The Wrapper):** **Proprietary**. It generates *data* (JSON/Strings). It communicates with Drift **only** via HTTP/JSON. This prevents the GPL license from "infecting" your proprietary AI logic.

## **6\. Technical Implementation (Drift Microservice)**

This is a **Recursive Pattern Runtime Interpreter**. It recursively walks the JSON tree to compile transformations (slow, bank, mask) before execution.

### **Dependencies**

npm install node-osc express body-parser zod  
npm install \--save-dev typescript @types/node @types/node-osc @types/express

### **The Engine Code (DriftService.ts)**

import { Client, Message } from 'node-osc';  
import express from 'express';  
import bodyParser from 'body-parser';  
import { z } from 'zod';

// 1\. Connection to Sound Engine  
const oscClient \= new Client('127.0.0.1', 57120);

// \==========================================  
// CORE TYPES: Functional Patterns  
// \==========================================

type Time \= number;  
type Span \= { begin: Time; end: Time };  
type Event\<T\> \= { value: T; whole: Span; part: Span };  
type Pattern\<T\> \= (arc: Span) \=\> Event\<T\>\[\];

// Context passed down during recursion (The "Bank/Mask" logic)  
type CompileContext \= {  
  speed: number;  
  bank?: string;  
  globalParams: Record\<string, any\>;  
};

// \==========================================  
// PATTERN PRIMITIVES (The Math)  
// \==========================================

function sequence(items: (number | null)\[\]): Pattern\<number\> {  
  return (arc: Span) \=\> {  
    const events: Event\<number\>\[\] \= \[\];  
    const stepSize \= 1 / items.length;  
    items.forEach((item, i) \=\> {  
      if (item \=== null) return;  
      const start \= i \* stepSize;  
      const end \= start \+ stepSize;  
      if (start \< arc.end && end \> arc.begin) {  
        events.push({  
          value: item,  
          whole: { begin: start, end: end },  
          part: { begin: Math.max(start, arc.begin), end: Math.min(end, arc.end) }  
        });  
      }  
    });  
    return events;  
  };  
}

function slow\<T\>(factor: number, pattern: Pattern\<T\>): Pattern\<T\> {  
  return (arc: Span) \=\> {  
    const warpedArc \= { begin: arc.begin \* factor, end: arc.end \* factor };  
    const events \= pattern(warpedArc);  
    return events.map(e \=\> ({  
      ...e,  
      whole: { begin: e.whole.begin / factor, end: e.whole.end / factor },  
      part: { begin: e.part.begin / factor, end: e.part.end / factor }  
    }));  
  };  
}

// \==========================================  
// THE RECURSIVE INTERPRETER  
// \==========================================

class DriftEngine {  
  private activePatterns: { pattern: Pattern\<number\>, params: any }\[\] \= \[\];

  public loadConfig(rootNode: any) {  
    console.log("Compiling Recursive Score...");  
    this.activePatterns \= \[\]; // Clear current state  
      
    // Start recursion  
    this.compileNode(rootNode, { speed: 1, globalParams: {} });  
  }

  private compileNode(node: any, ctx: CompileContext) {  
    // 1\. Update Context based on this node's transformations  
    let currentSpeed \= ctx.speed;  
    let currentParams \= { ...ctx.globalParams, ...(node.params || {}) };

    if (node.transformations) {  
      node.transformations.forEach((t: any) \=\> {  
        if (t.func \=== 'slow') currentSpeed \*= t.args\[0\];  
        if (t.func \=== 'bank') currentParams\['bank'\] \= t.args\[0\];  
        // TODO: Handle 'mask', 'late', 'fast' here  
      });  
    }

    // 2\. Handle Logic depending on Type  
    if (node.type \=== 'stack' && node.children) {  
      // RECURSION: Dive deeper  
      node.children.forEach((child: any) \=\> {  
        this.compileNode(child, {   
          speed: currentSpeed,   
          bank: ctx.bank, // Pass down bank? usually params handle this  
          globalParams: currentParams   
        });  
      });  
    }   
    else if (node.type \=== 'layer') {  
      // LEAF: Create the Pattern  
      // We apply the accumulated 'currentSpeed' to the base sequence  
      let p \= sequence(this.parsePatternString(node.pattern || "0"));  
        
      // Apply cycleSeconds if defined (legacy override), otherwise use accumulated speed  
      const totalSpeed \= node.cycleSeconds ? node.cycleSeconds : currentSpeed;  
      p \= slow(totalSpeed, p);

      // Register for playback  
      this.activePatterns.push({  
        pattern: p,  
        params: { ...currentParams, instrument: node.instrument }  
      });  
    }  
  }

  private parsePatternString(str: string): (number | null)\[\] {  
    // Placeholder for the MiniParser logic  
    // Returns \[0, null, 4, 7\]  
    return \[0\];   
  }

  public tick(now: Time, lookahead: Time) {  
    const arc \= { begin: now, end: now \+ lookahead };  
      
    this.activePatterns.forEach(layer \=\> {  
      const events \= layer.pattern(arc);  
      events.forEach(e \=\> {  
        if (e.whole.begin \>= arc.begin && e.whole.begin \< arc.end) {  
          this.trigger(e.value, layer.params);  
        }  
      });  
    });  
  }

  private trigger(note: number, params: any) {  
    const msg \= new Message('/play2');  
    msg.append("s"); msg.append(params.instrument || "superpiano");  
    msg.append("n"); msg.append(note);  
      
    // Append all accumulated params (bank, lpf, room, tune)  
    Object.entries(params).forEach((\[k, v\]) \=\> {  
      if (k \!== 'instrument') {  
        msg.append(k); msg.append(v as string | number | number\[\]);  
      }  
    });  
      
    oscClient.send(msg);  
    console.log(\`Trigger: ${params.instrument} note:${note}\`);  
  }  
}

// \==========================================  
// RUNTIME  
// \==========================================

const engine \= new DriftEngine();  
const app \= express();  
app.use(bodyParser.json());

app.post('/morph', (req, res) \=\> {  
  try {  
    // TODO: Zod Validate req.body here  
    engine.loadConfig(req.body.root ? req.body.root : { type: 'stack', children: req.body });  
    res.json({ status: "success" });  
  } catch (e) {  
    res.status(500).json({ error: e });  
  }  
});

app.listen(3000, () \=\> console.log("Drift Engine listening on port 3000"));

// Clock  
let time \= 0;  
setInterval(() \=\> {  
  engine.tick(time, 0.1);  
  time \+= 0.1;  
}, 100);

## **7\. The Oblique System (Cognitive Architecture)**

This is a **Proprietary Multi-Agent System** that acts as the "Brain."

### **7.1 Agent Roles**

The generation process is split into specialized roles to prevent context pollution and hallucination.

1. **The Director (Router):**  
   * *Input:* Raw User Stream ("I want Christmas Techno").  
   * *Goal:* Semantic Analysis.  
   * *Output:* High-level Tags ({ genre: 'techno', mood: 'festive', technique: 'glitch' }).  
2. **The Librarian (RAG):**  
   * *Input:* Tags from Director.  
   * *Action:* Queries the **Vector Database**.  
   * *Output:* Retrieves specific JSON snippets (techno\_kick\_pattern, sleigh\_bells\_sample, glitch\_mask\_logic).  
3. **The Composer (Generator):**  
   * *Input:* User Request \+ RAG Snippets.  
   * *Action:* Assembles the recursive JSON tree. It does *not* invent new math; it assembles known working blocks.  
4. **The Critic (Eval):**  
   * *Action:* Validates the JSON against DriftReferenceSpec. Checks if the Vibe matches the Request.  
   * *Outcome:* If score \< 0.8, loop back to Composer with feedback.

### **7.2 The Knowledge Graph (Vector Store)**

To handle "Bossa Nova" and "Holiday Music," we do not rely on zero-shot generation. We curate a **Strategy Library**.

* **strategies.md (Embeddings):**  
  * **Chunk 1: Bossa Nova:** Definitions for Clave patterns \[x . . x . . x .\] and syncopated Guitar chords.  
  * **Chunk 2: Holiday:** Definitions for s("sleigh\_bells") and scale("major") with trill patterns.  
  * **Chunk 3: Mashups:** Logic for running two stacks at different BPMs (Polymetric).

### **7.3 Evaluation Framework (OpenAI Evals)**

We implement a continuous integration loop for the "Art."

* **Syntax Eval:** Is the JSON valid Zod schema?  
* **Vibe Eval (LLM-as-Judge):**  
  * *Prompt:* "The user asked for 'Dark Techno'. The generated JSON uses scale('major') and bpm(80). Rate 1-5."  
  * *Pass Criteria:* Score \> 4\.

### **7.4 Prompt Engineering (The Composer)**

ROLE: You are the Lead Composer for the Oblique System.

INPUT:  
1\. User Intent: "Christmas Techno"  
2\. RAG Context:  
   \- \[Snippet A\]: Standard Techno Kick (4/4)  
   \- \[Snippet B\]: Sleigh Bells Pattern (16th notes)  
   \- \[Snippet C\]: Glitch Masking Technique

TASK:  
Combine these snippets into a valid Drift JSON Configuration.  
\- Use a 'stack' for the Techno Kick (Grid Mode).  
\- Use a parallel 'stack' for the Sleigh Bells (Grid Mode).  
\- Apply a 'glitch mask' to the bells to make it modern.

OUTPUT:  
JSON Only. Validate against DriftSchema before replying.

## **8\. Deployment Architecture & Channel Management**

### **8.1 Cloud Infrastructure (AWS/GCP)**

The system deploys as three independent services:

1. **Oblique Service** (Proprietary)
   * **Role:** Channel orchestrator, AI agent runtime, web API
   * **Tech:** Node.js/TypeScript, Express, OpenAI Agents SDK
   * **Database:** PostgreSQL with pgvector extension
   * **Deployment:** Single ECS task or Kubernetes deployment
   * **Endpoints:**
     * POST /channels (Create new channel)
     * POST /channels/:id/morph (Trigger manual morph)
     * GET /channels/:id (Get channel status)
     * PATCH /channels/:id (Pause/resume/stop)

2. **Drift Service** (GPL-3.0)
   * **Role:** Pattern runtime interpreter, OSC generator
   * **Tech:** Node.js/TypeScript, Express, node-osc
   * **Deployment:** **1:1 mapping** - One container instance per channel
   * **Orchestration:** Oblique spawns/terminates Drift containers via ECS/K8s API
   * **Endpoints:**
     * POST /morph (Receive new JSON configuration)
     * GET /pulse (Health check, uptime, timing metrics)

3. **SuperDirt Service** (3rd Party)
   * **Role:** Audio synthesis engine
   * **Tech:** SuperCollider/SuperDirt Quark
   * **Deployment:** Separate EC2 instance or container
   * **Communication:** Receives OSC on UDP port 57120
   * **Future:** Audio output piped to FFmpeg/AWS MediaLive for RTMP streaming

### **8.2 Channel Lifecycle Management**

**Channel Creation Flow:**
1. User submits prompt via web UI: "Icelandic polymorph whale techno"
2. Oblique Director agent analyzes prompt → tags
3. Oblique Librarian queries pgvector for relevant strategies
4. Oblique Composer generates initial Drift JSON
5. Oblique Critic validates (score > 0.8 required)
6. Oblique spawns new Drift container (ECS task or K8s pod)
7. Oblique sends initial JSON to Drift's /morph endpoint
8. Drift begins generating OSC → SuperDirt
9. Channel record created in database with status='running'

**Channel Morphing Flow (4 Trigger Types):**

* **Agentic Trigger:** Timer-based (e.g., every 15 minutes)
  * Oblique Composer generates variation based on current state
  * Critic validates → sends to Drift /morph
  * MorphHistory record created with trigger_type='agentic'

* **Manual Trigger:** Creator adjusts UI controls
  * Web UI sends PATCH /channels/:id with parameter changes
  * Oblique merges changes into current config
  * Sends updated JSON to Drift /morph

* **Chat Trigger:** Twitch/YouTube comments
  * External service monitors chat, filters for music commands
  * Sends morph request to Oblique with context
  * Guardrails applied (rate limiting, banned words)
  * Composer generates morph influenced by chat sentiment

* **External Data Trigger:** Weather/news feeds
  * Background agent monitors external APIs
  * Detects significant changes (e.g., weather shift)
  * Triggers morph with contextual prompt

**Channel Termination:**
* User stops channel → Oblique terminates Drift container
* Channel status set to 'stopped'
* Configuration preserved in database for potential resume

### **8.3 Database Schema (PostgreSQL + pgvector)**

```sql
-- Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- Channels: Core channel registry
CREATE TABLE channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  creator_prompt TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('running', 'paused', 'stopped')),
  drift_instance_url TEXT,
  current_config JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  last_morph_at TIMESTAMPTZ
);

CREATE INDEX idx_channels_status ON channels(status) WHERE status = 'running';

-- Morph Triggers: Configuration for automated morphing
CREATE TABLE morph_triggers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('agentic', 'manual', 'chat', 'external')),
  source TEXT, -- e.g., 'twitch:channel_name', 'weather:openweathermap'
  interval_minutes INTEGER, -- For agentic triggers
  rules JSONB, -- Guardrails: { maxMorphsPerHour: 4, bannedWords: [...] }
  enabled BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_morph_triggers_channel ON morph_triggers(channel_id);

-- Morph History: Audit log of all morphs
CREATE TABLE morph_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  trigger_type TEXT NOT NULL,
  trigger_source TEXT,
  input_prompt TEXT, -- What caused the morph
  generated_config JSONB NOT NULL,
  critic_score FLOAT, -- 0.0 to 1.0
  applied BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_morph_history_channel_time ON morph_history(channel_id, created_at DESC);

-- Musical Strategies: RAG knowledge base
CREATE TABLE musical_strategies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  strategy_json JSONB NOT NULL, -- Drift JSON snippet
  tags TEXT[] DEFAULT '{}',
  embedding vector(1536), -- OpenAI text-embedding-3-small
  source TEXT NOT NULL CHECK (source IN ('curated', 'learned')),
  usage_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Vector similarity search index (IVFFlat for performance)
CREATE INDEX idx_strategies_embedding ON musical_strategies 
  USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);

CREATE INDEX idx_strategies_tags ON musical_strategies USING GIN(tags);
```

### **8.4 Observability & Monitoring**

**Structured Logging (Winston/Pino):**
* **Oblique:** Agent decisions, morph triggers, RAG queries, API requests
* **Drift:** OSC message counts, timing drift metrics, pattern compilation time
* **Log Format:** JSON with correlation IDs (channel_id, morph_id)

**Metrics (Prometheus):**
* **Oblique Metrics:**
  * `oblique_channels_active` (gauge)
  * `oblique_morphs_total` (counter, labeled by trigger_type)
  * `oblique_morph_critic_score` (histogram)
  * `oblique_agent_tokens_used` (counter, labeled by agent_role)
  * `oblique_rag_query_latency` (histogram)

* **Drift Metrics:**
  * `drift_osc_messages_sent` (counter)
  * `drift_timing_drift_ms` (gauge) - Difference between expected and actual tick time
  * `drift_active_patterns` (gauge)
  * `drift_morph_compile_time_ms` (histogram)
  * `drift_cpu_usage_percent` (gauge)

**Health Checks:**
* Oblique: GET /pulse → Returns database connectivity, active channels count
* Drift: GET /pulse → Returns uptime, last OSC send time, timing drift

**Alerting:**
* Drift timing drift > 10ms sustained → Alert (audio quality degradation)
* Oblique morph failure rate > 20% → Alert (agent quality issue)
* Channel crash (Drift container exit) → Auto-restart with last known config
