import { frequencyPosition } from "./frequency-scale.js";

const mediaRoot = "/listening-media/";
const sources = {
  metro: { name: "Greedin · 2 AM metro acid", file: "metro.mp4", note: "A half-second beat, a bright offbeat, and a low-frequency sweep that reaches about 47 Hz after 140 ms.", url: "https://www.instagram.com/reel/DdMYmpMOP0U/" },
  intercom: { name: "Greedin · 12 AM intercom acid", file: "intercom.mp4", note: "Another 120 BPM example with a bright offbeat and a changing low end.", url: "https://www.instagram.com/reel/DdrDo4_ulkx/" },
  intercomMatched: { name: "Greedin · 12 AM Intercom Acid, level matched", file: "intercom-reference.wav", note: "Eight-second excerpt at −19 LUFS.", url: "https://www.instagram.com/reel/DdrDo4_ulkx/" },
  intercomLive: { name: "Obliq · Red Desert Relay live rack", file: "relay-live-intercom.wav", note: "Eight seconds recorded directly from Relay’s live Open303 and 808 performance at default room settings. Playback gain is matched to the original Intercom excerpt." },
  intercomSpectrum: { name: "openDAW · Intercom Acid spectral reconstruction", file: "intercom-reconstruction.wav", note: "Reference-derived reconstruction bounced from a three-track openDAW project. Matched 99.9% of the full log-mel grid and 99.31% over 2.6–5.4 seconds." },
  telemetry: { name: "Dusso Labs · Telemetry", file: "telemetry.mp4", note: "A bass-weighted reference with a different rhythmic feel.", url: "https://www.instagram.com/reel/DeTB8NtTvOj/" },
  wobbles: { name: "Dusso Labs · Wobbles", file: "wobbles.mp4", note: "Listen for the pitched texture widening as the low end drops away.", url: "https://www.instagram.com/reel/Deo3kxCzNfi/" },
  wobblesMatched: { name: "Dusso Labs · Wobbles, level matched", file: "wobbles-reference.wav", length: 15.15, note: "The opening excerpt. Listen for the stereo drone widening as the bass falls away.", url: "https://www.instagram.com/reel/Deo3kxCzNfi/" },
  glassChamber: { name: "Obliq · Glass Chamber", file: "glass-chamber.wav", length: 15.15, note: "Original 95 BPM drone. Bowed metal and detuned synths feed a long plate and an overdriven stereo return." },
  open303: { name: "Obliq · Open303 audition", file: "open303.wav", start: 12, note: "Original 120 BPM Open303 and Fischer 808 render. Listen for the resonant slides and stereo throws." },
  arrangement: { name: "Obliq · Phrase and answer", file: "arrangement.wav", start: 12, note: "An alternate arrangement with the same drums, added phrase space, and a metallic stereo reply." },
  kickA: { name: "Relay A · Original 808", file: "kick-a.wav", note: "Recorded Fischer 808 in the live Relay arrangement. The two versions differ by 0.14 LU over these four bars." },
  kickB: { name: "Relay B · Long pitch drop", file: "kick-b.wav", note: "Same score, Open303 settings, and drum velocities. The replacement kick is matched within 0.02 LU in isolation." },
  toneA: { name: "Tone A · Open303 baseline", file: "tone-a.wav", note: "The original Open303 tone and 120 BPM backing. Use this to judge what the added synth drive changes." },
  toneB: { name: "Tone B · Acid drive", file: "tone-b.wav", note: "A clipped parallel path adds grit to the acid voice. The drum bus keeps the original processing." },
  toneC: { name: "Tone C · Drive and envelope", file: "tone-c.wav", note: "The same drive with faster, accent-sensitive filter movement. Compare against B for the change in bite per note." },
  toneD: { name: "Tone D · Building hats", file: "tone-d.wav", note: "The same acid voice and kick as C, with a sparse lead-in to a fuller hat pattern in the second half." },
  toneE: { name: "Tone E · Hard synth distortion", file: "tone-e.wav", note: "The same performance as D with a harder clipped parallel path on the acid synth, matched to D in loudness." },
  toneF: { name: "Tone F · Kick-keyed acid space", file: "tone-f.wav", note: "The same arrangement as E with a filtered delay and plate return on the acid. The return dips on each kick and rises between hits." },
  toneG: { name: "Tone G · Low-mid layer", file: "tone-g.wav", note: "Tone F plus a pitched layer that swells between kicks. The layer and its delay rise together after each kick." },
  metroLowMid: { name: "Greedin · Metro Acid, level matched", file: "metro-low-mid.wav", note: "Metro matched in loudness to the Tone F and G bounces.", url: "https://www.instagram.com/reel/DdMYmpMOP0U/" },
  waveDry: { name: "openDAW · Waveshaper bypass", file: "waveshaper-bypass.wav", note: "The isolated dry Open303 stem through the same openDAW track. The two bounces are matched at −20 LUFS." },
  waveWet: { name: "openDAW · Waveshaper Hardclip", file: "waveshaper-hardclip.wav", note: "The same stem through the stock distortion device. Hardclip at +20 dB input and 65% wet, with output trim." },
  clipOne: { name: "openDAW · Clip 1 acid house", file: "clip-one.wav", note: "Open303, a held pad, soft Fischer 808 hats, dark echoes, and two kick-only breaks. Rendered in openDAW at 120 BPM." },
  telemetryRef: { name: "Dusso Labs · Telemetry, level matched", file: "telemetry-reference.wav", length: 14.4, note: "Listen for the continuous sub and what stays audible when it drops out around 9 seconds.", url: "https://www.instagram.com/reel/DeTB8NtTvOj/" },
  telemetryDraft: { name: "openDAW · Telemetry first pass", file: "telemetry-draft.wav", length: 14.4, note: "The first bounce from the new rack, before fitting the band balance and stereo change." },
  telemetryAudition: { name: "openDAW · Telemetry audition", file: "telemetry-audition.wav", length: 14.4, note: "The closest measured render. Tuned sub, synthesized metal hits, and a stereo resonator that carries through the break." },
  telemetryAsym: { name: "openDAW · Telemetry Asymmetric drive", file: "telemetry-asymmetric.wav", length: 14.4, note: "A parallel Waveshaper return drives the motor voice 24 dB harder before filtering the return." },
  telemetryFold: { name: "openDAW · Telemetry Fold", file: "telemetry-fold.wav", length: 14.4, note: "A parallel Fold return uses 21 dB of input drive and 8× oversampling on the same motor voice." },
  telemetryCrunch: { name: "WebCLAP · Signalsmith Crunch", file: "telemetry-crunch.wav", length: 14.4, note: "Crunch saturation on the filtered motor return. Fuzz is set to 36%." },
  telemetryOpenRb: { name: "WebCLAP · OpenRB Distortion", file: "telemetry-openrb.wav", length: 14.4, note: "The dedicated OpenRB-338 distortion on the same motor return. Amount 78%, Shape 9." },
  telemetryResonant: { name: "openDAW · Resonant synth return", file: "telemetry-resonant-openrb.wav", length: 14.4, note: "An accented Cubed sequence sweeps into OpenRB distortion on its own return." },
  telemetryShared: { name: "openDAW · Shared distortion return", file: "telemetry-shared-openrb.wav", length: 14.4, note: "The same return also receives the motor, tuned replies, and metal hits." },
  telemetrySharedEcho: { name: "openDAW · Shared drive and echo", file: "telemetry-shared-echo.wav", length: 14.4, note: "The shared distortion gets a short stereo echo so the grit carries between hits." },
  telemetryBreakRef: { name: "Dusso Labs · Telemetry break", file: "telemetry-break-reference.wav", start: 7.8, length: 3, note: "Listen for the grit that comes forward as the low end drops around 9 seconds.", url: "https://www.instagram.com/reel/DeTB8NtTvOj/" },
  telemetryBreakFocus: { name: "openDAW · Telemetry break mix", file: "telemetry-break-focus.wav", start: 7.8, length: 3, note: "Same groove, with a deeper sub break and a louder shared drive return. Matched to A over the loop." },
  telemetryBreakPause: { name: "openDAW · Break with a brief rest", file: "telemetry-break-pause.wav", start: 7.8, length: 3, note: "The pitched replies drop out ahead of the break. A filtered noise layer runs through the shared distortion and echo." },
  telemetryRoomRef: { name: "Dusso Labs · Telemetry, matched", file: "telemetry-room-reference.wav", start: 7.8, length: 3, note: "The original mix, including the pause, distorted tail, and return of the sub.", url: "https://www.instagram.com/reel/DeTB8NtTvOj/" },
  telemetryRoomVoices: { name: "openDAW · Individual instrument effects", file: "telemetry-room-voices.wav", start: 7.8, length: 3, note: "The same pattern and pause, with separate drive, echo, and reverb on the instruments. Matched to A over the loop." },
  telemetryResetRef: { name: "Dusso Labs · Telemetry reference", file: "telemetry-reset-reference.wav", length: 14.4, note: "The original excerpt, level-matched over the full 14.4 seconds.", url: "https://www.instagram.com/reel/DeTB8NtTvOj/" },
  faultPressure: { name: "Obliq · Fault Pressure", file: "fault-pressure.wav", length: 14.4, note: "Original openDAW cue at 100 BPM. Listen around 9 seconds for the low-end drop and the texture that carries through." },
  faultPressureBursts: { name: "Obliq · Fault Pressure, overdriven bursts", file: "fault-pressure-bursts.wav", length: 14.4, note: "Short FM percussion through Fold and Waveshaper. Listen for the hits above the sub and how they recede during the break." },
  telemetryReset: { name: "openDAW · Industrial study", file: "telemetry-reset-industrial.wav", length: 14.4, note: "An original rhythm built around a single muted electric string and a bed of bowed metal." },
  telemetryBreakGrit: { name: "openDAW · Grit through the break", file: "telemetry-break-grit-industrial.wav", length: 14.4, note: "Same 100 BPM groove and rest. Listen for the quieter string and the driven noise that continues while the sub recedes." },
  telemetrySpectrum: { name: "openDAW · Telemetry spectral reconstruction", file: "telemetry-spectrum-reconstruction.wav", length: 14.4, note: "Synthesized from Telemetry’s measured oscillator and spectral envelopes. The fixed log-mel comparison matches 99.92% of pixels across the excerpt and 99.36% around the break." },
};

