import { HASH } from "@/features/chat/effects/gl/glsl";
import { TONE } from "@/features/chat/effects/gl/post";

const PLACE = `uniform vec2 u_view;
vec4 toClip(vec2 px) { return vec4(px.x / u_view.x * 2.0 - 1.0, 1.0 - px.y / u_view.y * 2.0, 0.0, 1.0); }
`;

/** 별이 t초 뒤에 있는 자리(px). 공기에 막혀 느려지고 무게로 처진다. 식 하나로 구해서 프레임이 빠져도 어긋나지 않는다 */
const FLIGHT = `${PLACE}
uniform vec3 u_center;
uniform mat3 u_turn;
uniform float u_age, u_life, u_drag, u_fall, u_split;
vec2 flightAt(vec4 dir, vec3 child, float t) {
  float reach = 1.0 - exp(-u_drag * t);
  vec3 p = u_turn * dir.xyz * dir.w * reach;
  if (u_split > 0.0 && t > u_split) p += child * (1.0 - exp(-u_drag * 1.8 * (t - u_split)));
  p.y -= u_fall * (t - reach / u_drag);
  return u_center.xy + vec2(p.x, -p.y) * u_center.z * 5.0 / (5.0 - p.z);
}
`;

/** 쏘아 올린 불꽃이 터질 자리까지 느려지며 올라가는 길 */
const CLIMB = `${PLACE}
uniform vec3 u_center;
uniform vec4 u_path;
uniform float u_age, u_life;
vec2 flightAt(vec4 dir, vec3 child, float t) {
  float q = clamp(t / u_life, 0.0, 1.0);
  return mix(u_path.xy, u_path.zw, vec2(q, 1.0 - pow(1.0 - q, 1.9))) + vec2(sin(q * 19.0 + u_path.x) * 1.4 * q, 0.0);
}
`;

const RIBBON_BODY = `layout(location = 0) in vec4 a_dir;
layout(location = 1) in vec4 a_look;
layout(location = 2) in vec3 a_child;
uniform float u_segments, u_tail, u_cool, u_width, u_power, u_flash;
uniform vec3 u_from, u_to;
uniform vec4 u_ember;
out vec2 v_px;
out vec3 v_light;
out vec2 v_grain;
${HASH}
void main() {
  int row = gl_VertexID >> 1;
  float side = float(gl_VertexID & 1) * 2.0 - 1.0;
  float along = max(float(row) - 1.0, 0.0) / u_segments;
  // 별이 다 타면 머리는 그 자리에 멈추고 꼬리만 식어 간다.
  float life = u_life * a_look.y, head = min(u_age, life);
  float t = head - along * min(u_tail, head);
  vec2 at = flightAt(a_dir, a_child, t);
  vec2 way = flightAt(a_dir, a_child, t + 0.012) - flightAt(a_dir, a_child, max(t - 0.012, 0.0));
  way = dot(way, way) > 1e-6 ? normalize(way) : vec2(0.0, -1.0);
  float wide = u_width * mix(3.6, 1.7, smoothstep(0.0, 0.12, along));
  vec2 px = at + vec2(-way.y, way.x) * side * wide + (row == 0 ? way * wide : vec2(0.0));
  v_px = vec2(row == 0 ? wide : -distance(at, flightAt(a_dir, a_child, head)), side * wide);
  float burn = t / life;
  // 터지는 순간 하얗게 달아올랐다가 제 색으로 타고, 끝에서는 가물거리며 꺼진다.
  float flicker = mix(1.0, hash3(ivec3(int(u_age * 26.0), int(a_look.x * 8192.0), 3)).x * 1.5, smoothstep(0.5, 0.85, burn));
  float glow = u_power * (1.0 - smoothstep(0.6, 1.0, burn)) * flicker + u_flash * exp(-t * 10.0);
  vec3 color = mix(u_from, u_to, smoothstep(0.22, 0.6, burn + a_look.z));
  color = mix(color, u_ember.rgb, u_ember.a * smoothstep(0.0, 0.18, along));
  color = mix(color, vec3(1.0, 0.88, 0.7), exp(-t * 8.0) * 0.75);
  v_light = color * glow * a_look.w * exp(-(u_age - t) * u_cool) * (1.0 - along * along * along);
  v_grain = vec2(t, a_look.x);
  // 꼬리까지 다 식은 별은 통째로 뺀다. 꼭짓점을 따로따로 빼면 남은 꼭짓점과 이어져 긴 줄이 생긴다.
  gl_Position = (u_age - head) * u_cool > 7.0 ? vec4(2.0, 2.0, 2.0, 1.0) : toClip(px);
}`;

