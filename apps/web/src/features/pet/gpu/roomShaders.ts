import { PROP_FINE, PROP_LINE } from "./propLook";
import { COMMON, LAMP_RINGS, LIGHTING, SHADE_TONE, SUNLIT } from "./shaders";

/** 방과 창밖, 방 안 공기를 화소마다 계산해 그리는 셰이더. 그림을 굽지 않아서 확대해도 흐려지지 않는다. 가구처럼 평평한 색에 한 톤 그늘과 가는 잉크 선만 쓴다 */

/** 화면을 덮으면서 방 그림 좌표를 넘긴다 */
export const PLACE_VERTEX = `
uniform vec4 u_view;
out vec2 v_at;
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0;
  v_at = (corner - u_view.zw) / u_view.xy;
  gl_Position = vec4(corner, 0.0, 1.0);
}`;

/** 방 그림 좌표로 정한 네모(x, y, 너비, 높이)만 덮는다 */
export const PATCH_VERTEX = `
uniform vec4 u_view;
uniform vec4 u_area;
out vec2 v_at;
out vec2 v_uv;
void main() {
  v_uv = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  v_at = u_area.xy + v_uv * u_area.zw;
  gl_Position = vec4(v_at * u_view.xy + u_view.zw, 0.0, 1.0);
}`;

/** 벽과 바닥이 만나는 높이. Scenery의 Floor가 시작하는 자리와 같다 */
const FLOOR_Y = 206;

