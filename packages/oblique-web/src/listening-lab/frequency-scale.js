export const minimumHz = 32;
export const hzToMel = (hz) => 2595 * Math.log10(1 + hz / 700);
export const melToHz = (mel) => 700 * (10 ** (mel / 2595) - 1);

export function frequencyPosition(hz, maximumHz, mode) {
  if (mode === "mel") {
    const low = hzToMel(minimumHz);
    return (hzToMel(hz) - low) / (hzToMel(maximumHz) - low);
  }
  return Math.log(hz / minimumHz) / Math.log(maximumHz / minimumHz);
}