const pairs = {
  reference: ["metro", "open303"],
  kick: ["kickA", "kickB"],
  drive: ["toneA", "toneB"],
  envelope: ["toneB", "toneC"],
  hats: ["toneC", "toneD"],
  "hard-drive": ["toneD", "toneE"],
  "kick-space": ["toneE", "toneF"],
  "low-mid": ["toneF", "toneG"],
  "metro-tone-f": ["toneF", "metroLowMid"],
  "metro-low-mid": ["metroLowMid", "toneG"],
  "stock-fx": ["waveDry", "waveWet"],
  "clip-one": ["toneG", "clipOne"],
  "metro-clip-one": ["metroLowMid", "clipOne"],
  "telemetry-loop": ["telemetryRef", "telemetryAudition"],
  "telemetry-progress": ["telemetryDraft", "telemetryAudition"],
  "telemetry-drive": ["telemetryAudition", "telemetryAsym"],
  "telemetry-drive-fx": ["telemetryAsym", "telemetryFold"],
  "telemetry-grit": ["telemetryRef", "telemetryAsym"],
  "telemetry-webclap": ["telemetryCrunch", "telemetryOpenRb"],
  "telemetry-openrb": ["telemetryRef", "telemetryOpenRb"],
  "telemetry-crunch": ["telemetryAsym", "telemetryCrunch"],
  "telemetry-side-bus": ["telemetryOpenRb", "telemetrySharedEcho"],
  "telemetry-side-ref": ["telemetryRef", "telemetrySharedEcho"],
  "telemetry-side-routing": ["telemetryResonant", "telemetryShared"],
  "telemetry-side-echo": ["telemetryShared", "telemetrySharedEcho"],
  "telemetry-break": ["telemetryBreakRef", "telemetryBreakFocus"],
  "telemetry-pause": ["telemetryBreakRef", "telemetryBreakPause"],
  "telemetry-voices": ["telemetryRoomRef", "telemetryRoomVoices"],
  "telemetry-reset": ["telemetryResetRef", "telemetryReset"],
  "fault-pressure": ["telemetryResetRef", "faultPressure"],
  "fault-pressure-bursts": ["telemetryResetRef", "faultPressureBursts"],
  "wobbles-glass-chamber": ["wobblesMatched", "glassChamber"],
  "telemetry-break-grit": ["telemetryResetRef", "telemetryBreakGrit"],
  "telemetry-spectrum": ["telemetryResetRef", "telemetrySpectrum"],
  "intercom-spectrum": ["intercomMatched", "intercomSpectrum"],
  "intercom-live": ["intercomMatched", "intercomLive"],
};

