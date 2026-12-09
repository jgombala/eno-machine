const commonDirections = [
  /\b(soft(?:er)?|mist(?:y)?|fog(?:gy)?|quiet(?:er)?|gentle|calm(?:er)?|still)\b/i,
  /\b(warm(?:er)?|bright(?:er)?|sun(?:light|rise)?|gold(?:en)?|light|bloom|canopy)\b/i,
  /\b(cold(?:er)?|cool(?:er)?|dark(?:er)?|rain(?:y|fall)?|storm(?:y)?|blue|loose(?:r)?)\b/i,
];

export function proposeRoomMorph(text, directions = [], supports = (id) => !id.startsWith("glass.")) {
  const updates = [];
  for (const clause of text.split(/[,;]|\b(?:and|then)\b/i)) {
    const quieter = /\b(less|quieter|lower|softer|reduce|subtle|sparse|dry|drier)\b/i.test(clause);
    const louder = /\b(more|higher|louder|raise|increase|heavy|stronger|wetter|deeper|strong)\b/i.test(clause);
    const acid = /\b(acid|303|synth)\b/i.test(clause);
    const glass = [
      ["glass.drone", /\b(drones?|bow)\b/i],
      ["glass.reverb", /\b(reverb|plate|ambience|wetter|drier)\b/i],
      ["glass.overdrive", /\b(drive|overdrive|distortion|saturation|grit|crunch)\b/i],
    ].filter(([id, words]) => supports(id) && words.test(clause));
    if (glass.length) {
      for (const [id] of glass) updates.push({ id, value: quieter ? 23 : 78 });
      continue;
    }
    if (/\b(flicker|motion|movement|chop|gating|gate)\b/i.test(clause)) {
      updates.push({ id: acid ? "voice.motion" : "texture.motion", value: quieter ? 22 : 85 });
    }
    if (/\b(echo|delay|drier|wetter|dry)\b/i.test(clause)) {
      updates.push(acid
        ? { id: "voice.echo", value: quieter ? 20 : louder ? 90 : 70 }
        : { id: "texture.delay", value: quieter ? 12 : louder ? 65 : 35 });
    }
    if (/\b(drive|overdrive|distortion|saturation)\b/i.test(clause)) {
      updates.push({ id: "voice.drive", value: quieter ? 26 : 84 });
    }
    if (/\b(grit|gritty|crunch)\b/i.test(clause)) {
      updates.push({ id: "voice.grit", value: quieter ? 18 : 86 });
    }
    if (/\b(texture|metal|signal)\b/i.test(clause) && (quieter || louder) && !/\b(flicker|motion|chop|echo|delay)\b/i.test(clause)) {
      updates.push({ id: "texture.level", value: quieter ? 15 : 53 });
    }
  }

  const match = (patterns) => [2, 1, 0].find((index) => patterns[index]?.test(text));
  const supported = updates.filter(({ id }) => supports(id));
  const mood = supported.length ? null : match(directions) ?? match(commonDirections) ?? null;
  return { mood, updates: Array.from(new Map(supported.map((update) => [update.id, update])).values()) };
}
