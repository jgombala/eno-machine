# GM Pack Playbook (Drift)

## Goal
Provide always-on GM instruments (e.g., `gm_acoustic_bass`, `gm_epiano1`) in Drift while keeping SuperDirt as the single audio engine for tight sync.

## Summary
- Generate a SuperDirt-ready GM sample pack from a SoundFont (.sf2).
- Load it automatically via `/morph` using `gmPack`.
- Apply explicit `gmMap` for GM instrument names (no silent fallback).

---

## 1) Generate GM Pack (WAV banks)

### Prereqs
- `fluidsynth` installed and in PATH.
- A GM SoundFont file, e.g. `FluidR3_GM.sf2`.

### Script
```
node packages/drift-legacy/scripts/build-gm-pack.mjs \
  --sf2 /path/to/FluidR3_GM.sf2 \
  --out /path/to/gm-pack/banks \
  --instruments gm_acoustic_bass,gm_epiano1,gm_piano
```

### Notes
- Output structure will be:
  - `banks/gm_acoustic_bass/*.wav`
  - `banks/gm_epiano1/*.wav`
  - `banks/gm_piano/*.wav`
- Override notes for all instruments with `--notes "31,36,43,48,55,60"` if needed.

---

## 2) Host the Pack

### Option A (Recommended for always-on)
- Put the `banks/` folder in a repo (public or private).
- Keep a stable URL for Drift to pull on boot.

### Option B (Local path)
- Keep the pack on disk and load it via `gmPack.paths`.

---

## 3) Always-on GM via /morph

Include `gmPack` + `gmMap` in your /morph payload.

```json
{
  "meta": { "version": "1.0", "title": "GM Always On" },
  "gmMap": {
    "gm_acoustic_bass": "gm_acoustic_bass",
    "gm_epiano1": "gm_epiano1"
  },
  "gmPack": {
    "repo": "https://github.com/your-org/drift-gm-pack",
    "bankPrefix": "gm_",
    "subdir": "banks"
  },
  "root": {
    "type": "layer",
    "instrument": "gm_acoustic_bass",
    "source": { "type": "sequence", "pattern": "0" }
  }
}
```

### Behavior
- Drift auto-loads the GM pack before compiling patterns.
- `gmMap` is **explicit**; no fallback if a mapping is missing.

---

## 4) Lazy-load via /crate (optional)

```bash
curl -sS -X POST http://localhost:3000/crate \
  -H 'content-type: application/json' \
  -d '{"repo":"https://github.com/your-org/drift-gm-pack","bankPrefix":"gm_","subdir":"banks"}'
```

---

## 5) Troubleshooting

### Error: `no synth or sample named 'gm_acoustic_bass' could be found`
- GM pack not loaded or bank prefix mismatch.
- Verify `/crate/samples` contains `gm_acoustic_bass`.
- Confirm `gmPack.bankPrefix` matches the bank folder names (`gm_`).

### Error: `Repo sample load did not register`
- SuperDirt did not register the bank within timeout.
- Check SuperDirt logs for load errors.
- Ensure the repo contains the expected folders.

---

## 6) Design Principles
- Single audio engine (SuperDirt) for timing stability.
- GM support stays inside SuperDirt via sample banks.
- No silent defaults: explicit `gmMap` required.

