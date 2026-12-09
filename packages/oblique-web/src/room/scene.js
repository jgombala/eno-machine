import { fragmentSource, vertexSource } from "./scene-shaders.js";

const SAMPLE_SIDE = 16;
const PIXEL_BYTES = SAMPLE_SIDE * SAMPLE_SIDE * 4;
const SAMPLE_INTERVAL = 1000 / 30;
const FRAME_RATE = 48000;
const LUMA_R = 0.2126;
const LUMA_G = 0.7152;
const LUMA_B = 0.0722;

const clamp = (value, fallback = 0) =>
  Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;

const linearByte = Uint8Array.from({ length: 256 }, (_, index) => {
  const value = index / 255;
  return Math.round(255 * (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
});

function feedbackEmitter(onFeedback) {
  const lastLuminance = new Float32Array(PIXEL_BYTES / 4);
  let previousEncoding;

  return (pixels, srgb = false) => {
    const comparable = previousEncoding === srgb;
    let red = 0;
    let green = 0;
    let blue = 0;
    let alpha = 0;
    let luma = 0;
    let motion = 0;
    for (let index = 0; index < PIXEL_BYTES; index += 4) {
      const r = (srgb ? linearByte[pixels[index]] : pixels[index]) / 255;
      const g = (srgb ? linearByte[pixels[index + 1]] : pixels[index + 1]) / 255;
      const b = (srgb ? linearByte[pixels[index + 2]] : pixels[index + 2]) / 255;
      const value = r * LUMA_R + g * LUMA_G + b * LUMA_B;
      const offset = index / 4;
      red += r;
      green += g;
      blue += b;
      alpha += pixels[index + 3] / 255;
      luma += value;
      motion += comparable ? Math.abs(value - lastLuminance[offset]) : 0;
      lastLuminance[offset] = value;
    }
    previousEncoding = srgb;
    const count = lastLuminance.length;
    onFeedback({ red: red / count, green: green / count, blue: blue / count,
      alpha: alpha / count, luma: luma / count, motion: Math.min(1, motion / count * 5) });
  };
}

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  const message = gl.getShaderInfoLog(shader);
  gl.deleteShader(shader);
  throw new Error(message || "Moss Creek shader did not compile");
}

function createProgram(gl) {
  const program = gl.createProgram();
  const shaders = [];
  try {
    shaders.push(compile(gl, gl.VERTEX_SHADER, vertexSource));
    shaders.push(compile(gl, gl.FRAGMENT_SHADER, fragmentSource));
    for (const shader of shaders) gl.attachShader(program, shader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || "Moss Creek shader did not link");
    }
    return program;
  } catch (error) {
    gl.deleteProgram(program);
    throw error;
  } finally {
    for (const shader of shaders) gl.deleteShader(shader);
  }
}

function createMeasurementTarget(gl) {
  const texture = gl.createTexture();
  const framebuffer = gl.createFramebuffer();
  const buffer = gl.createBuffer();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, SAMPLE_SIDE, SAMPLE_SIDE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  const ready = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
  gl.bufferData(gl.PIXEL_PACK_BUFFER, PIXEL_BYTES, gl.STREAM_READ);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  if (!ready) {
    gl.deleteFramebuffer(framebuffer);
    gl.deleteTexture(texture);
    gl.deleteBuffer(buffer);
    return null;
  }
  return { texture, framebuffer, buffer, pixels: new Uint8Array(PIXEL_BYTES) };
}

