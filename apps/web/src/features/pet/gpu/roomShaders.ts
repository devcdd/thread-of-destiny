import { COMMON, LIGHTING } from "./shaders";

/** 방과 창밖, 방 안 공기를 화소마다 계산해 그리는 셰이더. 그림을 굽지 않아서 확대해도 흐려지지 않는다 */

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
uniform float u_gloss;
uniform float u_beam;
uniform vec3 u_beamColor;
${COMMON}
${LIGHTING}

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
  vec3 color = u_wall * (0.985 + 0.03 * noise(vec2(p.x * 1.9, p.y * 0.3)) * noise(p * 0.8));
  float light = 1.0;
  if (u_pattern == 4) {
    vec2 band = abs(mod(p, 40.0) - 10.0) - 10.0;
    color = mix(color, vec3(1.0), inside(band.x) * 0.42);
    color = mix(color, vec3(1.0), inside(band.y) * 0.42);
  } else if (u_pattern > 0) {
    vec2 mark = patternAt(p);
    color = mix(color, vec3(1.0), inside(mark.x) * mark.y);
    // 무늬가 벽지에서 도톰하게 올라온 것처럼 왼쪽 위 가장자리에는 빛이, 오른쪽 아래에는 그늘이 맺힌다.
    // dFdx는 바닥과 맞닿은 화소에서 값이 정해지지 않아 NaN이 나온다. 반 화소 옆의 거리를 직접 재서 기울기를 구한다.
    vec2 e = vec2(0.5 / u_ratio, 0.0);
    vec2 lean = vec2(patternAt(p + e.xy).x - patternAt(p - e.xy).x, patternAt(p + e.yx).x - patternAt(p - e.yx).x) * u_ratio;
    light -= dot(lean, vec2(0.6, 0.8)) * smoothstep(1.7, 0.0, abs(mark.x + 0.3)) * 0.05;
  }
  // 방 가운데가 가장 밝고 천장과 모서리로 갈수록 가라앉는다.
  float pool = exp(-dot((p - vec2(172.0, 118.0)) / vec2(285.0, 190.0), (p - vec2(172.0, 118.0)) / vec2(285.0, 190.0)));
  vec3 ambient = mix(vec3(0.79, 0.73, 0.82), vec3(1.035, 1.02, 1.0), pool);
  // 창으로 든 빛이 창틀 둘레 벽에 번진다.
  vec2 off = max(abs(p - vec2(81.0, 108.0)) - vec2(52.0, 46.0), 0.0);
  ambient += u_beamColor * u_beam * 0.05 * exp(-length(off) / 26.0);
  light *= 1.0 - 0.14 * smoothstep(172.0, 196.0, p.y);
  vec3 lit = color * ambient * light;

  float board = inside(196.0 - p.y);
  if (board > 0.0) {
    float t = clamp((p.y - 196.0) / 10.0, 0.0, 1.0);
    vec3 wood = mix(vec3(1.0), u_wall, 0.16) * (0.95 - 0.12 * t);
    wood *= 1.0 + 0.07 * smoothstep(0.16, 0.04, t) - 0.13 * smoothstep(0.07, 0.0, abs(t - 0.3)) - 0.28 * smoothstep(0.82, 1.0, t);
    lit = mix(lit, wood * ambient, board);
  }
  return lit;
}