export const STAR_VERTEX = FLIGHT + RIBBON_BODY;
export const COMET_VERTEX = CLIMB + RIBBON_BODY;

/** 별과 꼬리. 꼬리는 타면서 떨어져 나온 가루라 자리마다 밝기가 다르다 */
export const RIBBON = `in vec2 v_px;
in vec3 v_light;
in vec2 v_grain;
out vec4 o_color;
uniform float u_width, u_grain, u_cap;
${HASH}
float grainAt(float t, float seed) {
  float x = t * 64.0 + seed * 91.0, i = floor(x);
  int s = int(seed * 8192.0);
  float a = hash3(ivec3(int(i), s, 7)).x, b = hash3(ivec3(int(i) + 1, s, 7)).x;
  float n = mix(a, b, x - i);
  return n * n * n * 3.4;
}
void main() {
  float w = u_width * u_width;
  float line = exp(-v_px.y * v_px.y / (w * 0.6)) * (v_px.x > 0.0 ? exp(-v_px.x * v_px.x / (w * 0.6)) : 1.0);
  if (u_grain > 0.0) line *= mix(1.0, grainAt(v_grain.x, v_grain.y), u_grain * smoothstep(0.0, 8.0, -v_px.x));
  float head = exp(-dot(v_px, v_px) / (w * 2.0)) * u_cap;
  o_color = vec4(v_light * (line + head), 0.0);
}`;

const GLITTER_BODY = `layout(location = 0) in vec4 a_dir;
layout(location = 1) in vec4 a_look;
layout(location = 2) in vec3 a_child;
uniform float u_ratio, u_glitter;
uniform vec4 u_ember;
out vec3 v_light;
void main() {
  float born = u_life * a_look.y, age = u_age - born;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = 1.0;
  v_light = vec3(0.0);
  if (age < 0.0 || age > a_look.z) return;
  float left = 1.0 - age / a_look.z;
  vec2 px = flightAt(a_dir, vec3(0.0), born) + (a_child.xy * (1.0 - exp(-age * 2.6)) + vec2(0.0, 0.1 * age + 0.06 * age * age)) * u_center.z;
  // 타는 가루가 뒤집히며 반짝인다.
  float blink = pow(0.5 + 0.5 * sin(age * (26.0 + a_look.x * 38.0) + a_look.x * 97.0), 5.0);
  v_light = mix(u_ember.rgb, vec3(1.0, 0.86, 0.62), blink * 0.6) * u_glitter * left * (0.12 + blink);
  gl_Position = toClip(px);
  gl_PointSize = a_look.w * u_ratio * 3.0;
}`;

export const GLITTER_VERTEX = FLIGHT + GLITTER_BODY;
export const COMET_GLITTER_VERTEX = CLIMB + GLITTER_BODY;
export const GLITTER = `in vec3 v_light;
out vec4 o_color;
void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  o_color = vec4(v_light * exp(-dot(d, d) * 5.0) * (1.0 - smoothstep(0.7, 1.0, length(d))), 0.0);
}`;

