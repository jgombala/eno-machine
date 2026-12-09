export const vertexSource = `#version 300 es
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

export const fragmentSource = `#version 300 es
precision highp float;

uniform vec2 resolution;
uniform vec2 perspective;
uniform vec2 pan;
uniform float time;
uniform float pulse;
uniform float envelope;
uniform float warmth;
uniform float fog;
uniform int measurement;
out vec4 pixel;

float hash(float seed) {
  seed = fract(seed * 0.1031);
  seed *= seed + 33.33;
  return fract(seed * (seed + seed));
}

float noise(vec2 p) {
  vec2 at = floor(p), offset = fract(p);
  offset = offset * offset * (3.0 - 2.0 * offset);
  float seed = at.x + at.y * 131.0;
  return mix(mix(hash(seed), hash(seed + 1.0), offset.x),
             mix(hash(seed + 131.0), hash(seed + 132.0), offset.x), offset.y);
}

float cloud(vec2 p) {
  return noise(p) * 0.66 + noise(p * 2.1 + 1.27) * 0.24 + noise(p * 4.4) * 0.10;
}

float creekCenter(float depth) {
  return depth * (0.14 * sin(depth * 3.4) - 0.105);
}

vec2 trees(vec2 p, float layer, float creek, float clearance) {
  float scale = mix(30.0, 9.0, layer);
  float coordinate = p.x * scale;
  float position = floor(coordinate);
  vec2 result = vec2(0.0);
  for (int i = -1; i <= 1; i++) {
    float cell = position + float(i);
    float key = cell + floor(layer * 7.0) * 261.0;
    float center = (cell + 0.15 + hash(key + 2.0) * 0.7) / scale;
    if (abs(center - creek) < clearance) continue;

    float h = mix(0.36, 1.32, layer) * (0.65 + 0.65 * hash(key + 7.0));
    float ground = mix(-0.13, -0.82, layer) + (hash(key + 19.0) - 0.5) * 0.16;
    float y = (p.y - ground) / h;
    float lean = (hash(key + 31.0) - 0.5) * 0.10 * y * layer;
    float x = abs(p.x - center + lean);

    float bough = fract(y * (7.0 + hash(key) * 6.0));
    float needles = 0.86 + 0.14 * noise(vec2(p.x * 152.0, p.y * 127.0));
    float taper = (1.0 - clamp(y, 0.0, 1.0)) * (0.045 + 0.095 * layer);
    float width = taper * (0.42 + 0.58 * bough * bough) * needles;
    float crown = (1.0 - smoothstep(width - 0.004, width + 0.003, x))
                * smoothstep(0.04, 0.25, y) * (1.0 - smoothstep(0.99, 1.04, y));
    float bark = (1.0 - smoothstep(0.002 + layer * 0.008, 0.005 + layer * 0.011, x))
               * step(0.0, y) * (1.0 - step(0.9, y));
    float silhouette = max(crown, bark);
    float texture = mix(0.11, 0.56, bough) * needles;
    result = max(result, vec2(silhouette, silhouette * texture));
  }
  return result;
}

