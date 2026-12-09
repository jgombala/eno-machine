const textureControls = [
  { id: "texture.level", label: "Level", initial: 28 },
  { id: "texture.motion", label: "Motion → Gate", initial: 55 },
  { id: "texture.delay", label: "Delay send", initial: 22 },
];

const knob = (id, label, initial) => ({ id, label, initial });
const stationScene = {
  label: "Red Desert Relay station",
  image: "./assets/relay-station.webp",
};

export const CONTROL_IDS = {
  "voice.cutoff": 0,
  "voice.resonance": 1,
  "voice.color": 2,
  "voice.decay": 3,
  "voice.accent": 4,
  "drums.kick": 5,
  "drums.clap": 6,
  "drums.hats": 7,
  "drums.kit": 8,
  "voice.motion": 9,
  "voice.echo": 10,
  "voice.lowMids": 11,
  "voice.drive": 12,
  "voice.grit": 13,
  "glass.drone": 14,
  "glass.reverb": 15,
  "glass.overdrive": 16,
};

export const ROOM_CONFIGS = {
  "/rooms/moss-creek": {
    title: "Moss Creek", scene: { label: "Moss Creek forest scene" },
    rackName: "Creek voices", number: "01", bpm: 96, seed: 0x4d4f5353,
    profile: 0, renderer: "native", texturePitch: 0.79,
    placeholder: "Let warmer light through the canopy",
    presets: [
      { name: "Soft mist", detail: "Sparse percussion and a soft filter. Mist settles over the creek." },
      { name: "Canopy light", detail: "A brighter wavetable and a higher motif. Warm light filters through the canopy." },
      { name: "Cold rain", detail: "Looser percussion and a longer reverb tail. Cool fog gathers around the glass." },
    ],
    controls: [
      { label: "Creek voices", knobs: [
        knob("voice.cutoff", "Cutoff", 39), knob("voice.resonance", "Resonance", 32),
        knob("voice.color", "Wave color", 42), knob("voice.decay", "Reverb", 39),
        knob("voice.accent", "Lead level", 50),
      ] },
      { label: "Drums", knobs: [knob("drums.kick", "Kick", 68), knob("drums.hats", "Hats", 68)] },
      { label: "Canopy texture", knobs: textureControls },
    ],
  },
  "/rooms/red-desert-relay": {
    title: "Red Desert Relay", scene: stationScene,
    rackName: "Glass Chamber", number: "02", bpm: 95, seed: 0x474c4153, theme: "relay-room",
    renderer: "glass-chamber", pattern: true, visualFeedback: false,
    listeningLab: "/listening-lab/?compare=wobbles-glass-chamber&view=mel",
    alternate: { label: "Intercom rack", href: "#/rooms/red-desert-relay/intercom" },
    placeholder: "More reverb and less overdrive",
    presets: [
      { name: "Distant pressure", detail: "Bring the bowed drone back toward the center." },
      { name: "Open chamber", detail: "Let a brighter drone cut through the reflections." },
      { name: "Dark reflections", detail: "Close the filter for a darker drone." },
    ],
    directions: [/\b(distant|pressure|center)\b/i, /\b(open|bright|chamber)\b/i, /\b(dark|fog|reflections)\b/i],
    controls: [
      { label: "Glass Chamber", knobs: [
        knob("glass.drone", "Drone", 50), knob("glass.reverb", "Reverb", 50), knob("glass.overdrive", "Overdrive", 50),
      ] },
    ],
  },
  "/rooms/red-desert-relay/intercom": {
    title: "Red Desert Relay", scene: stationScene,
    rackName: "Intercom-inspired acid", number: "02", bpm: 120, seed: 0x52445231, theme: "relay-room",
    listeningLab: "/listening-lab/",
    alternate: { label: "Glass Chamber", href: "#/rooms/red-desert-relay" },
    profile: 1, renderer: "open303", texturePitch: 1,
    placeholder: "More grit and less acid echo",
    presets: [
      { name: "Low signal", detail: "A darker pulse wave and tight reflections under the steady drums." },
      { name: "Open filter", detail: "A brighter filter and sharper acid accents." },
      { name: "Dust surge", detail: "Tighter intervals and longer synth reflections." },
    ],
    directions: [/\b(low|close|closed|darker|subdued)\b/i, /\b(open|acid|resonant)\b/i, /\b(dust|haze|shadow|surge)\b/i],
    controls: [
      { label: "Acid voice", knobs: [
        knob("voice.cutoff", "Cutoff", 43), knob("voice.resonance", "Resonance", 65),
        knob("voice.color", "Env Mod", 54), knob("voice.decay", "Decay", 42),
        knob("voice.accent", "Accent", 66),
        knob("voice.motion", "Motion → Synth gates", 75), knob("voice.echo", "Stereo echo", 64),
      ] },
      { label: "Acid effects", knobs: [knob("voice.drive", "Drive", 63), knob("voice.grit", "Grit", 83)] },
      { label: "808 drums", knobs: [
        knob("drums.kick", "Kick", 35), knob("drums.clap", "Clap", 60), knob("drums.hats", "Hats", 81),
        { id: "drums.kit", label: "Kick A/B", initial: 0, options: [
          { value: 0, label: "A · Original 808" },
          { value: 0.5, label: "B · Long pitch drop" },
          { value: 1, label: "Tight kick" },
        ] },
      ] },
      { label: "Low-mid texture", knobs: [knob("voice.lowMids", "Level", 90)] },
      { label: "Metallic texture", knobs: textureControls },
    ],
  },
};
