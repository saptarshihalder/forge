export const VERTEX = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const IRON = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 outColor;

uniform sampler2D uRelief;  // height, height averaged around
uniform sampler2D uHeat;    // temperature, near glow, far glow
uniform sampler2D uGrain;   // sand-grain slope (rg), two slow noises (ba)
uniform sampler2D uGlow;    // colour of hot metal
uniform vec2 uSize;         // CSS pixels
uniform vec2 uStep;         // one relief texel, in uv
uniform vec2 uOrigin;       // so neighbouring plates do not share a pattern
uniform vec4 uLamp;         // x, y, height, strength
uniform float uTime, uDepth, uPool, uHaze, uRound, uDpr, uRust;

const float PI = 3.14159265;

vec3 glow(float t) { return texture(uGlow, vec2(clamp(t, 0.0, 1.0) * 0.996 + 0.002, 0.5)).rgb; }

vec3 shade(vec3 n, vec3 l, vec3 base, vec3 f0, float rough) {
  vec3 h = normalize(l + vec3(0.0, 0.0, 1.0));
  float nl = max(dot(n, l), 0.0), nh = max(dot(n, h), 0.0), lh = max(dot(l, h), 0.0), nv = max(n.z, 0.1);
  float a = rough * rough, a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0, k = (rough + 1.0) * (rough + 1.0) / 8.0;
  float spec = a2 / (PI * d * d) / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k)) * 0.25;
  return (base + (f0 + (1.0 - f0) * pow(1.0 - lh, 5.0)) * spec * PI) * nl;
}