const frequency = document.querySelector("#frequency");
const showRejected = document.querySelector("#show-rejected");
showRejected.checked = false;
const loop = document.querySelector("#loop");
const kickDetail = document.querySelector(".kick-detail");
const presetButtons = [...document.querySelectorAll("[data-pair]")];
const panels = [...document.querySelectorAll(".deck")];
const worker = new Worker(new URL("./spectrum-worker.js?v=5", import.meta.url), { type: "module" });
const { OfflineAudioContext: Decoder = globalThis.webkitOfflineAudioContext } = globalThis;
const decoder = Decoder ? new Decoder(2, 1, 48000) : null;
const mediaTracks = new Map();
const decodedTracks = new Map();
const plot = { x: 48, y: 12, width: 590, height: 240 };
const palette = [[16, 27, 36], [36, 98, 118], [82, 169, 156], [231, 161, 101], [255, 240, 196]];
const colors = Array.from({ length: 256 }, (_, index) => {
  const value = index * (palette.length - 1) / 255;
  const lower = Math.min(palette.length - 2, Math.floor(value));
  const blend = value - lower;
  return palette[lower].map((color, rgb) => Math.round(color + blend * (palette[lower + 1][rgb] - color)));
});
let nextToken = 0;
const ratingKey = "obliq-listening-lab-ratings-v2";
const priorRatingKey = "obliq-listening-lab-ratings-v1";
const ratings = readRatings();