/** 벽지와 걸레받이, 바닥. 무늬 간격과 마루 줄 자리는 Scenery와 같다 */
export const ROOM_FRAGMENT = `
in vec2 v_at;
out vec4 o_color;
uniform float u_time;
uniform float u_alpha;
uniform float u_ratio;
uniform vec3 u_wall;
uniform vec3 u_floor;
uniform vec3 u_line;
uniform int u_pattern;
uniform int u_material;
uniform float u_rows[8];
uniform float u_beam;
uniform vec3 u_beamColor;
${COMMON}
${LIGHTING}
${LAMP_RINGS}
${SHADE_TONE}
const float LINE = ${(PROP_LINE / 2).toFixed(3)};
const float FINE = ${(PROP_FINE / 2).toFixed(3)};
vec3 inShade(vec3 c, float k) { return toLinear(shaded(toGamma(c), k)); }
vec3 inked(vec3 c, float d, float k) { return mix(c, toLinear(INK), clamp(0.5 - d * u_ratio, 0.0, 1.0) * k); }

/** 도형 경계까지 거리를 덮은 정도로 바꾼다. 화소 하나 폭으로 부드럽게 끊는다 */
float inside(float d) { return clamp(0.5 - d * u_ratio, 0.0, 1.0); }

float heartAt(vec2 p) {
  p.x = abs(p.x);
  if (p.y + p.x > 1.0) return length(p - vec2(0.25, 0.75)) - 0.3535534;
  vec2 a = p - vec2(0.0, 1.0);
  vec2 b = p - 0.5 * max(p.x + p.y, 0.0);
  return sqrt(min(dot(a, a), dot(b, b))) * sign(p.x - p.y);
}

/** 벽지 무늬까지 거리(그림 칸)와 진하기 */
vec2 patternAt(vec2 p) {
  if (u_pattern == 1 || u_pattern == 3) {
    float gap = u_pattern == 1 ? 46.0 : 56.0;
    vec2 first = u_pattern == 1 ? vec2(6.0, 14.0) : vec2(8.0, 18.0);
    float row = floor((p.y - first.y) / gap + 0.5);
    float x = p.x - first.x - mod(row, 2.0) * 24.0;
    vec2 d = vec2(mod(x + 24.0, 48.0) - 24.0, p.y - first.y - row * gap);
    return u_pattern == 1 ? vec2(length(d) - 5.0, 0.72) : vec2(heartAt(vec2(d.x, 7.0 - d.y) / 14.9) * 14.9, 0.78);
  }
  if (u_pattern == 2) return vec2(abs(mod(p.x + 12.0, 40.0) - 20.0) - 8.0, 0.5);
  return vec2(1e3, 0.0);
}

vec3 wallAt(vec2 p) {
  vec3 color = u_wall;
  if (u_pattern == 4) {
    vec2 band = abs(mod(p, 40.0) - 10.0) - 10.0;
    color = mix(color, vec3(1.0), inside(band.x) * 0.42);
    color = mix(color, vec3(1.0), inside(band.y) * 0.42);
  } else if (u_pattern > 0) {
    vec2 mark = patternAt(p);
    color = mix(color, vec3(1.0), inside(mark.x) * mark.y);
  }
  vec3 board = mix(vec3(0.96), u_wall, 0.16);
  color = mix(color, board, inside(196.0 - p.y));
  color = mix(color, inShade(board, 1.0), inside(203.0 - p.y));
  return inked(color, abs(p.y - 196.0) - LINE, 1.0);
}

/** 창살 그림자가 진 햇살 자국 */
float sunPatch(vec2 p) {
  float t = (p.y - 214.0) / 66.0;
  float from = mix(60.0, 88.0, t), to = mix(122.0, 190.0, t);
  float s = (p.x - from) / (to - from);
  vec2 off = abs(vec2(s, t) - 0.5);
  vec2 size = vec2(to - from, 66.0);
  float whole = inside((off.x - 0.5) * size.x) * inside((off.y - 0.5) * size.y);
  return whole * (1.0 - inside((off.x - 0.02) * size.x)) * (1.0 - inside((abs(t - 0.46) - 0.022) * size.y));
}

vec3 floorAt(vec2 p) {
  float dy = p.y - ${FLOOR_Y}.0;
  float near = 1.0 + dy / 250.0;
  float x = 180.0 + (p.x - 180.0) / near;
  int row = 8;
  float from = 0.0, to = u_rows[7] + 90.0;
  for (int i = 0; i < 8; i++) {
    if (dy < u_rows[i]) { row = i; to = u_rows[i]; break; }
    from = u_rows[i];
  }
  float v = dy - from, h = to - from;
  // 맨 앞줄은 화면 끝까지 이어진다. 줄의 끝을 두면 그 아래가 이음매 색 띠로 남는다.
  float rest = row == 8 ? 1000.0 : h - v;
  vec3 color = u_floor;
  /** 이음매까지의 거리와, 결로 긋는 짧은 선까지의 거리 */
  float gap = 1e3;
  float grain = 1e3;
  if (u_material == 0) {
    float shift = mod(float(row), 2.0) * 52.0;
    float col = floor((x - shift) / 104.0);
    float u = x - shift - col * 104.0;
    float id = hash(vec2(col * 3.0 + 50.0, float(row) * 7.0 + 3.0));
    color = mix(color, u_line, step(0.62, id) * 0.16);
    gap = min(min(v, rest), min(u, 104.0 - u) * near);
    float from = 12.0 + id * 46.0;
    grain = max(abs(v - h * (0.3 + 0.4 * fract(id * 7.0))), (abs(u - from - 10.0) - 6.0 - 8.0 * fract(id * 3.0)) * near);
  } else if (u_material == 1) {
    float col = floor((x - 180.0) / 46.0);
    float u = x - 180.0 - col * 46.0;
    float id = hash(vec2(col + 50.0, float(row) * 7.0 + 3.0));
    color = mix(color, u_line, step(0.7, id) * 0.1);
    gap = min(min(v, rest), min(u, 46.0 - u) * near);
  } else if (u_material == 2) {
    float u = mod(x - 180.0, 124.0);
    gap = min(min(v, rest), min(u, 124.0 - u) * near);
    float vein = abs(fbm(vec2(x * 0.03, dy * 0.07) + 31.0) - 0.5);
    grain = vein / max(fwidth(vein), 1e-4) / u_ratio;
  } else {
    // 누운 털을 드문드문 짧은 선으로만 그린다.
    vec2 size = vec2(21.0, 9.0 * near);
    vec2 cell = floor(vec2(x, dy) / size);
    vec2 tuft = (cell + 0.25 + 0.5 * vec2(hash(cell + 3.0), hash(cell + 41.0))) * size;
    grain = max(abs(dy - tuft.y), abs(x - tuft.x) - 2.6) + step(hash(cell + 77.0), 0.45) * 1e3;
  }
  color = inShade(color, inside(dy - 5.0));
  color = min(color * (1.0 + sunPatch(p) * u_beam * u_beamColor * 0.3), vec3(1.0));
  color = inked(color, grain - FINE, 0.28);
  color = inked(color, gap - FINE, 0.5);
  return inked(color, dy - LINE * 2.0, 1.0);
}

void main() {
  vec3 color = v_at.y < ${FLOOR_Y}.0 ? wallAt(v_at) : floorAt(v_at);
  color = min(color * (${SUNLIT} * u_sunColor + lampRings(v_at)), vec3(1.0));
  o_color = vec4(color, 1.0) * u_alpha;
}`;

