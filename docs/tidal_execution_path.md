# TidalCycles Execution Path: User Input → OSC → SuperDirt

**Purpose:** Understand the complete data flow to ensure Drift port is architecturally sound.

## The Complete Path

### 1. USER INPUT (Haskell REPL)
```haskell
d1 $ sound "bd sn" # gain 0.8
```

### 2. PARSING (if mini-notation)
**File:** `tidal-core/src/Sound/Tidal/ParseBP.hs`
- Mini-notation string `"bd sn"` → Pattern structure
- Creates `Pattern String` with 2 events per cycle

### 3. PATTERN CONSTRUCTION
**File:** `tidal-core/src/Sound/Tidal/Pattern.hs`
- `sound :: Pattern String -> ControlPattern`
- Converts to `Pattern ValueMap` where ValueMap = `Map String Value`
- `sound "bd sn"` becomes Pattern with `{sound: "bd"}` and `{sound: "sn"}`

### 4. PATTERN COMBINATION (#)
**File:** `tidal-core/src/Sound/Tidal/Core.hs`
- `(#)` operator combines ControlPatterns
- `sound "bd sn" # gain 0.8` merges ValueMaps
- Result: `{sound: "bd", gain: 0.8}` and `{sound: "sn", gain: 0.8}`

### 5. STREAM ASSIGNMENT (d1)
**File:** `tidal-core/src/Sound/Tidal/Stream.hs`
- `d1` is a Stream that queries the pattern
- Stream has a clock that ticks (typically 20 ticks per cycle)
- On each tick, queries pattern for current time arc

### 6. PATTERN QUERY
**Type:** `Pattern a = State -> [Event a]`
- Stream queries: `pattern(State(Arc(now, now+lookahead), Map))`
- Pattern returns `[Event ValueMap]` for that time window
- Each Event has: `whole` (full event span), `part` (queried portion), `value` (ValueMap)

### 7. EVENT SCHEDULING
**File:** `tidal-core/src/Sound/Tidal/Stream.hs`
- Events are scheduled based on their `whole.start` time
- Stream maintains a queue of upcoming events
- Events are sent slightly ahead of time (latency compensation)

### 8. OSC MESSAGE CONSTRUCTION
**File:** `tidal-link/src/Sound/Tidal/Link.hs` or Stream module
- For each Event:
  - Extract ValueMap: `{sound: "bd", gain: 0.8, ...}`
  - Convert to OSC message format
  - Add timing information (cps, cycle, delta)

**OSC Message Structure:**
```
/dirt/play [
  cps: 0.5625,           # cycles per second
  cycle: 123.456,        # cycle number (float)
  delta: 0.5,            # event duration in cycles
  orbit: 0,              # output bus
  sound: "bd",           # sample name
  gain: 0.8,             # amplitude
  pan: 0.5,              # stereo position
  ... other params
]
```

### 9. OSC TRANSMISSION
**Protocol:** UDP to localhost:57120 (default SuperDirt port)
- TidalCycles uses `hosc` library (Haskell OSC)
- Sends OSC bundles with timestamp
- SuperDirt receives and schedules

### 10. SUPERDIRT PROCESSING
**SuperCollider Side:**
- SuperDirt receives OSC message
- Looks up sample: `sound: "bd"` → loads `bd/bd-0.wav`
- Applies parameters: gain, pan, filters, effects
- Schedules playback at precise time
- Sends audio to SuperCollider output

## Key Insights for Drift

### What Drift MUST Implement:
1. ✅ **Pattern type** - `(arc: Span) => Event<ValueMap>[]`
2. ✅ **ValueMap** - `Map<string, Value>`
3. ✅ **Pattern combinators** - fast, slow, stack, etc.
4. ✅ **# operator** - combine ControlPatterns
5. ✅ **Stream/Clock** - Query patterns on schedule (`Clock`, `DriftServer`)
6. ✅ **OSC message construction** - Convert events to OSC params (`DriftEngine`)
7. ✅ **OSC transmission** - Send to SuperDirt (`OSCClient`)

### What Oblique Provides:
- User input (natural language → JSON)
- Pattern selection/generation
- High-level musical intent

### What Drift Does:
- Receives JSON pattern description from Oblique
- Constructs Pattern objects
- Queries patterns for time windows
- Converts to OSC messages
- Sends to SuperDirt

### Critical Missing Pieces in Current Port:

#### 1. Stream/Clock System
**Status:** ✅ IMPLEMENTED
**Notes:** 
- `Clock` ticks with drift correction
- `DriftServer` schedules pattern queries

**Haskell Reference:**
```haskell
-- tidal-core/src/Sound/Tidal/Stream.hs
data Stream = Stream {
  sConfig :: Config,
  sBusses :: MVar [Int],
  sListen :: Maybe O.UDP,
  sPMapMV :: MVar PlayMap,
  sInput :: MVar StateMap,
  sOutput :: MVar ControlPattern,
  sTempoMV :: MVar Tempo,
  sGlobalFMV :: MVar (ControlPattern -> ControlPattern)
}
```

#### 2. OSC Message Construction
**Status:** ✅ IMPLEMENTED
**Notes:**
- `DriftEngine` builds OSC params (including cps/cycle/delta/orbit)
- Handles string, number, and array values

**Haskell Reference:**
```haskell
-- Converts Event to OSC message
toOSC :: Double -> Event ValueMap -> [(Double, O.Message)]
```

#### 3. OSC Transmission
**Status:** ✅ IMPLEMENTED
**Notes:**
- `OSCClient` sends `/dirt/play` via `node-osc`

**TypeScript Options:**
- `osc` npm package
- `node-osc` package
- Custom UDP implementation

## Validation Path

To verify our port works:

### Test 1: Pattern Query
```typescript
const pattern = hash(
  sound(sequence(['bd', 'sn'])),
  gain(pure(0.8))
);

const events = pattern({ begin: 0, end: 1 });
// Should return 2 events with correct ValueMaps
```

### Test 2: OSC Message Generation
```typescript
const event = events[0];
const osc = eventToOSC(event, { cps: 0.5625, cycle: 0 });
// Should produce valid OSC message
```

### Test 3: SuperDirt Reception
```bash
# In SuperCollider
~dirt.receiveAction = { |msg| msg.postln };
# Should see OSC messages arriving
```

### Test 4: Audio Output
```typescript
// Send actual OSC to SuperDirt
// Should hear "bd" sample playing
```

## Architecture Gaps

### Current State:
- ✅ Pattern functions (177/208 UI.hs, 1/39 Control.hs)
- ✅ Value types
- ✅ ControlPattern infrastructure
- ✅ Stream/Clock
- ✅ OSC layer
- ❌ Integration with Oblique

### Required Next Steps:
1. **Test with SuperDirt** - Verify audio output end-to-end
2. **Build Oblique integration** - JSON → Patterns → OSC

## Conclusion

**YOUR CONCERN IS VALID.**

We've been porting pattern functions but haven't validated the **complete execution path**. We need:

1. ✅ Pattern engine (mostly done)
2. ✅ Stream/Clock system
3. ✅ OSC message layer
4. ❌ Integration testing with SuperDirt

**RECOMMENDATION:**
- Finish porting remaining pattern functions (32 left)
- Then implement Stream/Clock
- Then implement OSC layer
- Then test end-to-end with SuperDirt

This ensures we have a **complete, working system** not just isolated functions.
