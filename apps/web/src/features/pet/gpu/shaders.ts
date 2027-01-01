import { PROP_INK, PROP_SHADE } from "./propLook";
import { rgbOf } from "./tint";

/** 연인 키우기를 GPU로 그리는 셰이더. 좌표는 방 그림(360 x 330)이고 y는 아래가 양수다 */

export const LAMP_LIMIT = 8;

export const COMMON = `
vec3 toLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
vec3 toGamma(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float hash(vec2 p) {
  uvec2 q = uvec2(ivec2(floor(p))) * uvec2(1597334673u, 3812015801u);
  uint n = (q.x ^ q.y) * 1597334673u;
  return float(n >> 8) / 16777215.0;
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  return noise(p) * 0.55 + noise(p * 2.03 + 17.1) * 0.29 + noise(p * 4.1 + 5.3) * 0.16;
}
`;

/** 해와 조명, 바닥에서 되비친 빛. 정면을 보는 흰 면이 낮에 1쯤 되도록 맞춘 값이다 */
export const LIGHTING = `
uniform vec3 u_sunColor;
uniform vec3 u_shade;
uniform vec4 u_lamps[${LAMP_LIMIT}];
uniform vec3 u_lampColors[${LAMP_LIMIT}];
uniform int u_lampCount;
/** 해가 있는 쪽. x는 오른쪽, y는 아래, z는 화면 앞이 양수다 */
uniform vec3 u_sunFrom;
float sunOn(vec3 n) { return smoothstep(-0.3, 0.92, dot(n, u_sunFrom)); }
vec3 lampsOn(vec3 n, vec2 at, float height) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < u_lampCount; i++) {
    vec3 to = vec3(u_lamps[i].xy - at, height) / u_lamps[i].z;
    float far = dot(to.xy, to.xy);
    float fade = 1.0 / (1.0 + far * 3.2) * smoothstep(3.2, 0.6, sqrt(far));
    sum += u_lampColors[i] * u_lamps[i].w * fade * (0.25 + 0.75 * max(dot(n, normalize(to)), 0.0));
  }
  // 샹들리에처럼 여러 불이 모인 자리가 하얗게 날아가지 않게 누른다.
  return sum / (1.0 + 0.5 * max(sum.r, max(sum.g, sum.b)));
}
`;

export const SPRITE_VERTEX = `
layout(location = 0) in vec2 a_rest;
layout(location = 1) in vec2 a_at;
layout(location = 2) in vec4 a_turn;
uniform vec4 u_box;
uniform vec4 u_reliefBox;
uniform vec4 u_view;
uniform vec2 u_shift;
out vec2 v_uv;
out vec2 v_reliefUv;
out vec2 v_rest;
out vec2 v_at;
out vec4 v_turn;
void main() {
  v_uv = (a_rest - u_box.xy) / u_box.zw;
  v_reliefUv = (a_rest - u_reliefBox.xy) / u_reliefBox.zw;
  v_rest = a_rest;
  v_at = a_at + u_shift;
  v_turn = a_turn;
  gl_Position = vec4(v_at * u_view.xy + u_view.zw, 0.0, 1.0);
}`;

/** 팔이 몸에 드리우는 그늘. 어깨에서 멀어진 만큼(a_turn.z)만 밀려서 몸에 붙은 데에는 지지 않는다 */
export const LIMB_SHADE_VERTEX = SPRITE_VERTEX.replace("a_at + u_shift", "a_at + u_shift * a_turn.z");

/** 캐릭터 둘레로 떠오르는 표시를 볼록하게 비춘다. 색은 알파를 곱해서 내보낸다 */
export const PUFF_FRAGMENT = `
in vec2 v_uv;
in vec2 v_reliefUv;
in vec2 v_at;
in vec4 v_turn;
out vec4 o_color;
uniform sampler2D u_paint;
uniform sampler2D u_relief;
uniform float u_alpha;
uniform float u_gloss;
uniform float u_glow;
${COMMON}
${LIGHTING}

void main() {
  vec4 paint = texture(u_paint, v_uv);
  if (paint.a * u_alpha < 0.003) discard;
  vec3 albedo = toLinear(paint.rgb / paint.a);
  vec2 relief = texture(u_relief, v_reliefUv).xy;
  mat2 turn = mat2(v_turn.xy, v_turn.zw);
  float size = sqrt(abs(determinant(turn)));
  vec2 slope = transpose(inverse(turn)) * relief * size;

  vec3 n = normalize(vec3(-slope, 1.0));
  float sun = sunOn(n);
  float edge = 1.0 - n.z;

  vec3 light = mix(u_shade, vec3(1.07, 1.05, 1.02), sun) * u_sunColor;
  light += lampsOn(n, v_at, 46.0);
  vec3 color = albedo * light;

  // 천의 보송한 가장자리
  color += albedo * u_sunColor * edge * edge * 0.42;
  // 뒤에서 넘어온 빛이 오른쪽 위 테두리에 맺힌다.
  float rim = smoothstep(0.34, 0.9, edge) * smoothstep(0.1, 0.9, dot(n.xy, vec2(u_sunFrom.x > 0.0 ? -0.82 : 0.82, -0.57)));
  color += (albedo * 0.7 + 0.05) * vec3(1.0, 0.88, 0.84) * u_sunColor * rim * 0.55;

  vec3 halfway = normalize(u_sunFrom + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(n, halfway), 0.0), 42.0);
  color += u_sunColor * spec * u_gloss;
  color += albedo * u_glow;

  o_color = vec4(color, 1.0) * paint.a * u_alpha;
}`;