/** 창살 그림자가 진 햇살 자국 */
float sunPatch(vec2 p) {
  float t = (p.y - 214.0) / 66.0;
  if (t < -0.1 || t > 1.15) return 0.0;
  float from = mix(60.0, 88.0, t), to = mix(122.0, 190.0, t);
  float s = (p.x - from) / (to - from);
  float blur = mix(0.02, 0.075, clamp(t, 0.0, 1.0));
  float whole = smoothstep(-blur, blur, s) * smoothstep(1.0 + blur, 1.0 - blur, s) * smoothstep(-0.03, 0.03, t) * smoothstep(1.0 + blur, 1.0 - blur, t);
  float bars = smoothstep(0.0, blur + 0.016, abs(s - 0.5) - 0.012) * smoothstep(0.0, blur + 0.02, abs(t - 0.46) - 0.016);
  // 바깥 나뭇잎이 흔들리는 만큼 햇살도 아른거린다.
  float leaf = noise(p * 0.055 + vec2(u_time * 0.12, sin(u_time * 0.4) * 0.3));
  return whole * mix(0.28, 1.0, bars) * (0.72 + 0.42 * leaf);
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
  float gap = 0.0;
  float relief = 0.0;
  if (u_material == 0) {
    float shift = mod(float(row), 2.0) * 52.0;
    float col = floor((x - shift) / 104.0);
    float u = x - shift - col * 104.0;
    float id = hash(vec2(col * 3.0 + 50.0, float(row) * 7.0 + 3.0));
    float z = v / h * 7.0;
    float wander = noise(vec2(x * 0.022 + id * 31.0, z * 0.32 + id * 7.0));
    float rings = 0.5 + 0.5 * sin((z * 1.15 + wander * 6.0) * 2.7);
    float fiber = noise(vec2(x * 0.24 + id * 77.0, z * 6.0));
    color *= 0.965 + (id - 0.5) * 0.13;
    color = mix(color, u_line, (0.12 + 0.2 * rings) * (0.55 + 0.6 * wander) + (fiber - 0.5) * 0.12);
    float side = min(u, 104.0 - u) * near;
    gap = max(inside(min(v, rest) - 0.5), inside(side - 0.5));
    relief = smoothstep(2.6, 0.6, v) - smoothstep(2.4, 0.6, rest);
  } else if (u_material == 1) {
    float col = floor((x - 180.0) / 46.0);
    float u = x - 180.0 - col * 46.0;
    float id = hash(vec2(col + 50.0, float(row) * 7.0 + 3.0));
    color *= 0.975 + (id - 0.5) * 0.07 + 0.035 * (fbm(vec2(x, dy) * 0.05 + id * 40.0) - 0.5);
    float side = min(u, 46.0 - u) * near;
    gap = inside(min(min(v, rest), side) - 0.7) * 0.8;
    relief = smoothstep(2.8, 0.8, min(v, u * near)) - smoothstep(2.8, 0.8, min(rest, (46.0 - u) * near));
  } else if (u_material == 2) {
    float u = mod(x - 180.0, 124.0);
    color *= 0.975 + 0.05 * fbm(vec2(x * 0.03, dy * 0.06));
    color = mix(color, u_line, 0.28 * smoothstep(0.52, 0.74, fbm(vec2(x * 0.045, dy * 0.12) + 31.0)));
    gap = inside(min(min(v, rest), min(u, 124.0 - u) * near) - 0.4) * 0.6;
  } else {
    vec2 q = vec2(x, dy * 1.7 / near);
    float pile = noise(q * 1.1) * 0.55 + noise(q * 2.7 + 9.0) * 0.45;
    float shed = noise(q * 0.09 + 4.0);
    color = mix(color, u_line, smoothstep(0.35, 0.8, pile) * 0.42 + shed * 0.16);
    relief = (noise(q * 1.1 + vec2(0.0, 0.5)) - noise(q * 1.1 - vec2(0.0, 0.5))) * 0.9;
  }
  color = mix(color, u_line * u_line * 0.86, gap * 0.85);
  color *= 1.0 + relief * 0.05;

  float pool = exp(-pow((p.x - 178.0) / 330.0, 2.0) - pow(max(dy - 90.0, 0.0) / 330.0, 2.0));
  vec3 light = mix(vec3(0.74, 0.68, 0.78), vec3(1.03, 1.01, 0.98), pool);
  light *= mix(0.74, 1.0, smoothstep(0.0, 30.0, dy)) * mix(0.8, 1.0, smoothstep(0.0, 3.0, dy));
  light += sunPatch(p) * u_beam * u_beamColor * 0.62;
  vec3 lit = color * light;

  // 매끈한 바닥에는 창과 흰 벽이 길게 비친다.
  float mirror = exp(-pow((p.x - 82.0 - dy * 0.34) / (36.0 + dy * 0.34), 2.0)) * exp(-dy / 90.0) * smoothstep(0.0, 8.0, dy);
  lit += (u_beamColor * u_beam * mirror * 0.16 + u_wall * 0.07 * exp(-dy / 34.0)) * u_gloss * (1.0 - gap * 0.7) * (1.0 + relief * 0.6);
  return lit;
}