function createWebGLView(canvas, gl, emit, onLost) {
  const program = createProgram(gl);
  const vertexArray = gl.createVertexArray();
  const measurement = createMeasurementTarget(gl);
  const uniform = Object.fromEntries(
    ["resolution", "perspective", "pan", "time", "pulse", "envelope", "warmth", "fog", "measurement"]
      .map((name) => [name, gl.getUniformLocation(program, name)]),
  );
  let fence = null;
  let lastRequest = -Infinity;
  let activeFeedback = Boolean(measurement);

  const contextLost = (event) => {
    event.preventDefault();
    onLost();
  };
  canvas.addEventListener("webglcontextlost", contextLost);

  function draw(width, height, look, sampling) {
    gl.viewport(0, 0, width, height);
    gl.useProgram(program);
    gl.bindVertexArray(vertexArray);
    gl.uniform2f(uniform.resolution, width, height);
    gl.uniform2f(uniform.perspective, sampling ? 1.66 : width / height, 1);
    gl.uniform2f(uniform.pan, sampling ? 0 : look.panX, sampling ? 0 : look.panY);
    gl.uniform1f(uniform.time, look.time);
    gl.uniform1f(uniform.pulse, look.pulse);
    gl.uniform1f(uniform.envelope, look.envelope);
    gl.uniform1f(uniform.warmth, look.warmth);
    gl.uniform1f(uniform.fog, look.fog);
    gl.uniform1i(uniform.measurement, sampling ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function poll() {
    if (!fence) return;
    const status = gl.clientWaitSync(fence, 0, 0);
    if (status === gl.TIMEOUT_EXPIRED) return;

    gl.deleteSync(fence);
    fence = null;
    if (status === gl.WAIT_FAILED) {
      activeFeedback = false;
      return;
    }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, measurement.buffer);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, measurement.pixels);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    emit(measurement.pixels);
  }

  function capture(now, look) {
    if (!activeFeedback || fence || now - lastRequest < SAMPLE_INTERVAL - 0.5) return;
    lastRequest = now;
    gl.bindFramebuffer(gl.FRAMEBUFFER, measurement.framebuffer);
    draw(SAMPLE_SIDE, SAMPLE_SIDE, look, true);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, measurement.buffer);
    gl.readPixels(0, 0, SAMPLE_SIDE, SAMPLE_SIDE, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!fence) activeFeedback = false;
  }

  return {
    update(now, look) {
      if (gl.isContextLost()) return false;
      poll();
      capture(now, look);
      draw(canvas.width, canvas.height, look, false);
      return activeFeedback;
    },
    dispose() {
      canvas.removeEventListener("webglcontextlost", contextLost);
      if (fence) gl.deleteSync(fence);
      if (measurement) {
        gl.deleteFramebuffer(measurement.framebuffer);
        gl.deleteTexture(measurement.texture);
        gl.deleteBuffer(measurement.buffer);
      }
      gl.deleteVertexArray(vertexArray);
      gl.deleteProgram(program);
    },
  };
}

function seededForest() {
  // A second camera renders the same stable forest on the Canvas fallback.
  let seed = 3349;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return Array.from({ length: 6 }, (_, layer) => {
    const trunks = [];
    for (let index = 0; index < 22 - layer * 2; index += 1) {
      const x = random();
      if (Math.abs(x - 0.49) < 0.07 + layer * 0.026) continue;
      trunks.push({ x, height: (0.15 + layer * 0.074) * (0.62 + random() * 0.78),
        base: 0.58 + layer * 0.044 + random() * 0.07, lean: random() * 0.027 - 0.013 });
    }
    return trunks;
  });
}

const forestLayers = seededForest();