/** 창밖. 하늘색과 구름, 비와 눈은 날씨를 따르고 유리 모양(u_glass)만큼만 보인다 */
export const SKY_FRAGMENT = `
in vec2 v_at;
in vec2 v_uv;
out vec4 o_color;
uniform sampler2D u_glass;
uniform float u_time;
uniform vec3 u_top;
uniform vec3 u_low;
uniform vec3 u_cloud;
uniform float u_night;
uniform float u_golden;
/** 해나 달이 보이는 정도, 구름 양, 비, 눈 */
uniform vec4 u_weather;
${COMMON}
${SHADE_TONE}
/** 번지지 않는 경계 */
float upTo(float d) { float soft = max(fwidth(d), 0.01); return smoothstep(soft, -soft, d); }

/** 뭉게구름 하나. x는 덮은 정도, y는 아래쪽 그늘, z는 둘레의 잉크 선이다 */
vec3 cloudAt(vec2 p, vec2 c, float k) {
  vec2 q = (p - c) / k;
  float d = length(q - vec2(-12.0, 1.0)) - 6.4;
  d = min(d, length(q - vec2(-4.0, -3.4)) - 8.4);
  d = min(d, length(q - vec2(6.0, -2.0)) - 7.4);
  d = min(d, length(q - vec2(13.5, 1.6)) - 5.4);
  d = max(d, q.y - 5.6);
  float soft = max(fwidth(d), 0.05);
  return vec3(smoothstep(soft, -soft, d), smoothstep(-soft, soft, q.y - 2.2), smoothstep(soft, -soft, abs(d) - 0.25 / k));
}

void over(inout vec3 color, vec3 cloud, float alpha) {
  color = mix(color, u_cloud * mix(vec3(1.02), vec3(0.84, 0.86, 0.93), cloud.y), cloud.x * alpha);
  color = mix(color, INK * INK, cloud.z * alpha * 0.45 * (1.0 - u_night * 0.6));
}

void main() {
  float mask = texture(u_glass, v_uv).a;
  if (mask < 0.003) discard;
  vec2 p = v_at;
  float up = clamp((152.0 - p.y) / 90.0, 0.0, 1.0);
  // 하늘은 세 겹의 색으로 끊어 칠한다.
  vec3 color = mix(u_low, u_top, 0.35 + 0.3 * upTo(0.34 - up) + 0.35 * upTo(0.72 - up));
  float shown = u_weather.x;

  if (u_night < 0.5) {
    vec2 d = p - vec2(104.0, mix(90.0, 114.0, u_golden));
    float r = length(d);
    vec3 sun = mix(vec3(1.0, 0.8, 0.4), vec3(1.0, 0.5, 0.26), u_golden);
    color = mix(color, mix(color, sun, 0.34), shown * upTo(r - 16.5));
    color = mix(color, sun, shown * upTo(r - 11.2));
    color = mix(color, INK * INK, shown * upTo(abs(r - 11.2) - 0.25) * 0.5);
  } else {
    vec2 cell = floor(p / 9.0);
    vec2 star = (cell + 0.2 + 0.6 * vec2(hash(cell + 3.0), hash(cell + 71.0))) * 9.0;
    float lit = step(0.62, hash(cell + 19.0)) * (0.55 + 0.45 * sin(u_time * (1.2 + hash(cell) * 2.0) + hash(cell + 5.0) * 6.28));
    color += vec3(1.0, 0.95, 0.82) * lit * smoothstep(1.3, 0.2, length(p - star)) * shown * 1.3;
    vec2 d = p - vec2(101.0, 92.0);
    float r = length(d);
    float moon = smoothstep(13.0, 12.0, r) * smoothstep(10.6, 12.4, length(d - vec2(7.6, -4.4)));
    color += vec3(0.62, 0.66, 0.9) * upTo(r - 18.0) * 0.07 * shown;
    color = mix(color, vec3(1.0, 0.93, 0.74), moon * shown);
  }

  float amount = u_weather.y;
  over(color, cloudAt(p, vec2(84.0 + sin(u_time * 0.31) * -7.0, 100.0), 1.25), smoothstep(0.3, 0.55, amount));
  over(color, cloudAt(p, vec2(50.0 + sin(u_time * 0.45) * 6.0, 124.0), 0.95), smoothstep(0.05, 0.25, amount));
  over(color, cloudAt(p, vec2(54.0 + sin(u_time * 0.26) * 8.0, 86.0), 1.5), smoothstep(0.6, 0.8, amount));
  over(color, cloudAt(p, vec2(112.0 + sin(u_time * 0.22 + 2.0) * 8.0, 122.0), 1.35), smoothstep(0.6, 0.8, amount));

  // 멀리 보이는 언덕
  for (int i = 0; i < 2; i++) {
    float f = float(i);
    float line = 141.0 + f * 5.0 - 5.0 * sin(p.x * (0.055 - f * 0.012) + f * 2.4 + 0.6) - 1.6 * noise(vec2(p.x * 0.35 + f * 30.0, f));
    vec3 hill = mix(mix(vec3(0.34, 0.62, 0.42), vec3(0.24, 0.5, 0.3), f), vec3(0.055, 0.075, 0.15), u_night);
    hill = mix(hill, vec3(0.3, 0.2, 0.26), u_golden * 0.72);
    color = mix(color, mix(hill, u_low, 0.42 - f * 0.18), upTo(line - p.y));
    color = mix(color, INK * INK, upTo(abs(p.y - line) - 0.2) * 0.35);
  }

  if (u_weather.z > 0.0) {
    for (int i = 0; i < 2; i++) {
      float f = float(i);
      vec2 q = vec2(p.x + p.y * 0.12, p.y) * (1.0 + f * 0.55);
      float col = floor(q.x / 4.6);
      float fall = fract(q.y / 46.0 - u_time * (2.2 + hash(vec2(col, f)) * 0.8) + hash(vec2(col, f + 9.0)));
      float streak = smoothstep(0.0, 0.16, fall) * smoothstep(0.2, 0.16, fall) * smoothstep(0.75, 0.2, abs(fract(q.x / 4.6) - 0.5) * 4.6);
      color += (0.35 + 0.4 * u_low) * streak * u_weather.z * (0.75 - f * 0.3);
    }
  }
  if (u_weather.w > 0.0) {
    for (int i = 0; i < 3; i++) {
      float f = float(i);
      float size = 13.0 - f * 2.6;
      vec2 q = vec2(p.x + sin(u_time * 0.9 + p.y * 0.05 + f * 2.0) * 3.0, p.y - u_time * (17.0 - f * 4.0));
      vec2 cell = floor(q / size);
      vec2 flake = (cell + 0.25 + 0.5 * vec2(hash(cell + f * 17.0), hash(cell + 40.0 + f * 17.0))) * size;
      color = mix(color, vec3(1.12), smoothstep(2.1 - f * 0.35, 0.7, length(q - flake)) * step(0.3, hash(cell + 91.0)) * (0.95 - f * 0.2) * u_weather.w);
    }
  }

  // 유리에 비친 빛줄기와 창틀 그늘
  float slant = p.x + p.y * 0.62;
  color += max(upTo(abs(slant - 116.0) - 9.0), upTo(abs(slant - 137.0) - 3.4)) * mix(0.09, 0.02, u_night);
  color *= 1.0 - 0.14 * max(upTo(p.y - 71.0), upTo(p.x - 41.0));
  o_color = vec4(color, 1.0) * mask;
}`;