function readRatings() {
  const initial = { telemetryRoomVoices: "rejected", telemetryReset: "rejected", telemetryBreakGrit: "rejected" };
  let stored = null;
  try {
    stored = JSON.parse(localStorage.getItem(ratingKey));
    if (!stored) {
      const prior = JSON.parse(localStorage.getItem(priorRatingKey));
      if (prior && typeof prior === "object" && !Array.isArray(prior)) {
        stored = { ...prior, telemetryBreakGrit: "rejected" };
      }
    }
  } catch { /* Ratings still work for this page when browser storage is unavailable. */ }
  const entries = stored && typeof stored === "object" && !Array.isArray(stored) ? stored : initial;
  return new Map(Object.entries(entries).filter(([id, value]) =>
    Object.hasOwn(sources, id) && (value === "liked" || value === "rejected")));
}

function updateTrackPicker(deck, selected = deck.select.value) {
  const options = [];
  for (const [id, track] of Object.entries(sources)) {
    const rejected = ratings.get(id) === "rejected";
    if (!rejected || showRejected.checked || selected === id) {
      options.push(new Option(`${track.name}${rejected ? " (rejected)" : ""}`, id));
    }
  }
  deck.select.replaceChildren(...options);
  deck.select.value = selected;
  deck.rating.hidden = Boolean(sources[selected]?.url);
  for (const button of deck.ratingButtons) {
    button.setAttribute("aria-pressed", String(ratings.get(selected) === button.dataset.rating));
  }
}

function updatePresetVisibility() {
  for (const button of presetButtons) {
    button.hidden = !showRejected.checked && pairs[button.dataset.pair].some((id) => ratings.get(id) === "rejected");
  }
}

function rateTrack(deck, rating) {
  const id = deck.select.value;
  if (ratings.get(id) === rating) ratings.delete(id);
  else ratings.set(id, rating);
  try { localStorage.setItem(ratingKey, JSON.stringify(Object.fromEntries(ratings))); }
  catch { /* Keep the rating in memory when browser storage is unavailable. */ }
  decks.forEach((entry) => updateTrackPicker(entry));
  updatePresetVisibility();
}

function loadMedia(track) {
  if (!mediaTracks.has(track.file)) {
    const file = fetch(mediaRoot + track.file).then(async (response) => {
      if (!response.ok) throw new Error(`Media responded with ${response.status}`);
      const blob = await response.blob();
      return { blob, url: URL.createObjectURL(blob) };
    }).catch((error) => { mediaTracks.delete(track.file); throw error; });
    mediaTracks.set(track.file, file);
  }
  return mediaTracks.get(track.file);
}