void main() {
  vec3 color;
  // 알파에는 비치지 않는 정도를 담는다. 위에 그리는 가구는 알파가 1이라 저절로 비치지 않는다.
  float matte = 1.0;
  float below = inside(${FLOOR_Y}.0 - v_at.y);
  vec3 base;
  if (below < 0.5) {
    color = wallAt(v_at) * u_sunColor;
    base = u_wall;
  } else {
    color = floorAt(v_at) * u_sunColor;
    base = u_floor;
    matte = 1.0 - u_gloss * 0.24;
  }
  color += base * lampsOn(vec3(0.0, 0.0, 1.0), v_at, 34.0);
  o_color = u_alpha < 1.0 ? vec4(color, 1.0) * u_alpha : vec4(color, matte);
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

/** 뭉게구름 하나. x는 덮은 정도, y는 위에서 받는 빛이다 */
vec2 cloudAt(vec2 p, vec2 c, float k, float seed) {
  vec2 q = (p - c) / k;
  q += (vec2(noise(q * 0.32 + seed), noise(q * 0.32 + seed + 7.0)) - 0.5) * 2.6;
  float d = length(q - vec2(-12.0, 1.0)) - 6.4;
  d = min(d, length(q - vec2(-4.0, -3.4)) - 8.4);
  d = min(d, length(q - vec2(6.0, -2.0)) - 7.4);
  d = min(d, length(q - vec2(13.5, 1.6)) - 5.4);
  d = max(d, q.y - 5.6);
  return vec2(smoothstep(0.7, -0.9, d), smoothstep(8.0, -9.0, q.y));
}

void over(inout vec3 color, vec2 cloud, float alpha) {
  color = mix(color, u_cloud * mix(vec3(0.78, 0.82, 0.92), vec3(1.06), cloud.y), cloud.x * alpha);
}

void main() {
  float mask = texture(u_glass, v_uv).a;
  if (mask < 0.003) discard;
  vec2 p = v_at;
  float up = clamp((152.0 - p.y) / 90.0, 0.0, 1.0);
  vec3 color = mix(u_low, u_top, smoothstep(0.0, 1.0, up));
  float shown = u_weather.x;

  if (u_night < 0.5) {
    vec2 d = p - vec2(104.0, mix(90.0, 114.0, u_golden));
    float r = length(d);
    float a = atan(d.y, d.x);
    float rays = pow(0.5 + 0.5 * sin(a * 8.0 + u_time * 0.5), 3.0) * exp(-max(r - 12.0, 0.0) / 9.0);
    color = mix(color, mix(vec3(1.0, 0.9, 0.62), vec3(1.25, 0.52, 0.22), u_golden), shown * (exp(-max(r - 10.0, 0.0) / mix(11.0, 24.0, u_golden)) * 0.62 + rays * 0.3));
    vec3 disc = mix(vec3(1.5, 1.12, 0.5), vec3(1.16, 0.7, 0.2), smoothstep(3.0, 11.5, length(d + vec2(2.0, 3.0))));
    color = mix(color, disc * mix(vec3(1.0), vec3(1.15, 0.72, 0.5), u_golden), shown * smoothstep(11.6, 10.8, r));
  } else {
    vec2 cell = floor(p / 9.0);
    vec2 star = (cell + 0.2 + 0.6 * vec2(hash(cell + 3.0), hash(cell + 71.0))) * 9.0;
    float lit = step(0.62, hash(cell + 19.0)) * (0.55 + 0.45 * sin(u_time * (1.2 + hash(cell) * 2.0) + hash(cell + 5.0) * 6.28));
    color += vec3(1.0, 0.95, 0.82) * lit * smoothstep(1.3, 0.2, length(p - star)) * shown * 1.3;
    vec2 d = p - vec2(101.0, 92.0);
    float r = length(d);
    float moon = smoothstep(13.0, 12.0, r) * smoothstep(10.6, 12.4, length(d - vec2(7.6, -4.4)));
    color += vec3(0.62, 0.66, 0.9) * exp(-r / 19.0) * 0.34 * shown;
    color = mix(color, vec3(1.32, 1.22, 0.96), moon * shown);
  }

  float amount = u_weather.y;
  over(color, cloudAt(p, vec2(84.0 + sin(u_time * 0.31) * -7.0, 100.0), 1.25, 3.0), smoothstep(0.3, 0.55, amount));
  over(color, cloudAt(p, vec2(50.0 + sin(u_time * 0.45) * 6.0, 124.0), 0.95, 11.0), smoothstep(0.05, 0.25, amount));
  over(color, cloudAt(p, vec2(54.0 + sin(u_time * 0.26) * 8.0, 86.0), 1.5, 23.0), smoothstep(0.6, 0.8, amount));
  over(color, cloudAt(p, vec2(112.0 + sin(u_time * 0.22 + 2.0) * 8.0, 122.0), 1.35, 31.0), smoothstep(0.6, 0.8, amount));

  // 멀리 보이는 언덕
  for (int i = 0; i < 2; i++) {
    float f = float(i);
    float line = 141.0 + f * 5.0 - 5.0 * sin(p.x * (0.055 - f * 0.012) + f * 2.4 + 0.6) - 1.6 * noise(vec2(p.x * 0.35 + f * 30.0, f));
    vec3 hill = mix(mix(vec3(0.34, 0.62, 0.42), vec3(0.24, 0.5, 0.3), f), vec3(0.055, 0.075, 0.15), u_night);
    hill = mix(hill, vec3(0.3, 0.2, 0.26), u_golden * 0.72);
    color = mix(color, mix(hill, u_low, 0.42 - f * 0.18), smoothstep(-0.9, 0.9, p.y - line));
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

  // 유리에 비친 빛과 창틀 그늘
  float slant = p.x + p.y * 0.62;
  float sheen = smoothstep(0.0, 3.0, abs(slant - 116.0) - 9.0) * smoothstep(0.0, 2.0, abs(slant - 137.0) - 3.4);
  color += (1.0 - sheen) * mix(0.11, 0.028, u_night);
  float frame = smoothstep(9.0, 0.0, p.y - 66.0) * 0.32 + smoothstep(7.0, 0.0, p.x - 37.0) * 0.24;
  color *= 1.0 - frame;
  o_color = vec4(color, 1.0) * mask;
}`;

/** 창에서 들어오는 빛줄기. 빛이라서 더한다. 캐릭터 앞에는 얼굴이 뿌옇지 않게 옅은 빛과 떠다니는 먼지만 둔다 */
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
  float along = clamp((p.y - 70.0) / 230.0, 0.0, 1.0);
  float streak = 0.82 + 0.36 * noise(vec2((p.x - p.y * 0.465) * 0.11, u_time * 0.07));
  float beam = max(whole - bars, 0.0) * streak * mix(1.0, 0.42, along);

  if (u_isFront < 0.5) {
    o_color = vec4(u_beamColor * u_beam * beam * 0.26, 0.0);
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
  o_color = vec4(u_beamColor * u_beam * (beam * 0.05 + dust * whole * 0.6), 0.0);
}`;