float box(vec2 p, vec2 half_, float r) {
  vec2 q = abs(p) - half_ + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  vec2 p = vUv * uSize;
  float haze = texture(uHeat, vUv).b;
  vec2 shimmer = (texture(uGrain, p / 380.0 + vec2(0.0, uTime * 0.06)).ba - 0.5) * haze * uHaze;
  p += shimmer;
  vec2 uv = p / uSize;

  vec3 heat = texture(uHeat, uv).rgb;
  vec2 rel = texture(uRelief, uv).rg;
  vec2 e = uStep * 1.25;
  vec2 slope = vec2(texture(uRelief, uv + vec2(e.x, 0.0)).r - texture(uRelief, uv - vec2(e.x, 0.0)).r,
                    texture(uRelief, uv + vec2(0.0, e.y)).r - texture(uRelief, uv - vec2(0.0, e.y)).r) / (2.0 * e * uSize) * uDepth;

  float edge = 1.0;
  if (uRound >= 0.0) {
    vec2 c = p - uSize * 0.5, half_ = uSize * 0.5 - 1.0;
    float d = box(c, half_, uRound);
    edge = clamp(0.5 - d * uDpr, 0.0, 1.0);
    vec2 g = vec2(box(c + vec2(0.5, 0.0), half_, uRound) - box(c - vec2(0.5, 0.0), half_, uRound),
                  box(c + vec2(0.0, 0.5), half_, uRound) - box(c - vec2(0.0, 0.5), half_, uRound));
    slope -= g * smoothstep(-6.0, 0.0, d) * 1.4;
  }

  // Cast surface: sand grain everywhere, worn smoother where feet and hands would polish it.
  vec2 w = p + uOrigin;
  vec4 g1 = texture(uGrain, w / 233.0), g2 = texture(uGrain, w.yx / 109.0 + 0.37), slow = texture(uGrain, w / 1130.0 + 0.19);
  float rise = rel.r - rel.g;
  float worn = smoothstep(-0.05, 0.4, rise);
  float grain = mix(0.5, 0.24, worn);
  vec3 n = normalize(vec3(-slope - ((g1.rg - 0.5) * 0.9 + (g2.rg - 0.5) * 0.7) * grain - (slow.rg - 0.5) * 0.12, 1.0));

  float patchy = slow.b * 0.35 + g1.b * 0.35 + g2.a * 0.3 + clamp(-rise, 0.0, 0.5) * 0.5;
  vec3 rust = vec3(0.021, 0.0092, 0.0045) * smoothstep(0.40, 0.86, patchy) * (1.0 - worn) * uRust;
  vec3 base = mix(vec3(0.0072, 0.0074, 0.0078), vec3(0.017, 0.0174, 0.018), worn) * mix(0.75, 1.25, slow.b) + rust;
  vec3 f0 = mix(vec3(0.052, 0.053, 0.055), vec3(0.40, 0.40, 0.395), worn) * mix(0.75, 1.2, slow.a);
  float rough = clamp(mix(0.58, 0.40, worn) + (g1.a - 0.5) * 0.26, 0.2, 0.9);
  float open = clamp(1.0 - (rel.g - rel.r) * 1.5, 0.18, 1.0);

  // A north skylight, a low warm bounce, and the lamp in your hand.
  vec2 key = normalize(vec2(-0.55, -0.83));
  float over = max(texture(uRelief, uv + key * 5.0 / uSize).r, texture(uRelief, uv + key * 10.0 / uSize).r) - rel.r;
  float shadow = 1.0 - 0.75 * smoothstep(0.08, 0.7, over);
  vec3 col = shade(n, normalize(vec3(key * 0.95, 0.62)), base, f0, rough) * vec3(0.97, 1.0, 1.03) * 1.75 * shadow;
  col += shade(n, normalize(vec3(0.75, 0.55, 0.35)), base, f0, rough) * vec3(0.42, 0.3, 0.22) * 0.55;
  float sky = smoothstep(-0.25, 0.65, dot(n.xy, key)) + 0.12;
  col += f0 * sky * vec3(0.105, 0.11, 0.115) + base * 0.3;
  if (uLamp.w > 0.0) {
    vec3 l = vec3(uLamp.xy - p, uLamp.z);
    float d2 = dot(l, l);
    col += shade(n, l / sqrt(d2), base, f0, rough) * vec3(1.0, 0.86, 0.68) * uLamp.w * uLamp.z * uLamp.z / d2 * 2.4;
  }
  col *= open;

  // Hot metal lights what is next to it, from the side it is on.
  vec2 t = 1.5 / vec2(textureSize(uHeat, 0));
  vec2 pull = vec2(texture(uHeat, uv + vec2(t.x, 0.0)).g - texture(uHeat, uv - vec2(t.x, 0.0)).g,
                   texture(uHeat, uv + vec2(0.0, t.y)).g - texture(uHeat, uv - vec2(0.0, t.y)).g);
  vec3 toward = normalize(vec3(pull * 14.0, 0.3));
  float facing = max(dot(n, toward), 0.0);
  col += (glow(heat.g) * (0.12 + 1.5 * facing * facing) + glow(heat.b) * 0.6 * (0.3 + facing)) * (base * 3.0 + f0 * 0.55) * open;

  // The metal's own light. Scale forms as it cools; liquid sits in the hollows.
  float hollow = smoothstep(0.12, -0.22, rise);
  float flicker = 1.0 + 0.05 * (texture(uGrain, w / 260.0 + uTime * vec2(0.021, 0.034)).b - 0.5);
  float scale = smoothstep(0.32, 0.62, g1.b * 0.55 + slow.a * 0.45 + (heat.r - 0.5) * 0.7);
  float hot = heat.r * flicker * mix(0.84, 1.0, scale) * mix(1.0, mix(0.6, 1.05, hollow), uPool);
  hot -= min(length(slope) * 0.05, 0.08) * heat.r;
  col += glow(hot);
  col += glow(heat.g * 0.92) * 0.05 + glow(heat.b * 0.95) * 0.13;

  col = col * 1.2;
  col = clamp((col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14), 0.0, 1.0);
  col = mix(12.92 * col, 1.055 * pow(col, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
  col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  outColor = vec4(col * edge, edge);
}`;
