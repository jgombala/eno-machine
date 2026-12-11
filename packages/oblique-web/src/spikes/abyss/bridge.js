// Stands in for Abyssal Garden's audio.js inside the scene's script (so F, CX, CY, CZ, hypot, clamp and min are in
// scope). Instead of playing its own sound, it reports the camera ten times a second, as world signals for Drift's bed:
//   depth = metres below the surface / 30 (the seabed sits around 30-40 m), speed = swim speed / 26 m/s (fast swim)
let muted = false;
{
  let lx = F[CX], ly = F[CY], lz = F[CZ], lt = performance.now();
  setInterval(() => {
    const now = performance.now(), dt = (now - lt) / 1000;
    if (dt <= 0) return;
    let v = hypot(F[CX] - lx, F[CY] - ly, F[CZ] - lz) / dt;
    if (v > 60) v = 0; // a jump to a viewpoint is not swimming
    lt = now; lx = F[CX]; ly = F[CY]; lz = F[CZ];
    dispatchEvent(new CustomEvent("obliq-world", { detail: { depth: clamp(-F[CY] / 30, 0, 1), speed: min(v / 26, 1) } }));
  }, 100);
}
// called on every click / key / touch, as upstream's sound() was: the page's bed host starts audio on the first one
function sound() { dispatchEvent(new Event("obliq-sound")); }
const mute = () => { muted = !muted; dispatchEvent(new CustomEvent("obliq-mute", { detail: muted })); };