function decode(track) {
  if (!decodedTracks.has(track.file)) {
    const decoded = loadMedia(track).then(async ({ blob }) => {
      if (!decoder) throw new Error("Audio decoding unavailable");
      return decoder.decodeAudioData(await blob.arrayBuffer());
    }).catch((error) => { decodedTracks.delete(track.file); throw error; });
    decodedTracks.set(track.file, decoded);
  }
  return decodedTracks.get(track.file);
}

function paint(deck, pixels, width, height) {
  const ctx = deck.canvas.getContext("2d");
  const start = deck.track.start ?? 0;
  ctx.fillStyle = "#101b24";
  ctx.fillRect(0, 0, deck.canvas.width, deck.canvas.height);

  if (pixels) {
    const layer = document.createElement("canvas");
    layer.width = width;
    layer.height = height;
    const heat = layer.getContext("2d");
    const image = heat.createImageData(width, height);
    pixels.forEach((value, i) => {
      const [r, g, b] = colors[value];
      image.data[i * 4] = r;
      image.data[i * 4 + 1] = g;
      image.data[i * 4 + 2] = b;
      image.data[i * 4 + 3] = 255;
    });
    heat.putImageData(image, 0, 0);
    ctx.drawImage(layer, plot.x, plot.y, plot.width, plot.height);
  }

  ctx.font = "11px monospace";
  ctx.strokeStyle = "rgba(227, 243, 237, .24)";
  ctx.fillStyle = "#d0dfdd";
  const labels = deck.mode === "low" ? [32, 50, 80, 120, 200, 350]
    : deck.mode === "mel" ? [32, 250, 500, 1000, 2000, 4000, 8000, 16000] : [32, 80, 250, 1000, 4000, 16000];
  for (const hz of labels) {
    const y = plot.y + plot.height * (1 - frequencyPosition(hz, deck.maxFrequency, deck.mode));
    ctx.beginPath();
    ctx.moveTo(plot.x, y);
    ctx.lineTo(plot.x + plot.width, y);
    ctx.stroke();
    ctx.textAlign = "right";
    ctx.fillText(hz >= 1000 ? `${hz / 1000}k` : `${hz}`, plot.x - 6, y + 4);
  }
  ctx.fillText("Hz", plot.x - 6, plot.y + plot.height + 15);

  for (let jump = 0; jump <= deck.length; jump += deck.length / 4) {
    const x = plot.x + plot.width * jump / deck.length;
    ctx.beginPath();
    ctx.moveTo(x, plot.y);
    ctx.lineTo(x, plot.y + plot.height);
    ctx.stroke();
    ctx.textAlign = jump === 0 ? "left" : jump >= deck.length ? "right" : "center";
    ctx.fillText(`${+(start + jump).toFixed(2)}s`, x, plot.y + plot.height + 17);
  }
}

function updatePointer(deck) {
  const fraction = (deck.audio.currentTime - (deck.track.start ?? 0)) / deck.length;
  deck.playhead.hidden = fraction < 0 || fraction > 1;
  deck.playhead.style.left = `${100 * (plot.x + plot.width * fraction) / deck.canvas.width}%`;
}

async function plotTrack(deck) {
  const { track } = deck;
  const token = ++nextToken;
  deck.token = token;
  deck.length = track.length ?? 8;
  deck.mode = frequency.value;
  deck.maxFrequency = deck.mode === "low" ? 350 : 16000;
  deck.caption.textContent = "Decoding audio for the spectrogram…";
  paint(deck);
  try {
    const audio = await decode(track);
    if (token !== deck.token) return;
    const start = Math.round((track.start ?? 0) * audio.sampleRate);
    const end = Math.round(start + deck.length * audio.sampleRate);
    const channels = Array.from({ length: Math.min(audio.numberOfChannels, 2) }, (_, index) =>
      audio.getChannelData(index).slice(start, end));
    worker.postMessage({ token, channels, rate: audio.sampleRate, length: deck.length, maxFrequency: deck.maxFrequency, mode: deck.mode },
      channels.map((samples) => samples.buffer));
  } catch {
    if (token === deck.token) deck.caption.textContent = "No spectrogram available for this file.";
  }
}