function paintCanvas(context, width, height, look, fixed = false) {
  const { warmth, fog, time } = look;
  const scale = Math.min(1, width / height * 0.68);
  context.setTransform(width, 0, 0, height, 0, 0);
  const sky = context.createLinearGradient(0, 0, 0, 1);
  sky.addColorStop(0, "rgb(23 47 46)");
  sky.addColorStop(0.52, `rgb(${95 + warmth * 70} ${134 + warmth * 11} ${139 - warmth * 52})`);
  sky.addColorStop(1, "rgb(12 25 22)");
  context.fillStyle = sky;
  context.fillRect(0, 0, 1, 1);

  const water = context.createLinearGradient(0, 0.54, 0, 1);
  water.addColorStop(0, "rgb(91 117 100)");
  water.addColorStop(1, "rgb(24 58 54)");
  context.beginPath();
  context.moveTo(0.477, 0.55);
  context.bezierCurveTo(0.58, 0.66, 0.34, 0.82, 0.22, 1);
  context.lineTo(0.71, 1);
  context.bezierCurveTo(0.70, 0.79, 0.59, 0.66, 0.50, 0.55);
  context.closePath();
  context.fillStyle = water;
  context.fill();

  for (let layer = 0; layer < forestLayers.length; layer += 1) {
    const depth = layer / (forestLayers.length - 1);
    const shift = fixed ? 0 : look.panX * depth * 0.4;
    const shade = 63 - layer * 10;
    context.fillStyle = `rgb(${shade * (0.7 + warmth * 0.13)} ${shade + 20 - 12 * depth} ${shade * 0.92})`;
    context.beginPath();
    for (const tree of forestLayers[layer]) {
      const x = tree.x + shift;
      const breadth = tree.height * (0.12 + depth * 0.035) / scale;
      const top = tree.base - tree.height;
      context.rect(x - breadth * 0.12, top + tree.height * 0.23, breadth * 0.24, tree.height * 0.84);
      for (let branch = 0; branch < 5; branch += 1) {
        const position = branch / 5;
        const y = top + position * tree.height * 0.88;
        const w = breadth * (0.26 + position * 0.74);
        context.moveTo(x + tree.lean * (1 - position), y);
        context.lineTo(x - w, y + tree.height * 0.29);
        context.lineTo(x + w * 0.86, y + tree.height * 0.29);
        context.closePath();
      }
    }
    context.fill();
  }

  const horizon = 0.58 + Math.sin(time * 0.16) * 0.016;
  const mist = context.createLinearGradient(0, horizon - 0.12, 0, horizon + 0.10);
  mist.addColorStop(0, "rgba(179, 201, 185, 0)");
  mist.addColorStop(0.50, `rgba(179, 201, 185, ${0.11 + 0.32 * fog})`);
  mist.addColorStop(1, "rgba(179, 201, 185, 0)");
  context.fillStyle = mist;
  context.fillRect(0, horizon - 0.12, 1, 0.22);

  if (!fixed) {
    const paneX = 0.72;
    context.fillStyle = "rgba(138, 187, 162, .095)";
    context.fillRect(paneX, 0.14, 0.19, 0.64);
    for (let reed = 0; reed < 31; reed += 1) {
      const x = paneX + reed * 0.006 + Math.sin(reed * 0.42 + time * 0.7) * look.pulse * 0.0009;
      context.fillStyle = reed % 2 ? "rgba(206, 220, 179, .14)" : "rgba(2, 16, 12, .19)";
      context.fillRect(x, 0.14, 0.0019, 0.64);
    }
    const vignette = context.createRadialGradient(0.46, 0.54, 0.21, 0.46, 0.54, 0.72);
    vignette.addColorStop(0, "rgba(6, 13, 10, 0)");
    vignette.addColorStop(1, "rgba(6, 13, 10, .75)");
    context.fillStyle = vignette;
    context.fillRect(0, 0, 1, 1);
  }
}

export function sampleRoomImage(image, onFeedback) {
  if (!image.naturalWidth) return;
  const canvas = image.ownerDocument.createElement("canvas");
  canvas.width = canvas.height = SAMPLE_SIDE;
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) return;
  context.drawImage(image, 0, 0, SAMPLE_SIDE, SAMPLE_SIDE);
  feedbackEmitter(onFeedback)(context.getImageData(0, 0, SAMPLE_SIDE, SAMPLE_SIDE).data, true);
}

function createFallbackSampler(document, emit) {
  const canvas = document.createElement("canvas");
  canvas.width = SAMPLE_SIDE;
  canvas.height = SAMPLE_SIDE;
  const context = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
  let lastSample = -Infinity;
  return (now, look) => {
    if (!context || now - lastSample < SAMPLE_INTERVAL - 0.5) return;
    lastSample = now;
    paintCanvas(context, SAMPLE_SIDE, SAMPLE_SIDE, look, true);
    emit(context.getImageData(0, 0, SAMPLE_SIDE, SAMPLE_SIDE).data, true);
  };
}

