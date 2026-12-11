import { WorldBed } from "./world-bed.js";
import { RECIPES } from "./recipes.js";

// Runs a world bed inside Drift's audio graph. Like obliq-texture it passes its input through and adds the bed,
// so it can sit after Drift's rack. Messages:
//   { type: "start", contextFrame }            begin at an AudioContext frame (Drift's bar 1)
//   { type: "world", depth, speed, density, light }  bounded 0..1 world signals from Lumen / the camera
//   { type: "level", value }                   bed level 0..1
class ObliqWorldBedProcessor extends AudioWorkletProcessor {
  constructor({ processorOptions = {} }) {
    super();
    const recipe = RECIPES[processorOptions.recipe] ?? RECIPES.abyss;
    this.bed = new WorldBed({ recipe, sampleRate, seed: processorOptions.seed, bpm: processorOptions.bpm,
      root: processorOptions.root, scale: processorOptions.scale });
    this.startFrame = null;
    this.port.onmessage = ({ data }) => {
      if (data?.type === "start" && Number.isSafeInteger(data.contextFrame)) this.startFrame = data.contextFrame;
      else if (data?.type === "world") this.bed.setSignals(data);
      else if (data?.type === "level") this.bed.setLevel(data.value);
    };
  }

  process(inputs, outputs) {
    const [left, right] = outputs[0];
    if (!left) return true;
    const inL = inputs[0]?.[0], inR = inputs[0]?.[1] ?? inL;
    if (inL) { left.set(inL); right?.set(inR); } else { left.fill(0); right?.fill(0); }
    if (this.startFrame !== null && currentFrame + left.length > this.startFrame) this.bed.render(left, right ?? left);
    return true;
  }
}

registerProcessor("obliq-world-bed", ObliqWorldBedProcessor);