export const FLASH_VERTEX = `${PLACE}
uniform vec3 u_center;
out vec2 v_at;
void main() {
  v_at = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
  gl_Position = toClip(u_center.xy + v_at * u_center.z);
}`;
export const FLASH = `in vec2 v_at;
out vec4 o_color;
uniform vec3 u_light;
void main() {
  float r2 = dot(v_at, v_at);
  o_color = vec4(u_light * (exp(-r2 * 120.0) * 2.4 + 0.0022 / (0.012 + r2) * pow(max(1.0 - sqrt(r2), 0.0), 2.0)), 0.0);
}`;

/** 연기. 불꽃이 지나간 자리에 남아 바람에 밀리고 소용돌이치며 옅어진다 */
export const SMOKE = `in vec2 v_uv;
out vec4 o_color;
uniform sampler2D u_smoke, u_light;
uniform sampler3D u_noise;
uniform vec2 u_view;
uniform float u_time, u_step;
float swirl(vec2 at) { return texture(u_noise, vec3(at, u_time * 0.035)).r + texture(u_noise, vec3(at * 2.3 + 0.4, u_time * 0.06)).r * 0.5; }
void main() {
  vec2 px = v_uv * u_view, at = px / 420.0;
  float e = 0.02;
  vec2 curl = vec2(swirl(at + vec2(0.0, e)) - swirl(at - vec2(0.0, e)), swirl(at - vec2(e, 0.0)) - swirl(at + vec2(e, 0.0)));
  vec2 speed = vec2(7.0, 4.0) + curl * 150.0;
  float smoke = texture(u_smoke, v_uv - speed * u_step / u_view).r * exp(-u_step * 0.2);
  vec3 light = texture(u_light, v_uv).rgb;
  float burnt = min(max(max(light.r, max(light.g, light.b)) - 0.06, 0.0), 1.3);
  o_color = vec4(min(smoke + burnt * u_step * 0.7, 1.5), 0.0, 0.0, 1.0);
}`;