function setTrack(deck, seek = 0) {
  const track = sources[deck.select.value];
  deck.track = track;
  deck.seek = seek;
  const format = track.file.slice(track.file.lastIndexOf(".") + 1).toUpperCase();
  deck.download.href = mediaRoot + track.file;
  deck.download.download = track.file;
  deck.download.textContent = `Download ${format}`;
  deck.download.setAttribute("aria-label", `Download ${format} for ${track.name}`);
  const version = ++deck.version;
  deck.audio.pause();
  deck.audio.removeAttribute("src");
  deck.audio.load();
  void loadMedia(track).then(({ url }) => {
    if (deck.version === version) deck.audio.src = url;
  }).catch(() => {
    if (deck.version === version) deck.note.textContent = "Audio file unavailable in this preview.";
  });
  deck.note.textContent = track.note;
  deck.source.hidden = !track.url;
  if (track.url) deck.source.href = track.url;
  deck.playhead.hidden = true;
  void plotTrack(deck);
}

const decks = panels.map((panel) => {
  const select = panel.querySelector("select");
  const audio = panel.querySelector("audio");
  const deck = { select, audio, version: 0, canvas: panel.querySelector("canvas"), caption: panel.querySelector("figcaption"),
    note: panel.querySelector(".track-note"), source: panel.querySelector(".source"), playhead: panel.querySelector(".playhead"),
    download: panel.querySelector(".deck-download"), rating: panel.querySelector(".rating"),
    ratingButtons: [...panel.querySelectorAll("[data-rating]")] };
  for (const button of deck.ratingButtons) button.addEventListener("click", () => rateTrack(deck, button.dataset.rating));
  select.addEventListener("change", () => {
    presetButtons.forEach((button) => button.setAttribute("aria-pressed", "false"));
    kickDetail.hidden = true;
    updateTrackPicker(deck);
    setTrack(deck);
  });
  audio.addEventListener("loadedmetadata", () => {
    const start = deck.track.start ?? 0;
    const span = Math.min(deck.track.length ?? 8, audio.duration - start);
    audio.currentTime = start + (deck.seek < span ? deck.seek : 0);
  });
  audio.addEventListener("play", () => {
    for (const other of decks) if (other !== deck) other.audio.pause();
  });
  audio.addEventListener("volumechange", () => {
    for (const other of decks) {
      if (other === deck) continue;
      if (other.audio.volume !== audio.volume) other.audio.volume = audio.volume;
      if (other.audio.muted !== audio.muted) other.audio.muted = audio.muted;
    }
  });
  audio.addEventListener("timeupdate", () => {
    const start = deck.track.start ?? 0;
    if (loop.checked && !audio.paused && audio.currentTime >= start + deck.length) audio.currentTime = start;
    updatePointer(deck);
  });
  audio.addEventListener("ended", () => {
    if (loop.checked) {
      audio.currentTime = deck.track.start ?? 0;
      void audio.play().catch(() => {});
    }
  });
  audio.addEventListener("error", () => { deck.note.textContent = "Audio file unavailable in this preview."; });
  return deck;
});

worker.onmessage = ({ data }) => {
  const deck = decks.find((entry) => entry.token === data.token);
  if (!deck) return;
  paint(deck, data.pixels, data.width, data.height);
  const start = deck.track.start ?? 0;
  const range = deck.mode === "low" ? "32–350 Hz" : "32 Hz–16 kHz";
  deck.caption.textContent = `${start}–${start + deck.length}s · ${deck.mode === "mel" ? "Log-mel · " : ""}${range}`;
};

function setPair(mode, seek = 0, frequencyView) {
  const kick = mode === "kick";
  const pair = pairs[mode];
  presetButtons.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.pair === mode)));
  frequency.value = frequencyView ?? (kick ? "low" : "full");
  kickDetail.hidden = !kick;
  decks.forEach((deck, index) => { updateTrackPicker(deck, pair[index]); setTrack(deck, seek); });
}

for (const button of presetButtons) button.addEventListener("click", () => setPair(button.dataset.pair));
frequency.addEventListener("change", () => decks.forEach((deck) => void plotTrack(deck)));
showRejected.addEventListener("change", () => {
  decks.forEach((deck) => updateTrackPicker(deck));
  updatePresetVisibility();
});
updatePresetVisibility();
const query = new URLSearchParams(location.search);
const requestedPair = query.get("compare");
const requestedTime = Number(query.get("t"));
const seek = Number.isFinite(requestedTime) && requestedTime > 0 ? requestedTime : 0;
setPair(query.has("kicks") ? "kick" : Object.hasOwn(pairs, requestedPair) ? requestedPair : "reference", seek,
  query.get("view") === "mel" ? "mel" : undefined);