export function createRoomScene(canvas, { onFeedback = () => {}, reducedMotion = false } = {}) {
  const document = canvas.ownerDocument;
  const window = document.defaultView;
  const media = window?.matchMedia?.("(prefers-reduced-motion: reduce)");
  const emit = feedbackEmitter(onFeedback);
  const sampleFallback = createFallbackSampler(document, emit);
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false });
  const look = { time: 0, pulse: 0, envelope: 0, warmth: 0.48, fog: 0.52, panX: 0, panY: 0 };
  let activeCanvas = canvas;
  let view = null;
  let context = null;
  let targetX = 0;
  let targetY = 0;
  let lastWidth = 0;
  let lastHeight = 0;
  let disposed = false;

  const pointerMove = (event) => {
    const bounds = activeCanvas.getBoundingClientRect();
    if (bounds.width < 1 || bounds.height < 1) return;
    targetX = (clamp((event.clientX - bounds.left) / bounds.width) - 0.5) * 0.22;
    targetY = (clamp((event.clientY - bounds.top) / bounds.height) - 0.5) * -0.10;
  };
  const pointerLeave = () => {
    targetX = 0;
    targetY = 0;
  };
  const listen = (target) => {
    target.addEventListener("pointermove", pointerMove, { passive: true });
    target.addEventListener("pointerleave", pointerLeave);
  };
  const unlisten = (target) => {
    target.removeEventListener("pointermove", pointerMove);
    target.removeEventListener("pointerleave", pointerLeave);
  };

  function useFallback(replace) {
    view?.dispose();
    view = null;
    if (replace) {
      const replacement = activeCanvas.cloneNode(false);
      unlisten(activeCanvas);
      activeCanvas.replaceWith(replacement);
      activeCanvas = replacement;
      listen(activeCanvas);
    }
    context = activeCanvas.getContext("2d", { alpha: false });
  }

  listen(canvas);
  if (gl) {
    try {
      view = createWebGLView(canvas, gl, emit, () => useFallback(true));
    } catch (error) {
      console.warn("Moss Creek is using the layered 2D view:", error.message);
      useFallback(true);
    }
  } else {
    useFallback(false);
  }

  function resize() {
    const { width, height } = activeCanvas.getBoundingClientRect();
    if (lastWidth === width && lastHeight === height) return;
    lastWidth = width;
    lastHeight = height;
    const density = Math.min(window?.devicePixelRatio || 1, 1.4, 1280 / Math.max(1, width), 800 / Math.max(1, height));
    activeCanvas.width = Math.max(1, Math.round(width * density));
    activeCanvas.height = Math.max(1, Math.round(height * density));
  }

  return {
    get mode() { return view ? "webgl2" : "2d"; },
    update(telemetry = {}) {
      if (disposed) return;
      resize();
      const still = reducedMotion || media?.matches;
      const sampleRate = telemetry.sampleRate > 0 ? telemetry.sampleRate : FRAME_RATE;
      look.time = still ? 0 : (Number.isFinite(telemetry.frame) ? telemetry.frame / sampleRate : 0);
      look.pulse = still ? 0 : clamp(telemetry.lfo);
      look.envelope = still ? 0 : clamp(telemetry.envelope);
      look.warmth += (clamp(telemetry.warmth, 0.48) - look.warmth) * 0.07;
      look.fog += (clamp(telemetry.fog, 0.52) - look.fog) * 0.07;
      look.panX += ((still ? 0 : targetX) - look.panX) * 0.09;
      look.panY += ((still ? 0 : targetY) - look.panY) * 0.09;

      const now = performance.now();
      if (view) {
        if (!view.update(now, look)) sampleFallback(now, look);
      } else if (context) {
        paintCanvas(context, activeCanvas.width, activeCanvas.height, look);
        sampleFallback(now, look);
      }
    },
    dispose() {
      disposed = true;
      unlisten(activeCanvas);
      view?.dispose();
      view = null;
    },
  };
}