export const COMPOSE = `in vec2 v_uv;
out vec4 o_color;
${TONE}
${HASH}
uniform sampler2D u_light, u_bloom, u_wide, u_smoke, u_city;
uniform sampler3D u_noise;
uniform vec2 u_view;
uniform float u_water, u_cityHeight, u_time, u_stretch, u_ratio;
vec2 uvAt(vec2 px) { return vec2(px.x / u_view.x, 1.0 - px.y / u_view.y); }
vec3 skyAt(vec2 px) {
  float up = clamp((u_water - px.y) / u_water, 0.0, 1.0);
  vec3 color = mix(vec3(0.0135, 0.0125, 0.034), vec3(0.0026, 0.0042, 0.0165), smoothstep(0.0, 0.5, up));
  color = mix(color, vec3(0.0008, 0.0014, 0.0062), smoothstep(0.35, 1.0, up));
  return color + vec3(0.046, 0.024, 0.02) * exp(-up * 11.0);
}
float starAt(vec2 px) {
  vec2 cell = floor(px / 30.0);
  vec3 h = hash3(ivec3(ivec2(cell), 5));
  vec2 d = px - (cell + 0.15 + 0.7 * h.xy) * 30.0;
  float twinkle = 0.75 + 0.25 * sin(u_time * (1.0 + h.x * 3.0) + h.y * 40.0);
  return exp(-dot(d, d) * 2.6) * pow(h.z, 9.0) * 0.55 * twinkle;
}
/** 하늘에 남은 연기가 둘레의 불꽃에 물든다 */
vec3 smokeAt(vec2 px, vec3 wide) {
  float smoke = texture(u_smoke, uvAt(px)).r;
  float puff = texture(u_noise, vec3(px / 190.0 + vec2(-u_time * 0.03, u_time * 0.015), u_time * 0.03)).r * 0.65 + texture(u_noise, vec3(px / 74.0 + vec2(-u_time * 0.05, 0.0), 0.5)).g * 0.35;
  smoke *= smoothstep(0.12, 0.62, puff) * 1.25;
  return smoke * (wide * 0.32 + vec3(0.0075, 0.0068, 0.0105));
}
vec4 cityAt(vec2 px) {
  float up = (u_water - px.y) / u_cityHeight;
  if (up < 0.0 || up > 1.0) return vec4(0.0);
  vec4 city = texture(u_city, vec2(px.x / u_view.x, 1.0 - up));
  return vec4(pow(city.rgb, vec3(2.0)) * 1.15, city.a);
}
void main() {
  vec2 px = vec2(v_uv.x, 1.0 - v_uv.y) * u_view;
  vec3 color;
  if (px.y < u_water) {
    vec3 wide = texture(u_wide, v_uv).rgb;
    vec4 city = cityAt(px);
    color = skyAt(px) + starAt(px) * smoothstep(0.15, 0.5, (u_water - px.y) / u_water) + smokeAt(px, wide);
    color = color * (1.0 - city.a) + city.rgb + wide * city.a * vec3(0.012, 0.013, 0.018);
    color += texture(u_light, v_uv).rgb * (1.0 - city.a * 0.85) + texture(u_bloom, v_uv).rgb * 0.085;
  } else {
    float deep = px.y - u_water;
    // 멀수록 촘촘하고 납작해지는 물결. 큰 너울 위에 잔물결을 겹친다.
    vec2 at = vec2((px.x - u_view.x * 0.5) * 0.42, 330.0) / (deep + 3.0) + vec2(0.0, u_time * 0.035);
    vec2 swell = vec2(texture(u_noise, vec3(at * 0.5, u_time * 0.03)).r, texture(u_noise, vec3(at * 0.5 + 0.37, u_time * 0.03 + 0.5)).r) - 0.4;
    vec2 ripple = vec2(texture(u_noise, vec3(at * vec2(1.5, 1.7) + 0.21, u_time * 0.07)).r, texture(u_noise, vec3(at * vec2(1.5, 1.7) + 0.63, u_time * 0.07 + 0.5)).r) - 0.4;
    vec2 wave = swell * 1.2 + ripple;
    float reach = deep * u_stretch, glint = 0.25 + 2.0 * smoothstep(-0.12, 0.4, wave.y);
    vec2 from = vec2(px.x + wave.x * (5.0 + deep * 0.3), u_water - reach * (1.0 + wave.y * 1.15) - 3.0);
    // 물결이 빛을 위아래로 늘인다. 읽는 자리 사이가 넓을수록 작게 줄인 그림을 읽어야 겹친 자국이 남지 않는다.
    vec3 light = vec3(0.0);
    float gap = 1.5 + reach * 0.052, level = log2(max(gap * u_ratio * 0.3, 1.0));
    for (int i = 0; i < 8; i++) {
      float k = float(i) - 3.5;
      vec2 tap = from + vec2(k * wave.x * (1.5 + deep * 0.05), k * gap);
      light += textureLod(u_light, uvAt(vec2(tap.x, min(tap.y, u_water - 1.0))), level).rgb * 0.75;
    }
    from.y = min(from.y, u_water - 1.0);
    vec3 wide = texture(u_wide, uvAt(from)).rgb;
    vec4 city = cityAt(vec2(px.x + wave.x * (2.0 + deep * 0.3), u_water - deep * 1.15 + wave.y * (2.0 + deep * 0.85)));
    color = skyAt(from) + light * 0.17 * glint + texture(u_bloom, uvAt(from)).rgb * 0.07 + smokeAt(from, wide) * 0.8 + wide * 0.02 * glint;
    color = mix(color, city.rgb * 1.1 * glint, city.a * 0.85);
    color = color * mix(0.86, 0.42, smoothstep(0.0, 190.0, deep)) * vec3(0.86, 0.95, 1.08) + vec3(0.0006, 0.0012, 0.0032);
    // 물가에는 옅은 안개가 깔린다.
    color += (wide * 0.012 + vec3(0.011, 0.007, 0.009)) * exp(-deep * 0.16);
  }
  float alpha = coverAt(v_uv);
  o_color = vec4(toneAt(color) * alpha, alpha);
}`;