/** 조명이 벽과 가구를 밝히는 정도. 밝기를 네제곱으로 합쳐 가장 가까운 조명을 따르게 한 뒤 두 층으로 끊는다. 그냥 더하면 떨어진 조명 사이가 목처럼 이어진다 */
export const LAMP_RINGS = `
vec3 lampRings(vec2 at) {
  vec3 sum = vec3(0.0);
  float level = 0.0;
  for (int i = 0; i < u_lampCount; i++) {
    float r = distance(u_lamps[i].xy, at) / u_lamps[i].z;
    float near = u_lamps[i].w / (1.0 + r * r * 3.2) * smoothstep(3.0, 1.0, r);
    near *= near;
    near *= near;
    sum += u_lampColors[i] * near;
    level += near;
  }
  vec3 color = sum / max(level, 1e-6);
  level = sqrt(sqrt(level));
  // 경계를 한 픽셀로 끊으면 조명이 오려 붙인 원처럼 보여서 층은 남기되 경계를 풀어 둔다
  float soft = max(fwidth(level), 0.07);
  vec2 rings = smoothstep(vec2(0.2, 0.52) - soft, vec2(0.2, 0.52) + soft, vec2(level));
  return color * dot(rings, vec2(0.18, 0.24));
}
`;

const vec3Of = (hex: string) => `vec3(${rgbOf(hex).map(v => v.toFixed(4)).join(", ")})`;
/** 바탕색(화면 색)에 한 톤 그늘을 섞는다 */
export const SHADE_TONE = `
vec3 shaded(vec3 c, float k) { return mix(c, ${vec3Of(PROP_SHADE.color)}, k * ${PROP_SHADE.amount.toFixed(3)}); }
const vec3 INK = ${vec3Of(PROP_INK)};
`;
/** 해를 그대로 받는 면의 밝기. 캐릭터의 천과 같다 */
export const SUNLIT = "vec3(1.07, 1.05, 1.02)";

/** 가구와 방의 물건을 그린다. 색은 평평하게 두고, 해를 등진 쪽에만 경계가 또렷한 그늘 한 톤을 넣는다. 색은 알파를 곱해서 내보낸다 */
export const SPRITE_FRAGMENT = `
in vec2 v_uv;
in vec2 v_reliefUv;
in vec2 v_at;
in vec4 v_turn;
out vec4 o_color;
uniform sampler2D u_paint;
uniform sampler2D u_relief;
uniform float u_alpha;
uniform float u_glow;
${COMMON}
${LIGHTING}
${LAMP_RINGS}
${SHADE_TONE}
void main() {
  vec4 paint = texture(u_paint, v_uv);
  vec2 relief = texture(u_relief, v_reliefUv).xy;
  mat2 turn = mat2(v_turn.xy, v_turn.zw);
  vec2 slope = transpose(inverse(turn)) * relief * sqrt(abs(determinant(turn)));
  float facing = dot(normalize(vec3(-slope, 1.0)), u_sunFrom);
  float soft = max(fwidth(facing) * 0.7, 0.012);
  vec3 lamps = lampRings(v_at);
  if (paint.a * u_alpha < 0.003) discard;
  vec3 albedo = toLinear(shaded(paint.rgb / paint.a, 1.0 - smoothstep(${PROP_SHADE.edge.toFixed(3)} - soft, ${PROP_SHADE.edge.toFixed(3)} + soft, facing)));
  vec3 color = min(albedo * (${SUNLIT} * u_sunColor + lamps + u_glow), vec3(1.0));
  o_color = vec4(color, 1.0) * paint.a * u_alpha;
}`;

/** 그림이 아래에 드리우는 그늘. 아래 색에 곱한다. from과 to는 번진 실루엣에서 그늘이 시작해 가장 짙어지는 자리다 */
export const shadeFragment = (from: number, to: number) => `
in vec2 v_uv;
out vec4 o_color;
uniform sampler2D u_soft;
uniform vec3 u_tint;
uniform float u_strength;
void main() {
  float dark = smoothstep(${from.toFixed(3)}, ${to.toFixed(3)}, texture(u_soft, v_uv).r) * u_strength;
  o_color = vec4(mix(vec3(1.0), u_tint, dark), 1.0);
}`;

/** 가구가 벽과 바닥에 드리우는 또렷한 그늘 */
export const SHADE_FRAGMENT = shadeFragment(0.42, 0.58);