/** 창에서 들어오는 빛줄기. 빛이라서 더한다. 캐릭터 앞에는 얼굴이 뿌옇지 않게 떠다니는 먼지만 둔다 */
export const AIR_FRAGMENT = `
in vec2 v_at;
out vec4 o_color;
uniform float u_time;
uniform float u_beam;
uniform vec3 u_beamColor;
/** 캐릭터 앞에 그리는 장이면 1 */
uniform float u_isFront;
${COMMON}

/** p에서 빛이 온 쪽으로 거슬러 갈 때 네모(왼, 오른, 위, 아래) 안을 지나는 길이 */
float throughAt(vec2 p, vec4 hole) {
  const vec2 way = vec2(66.0, 142.0);
  vec2 a = vec2((p.x - hole.y) / way.x, (p.y - hole.w) / way.y);
  vec2 b = vec2((p.x - hole.x) / way.x, (p.y - hole.z) / way.y);
  return max(0.0, min(min(b.x, b.y), 1.0) - max(max(a.x, a.y), 0.0));
}

void main() {
  vec2 p = v_at;
  float whole = throughAt(p, vec4(37.0, 126.0, 67.0, 149.0));
  float bars = throughAt(p, vec4(78.5, 83.5, 67.0, 149.0)) + throughAt(p, vec4(37.0, 126.0, 105.5, 110.5)) * 0.7;
  float beam = smoothstep(0.02, 0.05, whole - bars);

  if (u_isFront < 0.5) {
    o_color = vec4(u_beamColor * u_beam * beam * 0.045, 0.0);
    return;
  }
  float dust = 0.0;
  for (int i = 0; i < 2; i++) {
    float f = float(i);
    float size = 27.0 + f * 13.0;
    vec2 q = p + vec2(u_time * (1.1 + f), u_time * (-2.0 + f * 0.7)) + f * 60.0;
    vec2 cell = floor(q / size);
    vec2 mote = (cell + 0.3 + 0.4 * vec2(hash(cell + 11.0), hash(cell + 53.0)) + 0.08 * vec2(sin(u_time * 0.5 + hash(cell) * 6.0), cos(u_time * 0.4 + hash(cell) * 9.0))) * size;
    float glint = 0.45 + 0.55 * sin(u_time * (0.7 + hash(cell + 7.0)) + hash(cell + 3.0) * 6.28);
    dust += smoothstep(0.85 - f * 0.2, 0.1, length(q - mote)) * max(glint, 0.0) * step(0.35, hash(cell + 29.0));
  }
  o_color = vec4(u_beamColor * u_beam * dust * whole * 0.6, 0.0);
}`;