vec3 forest(vec2 p) {
  float temperature = clamp(warmth, 0.0, 1.0);
  vec3 air = mix(vec3(0.26, 0.45, 0.52), vec3(0.64, 0.67, 0.43), temperature);
  vec3 light = mix(vec3(0.59, 0.81, 0.92), vec3(1.0, 0.87, 0.51), temperature);
  vec3 pine = mix(vec3(0.011, 0.025, 0.031), vec3(0.017, 0.033, 0.018), temperature);

  float horizon = -0.10;
  float depth = clamp((horizon - p.y) / 0.9, 0.0, 1.0);
  float creek = creekCenter(depth);
  float riverWidth = 0.014 + pow(depth, 1.34) * 0.35;
  float creekEdge = abs(p.x - creek) - riverWidth;
  float skyHeight = max(0.0, p.y - horizon);
  float shaft = exp(-abs(p.x + 0.17 * skyHeight + 0.07) * (2.8 + skyHeight * 1.4));
  vec3 color = mix(pine + air * 0.16, air * (0.43 + shaft * 0.28), exp(-skyHeight * 0.85));
  color += light * shaft * cloud(p * 3.8 + vec2(-time * 0.035, time * 0.013)) * 0.16;

  float land = 1.0 - smoothstep(horizon - 0.026, horizon + 0.012, p.y);
  float moss = cloud(vec2(p.x * 7.0, depth * 18.0))
             * (0.52 + 0.48 * noise(vec2(p.x * 132.0, depth * 70.0)));
  vec3 earth = pine * (0.8 + moss * 1.8);
  earth += vec3(0.036, 0.072, 0.029) * moss * (1.0 - depth * 0.64);
  float water = 1.0 - smoothstep(-0.006, 0.023 + depth * 0.04, creekEdge);
  float horizontal = (horizon - p.y) * 42.0 / (0.27 + depth * 1.5);
  float ripple = noise(vec2(p.x * (19.0 - depth * 8.0), horizontal + time * 0.20));
  float fineRipple = noise(vec2(p.x * 32.0, horizontal * 3.1 + time * 0.29));
  float glint = max(0.0, ripple - 0.51) * max(0.0, fineRipple - 0.34) * (1.8 + envelope * 1.0);
  vec3 pool = pine * 0.87 + air * (0.11 + 0.13 * ripple) + light * glint * 0.23;
  pool += light * exp(-abs(p.x - creek) / max(0.015, riverWidth * 0.56)) * 0.055;
  color = mix(color, mix(earth, pool, water), land * (0.66 + depth * 0.34));

  for (int i = 0; i < 6; i++) {
    float z = float(i) / 5.0;
    vec2 tilted = p + pan * (0.22 + z * 1.1);
    float center = creekCenter(z);
    float opening = 0.11 + z * z * 0.39;
    vec2 grove = trees(tilted, z, center, opening);
    vec3 trunk = pine * (1.18 + grove.y * 2.3);
    vec3 distant = mix(trunk, air * (0.42 + 0.12 * shaft), 0.67 * pow(1.0 - z, 2.0));
    color = mix(color, distant, grove.x * (0.37 + z * 0.63));
  }

  float bank = exp(-abs(p.y + 0.18 + abs(p.x) * 0.07) * 7.8);
  float drifting = cloud(vec2(p.x * 2.8 + time * 0.067, p.y * 21.0 - time * 0.021));
  float mist = bank * (0.15 + fog * 0.37) * (0.33 + drifting);
  color = mix(color, air * (0.55 + shaft * 0.13), mist);
  return max(color, vec3(0.0));
}

void main() {
  vec2 uv = gl_FragCoord.xy / resolution;
  vec2 p = (uv * 2.0 - 1.0) * perspective;
  vec2 sampleAt = p;

  // The foreground pane bends the scene along rounded vertical flutes.
  float paneEdge = abs(p.x + 0.052 * p.y - min(0.64, perspective.x * 0.68))
                 - min(0.24, perspective.x * 0.23);
  float pane = 1.0 - smoothstep(-0.014, 0.014, max(paneEdge, abs(p.y - 0.17) - 0.62));
  float reed = (p.x + p.y * 0.062) * 173.0 + sin(p.y * 5.2 - time * 0.8) * pulse * 0.62;
  float distortion = sin(reed) * (0.011 + 0.014 * pulse) * pane;
  if (measurement == 0) {
    sampleAt.x += distortion;
    sampleAt.y += distortion * 0.10;
  }
  vec3 color = forest(sampleAt);
  if (measurement == 1) {
    pixel = vec4(clamp(color, 0.0, 1.0), 1.0);
    return;
  }

  float bevel = (1.0 - smoothstep(0.0, 0.024, abs(paneEdge))) * pane;
  float reflected = pow(max(0.0, cos(reed + 0.7)), 10.0) * pane;
  color = mix(color, color * vec3(0.80, 0.99, 1.04) + vec3(0.009, 0.021, 0.026), pane * 0.82);
  color += vec3(0.14, 0.22, 0.19) * (reflected * 0.35 + bevel * 0.29) * (0.7 + pulse * 0.3);
  float vignette = 1.0 - 0.49 * smoothstep(0.29, 0.73, length((uv - vec2(0.48, 0.48)) * vec2(1.13, 0.92)));
  vec3 srgb = pow(clamp(color * vignette, 0.0, 1.0), vec3(1.0 / 2.2));
  float grain = (noise(gl_FragCoord.xy + floor(time * 12.0) * 37.0) - 0.5) * 0.036;
  pixel = vec4(clamp(srgb + grain, 0.0, 1.0), 1.0);
}`;
