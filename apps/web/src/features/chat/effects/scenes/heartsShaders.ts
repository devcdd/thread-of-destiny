/** 하트들이 있는 공간. 원점은 보이는 화면의 가운데이고 y는 위, z는 보는 사람 쪽이다. 크기는 CSS px이다 */
const SPACE = `uniform vec2 u_view, u_middle;
const float CAMERA = 900.0;
vec4 toClip(vec3 at) {
  float w = (CAMERA - at.z) / CAMERA;
  vec2 px = u_middle + vec2(at.x, -at.y) / w;
  return vec4(vec2(px.x / u_view.x, 1.0 - px.y / u_view.y) * 2.0 - 1.0, -at.z / 1000.0, 1.0) * w;
}
`;

/** 하트에 비치는 방. 왼쪽 위의 큰 조명과 오른쪽의 긴 조명, 바닥에서 올라오는 노을빛으로 이루어진다 */
const STUDIO = `const vec3 KEY = vec3(-0.5025, 0.6031, 0.6194);
const vec3 DUSK = vec3(0.2169, -0.7592, -0.6136);
/** 모서리가 둥근 네모 조명. 위로 갈수록 밝다 */
float lampAt(vec3 d, vec3 to, vec2 size, float soft) {
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), to)), up = cross(to, side);
  float z = dot(d, to), round = min(size.x, size.y) * 0.7;
  if (z <= 0.01) return 0.0;
  vec2 q = vec2(dot(d, side), dot(d, up)) / z, e = abs(q) - size + round;
  float away = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - round;
  return (1.0 - smoothstep(-soft, soft, away)) * mix(0.3, 1.0, smoothstep(-size.y, size.y, q.y));
}
vec3 roomAt(vec3 d) {
  vec3 color = mix(vec3(1.5, 0.56, 0.4), vec3(0.6, 0.085, 0.15), smoothstep(-0.95, 0.05, d.y));
  return mix(color, vec3(0.13, 0.016, 0.055), smoothstep(-0.02, 0.75, d.y));
}
vec3 studioAt(vec3 d, float rough) {
  float soft = 0.07 + rough * 0.6, dim = 1.0 / (1.0 + rough * 3.0);
  return roomAt(d) + dim * (vec3(1.0, 0.94, 0.92) * 24.0 * lampAt(d, KEY, vec2(0.36, 0.42), soft) + vec3(1.0, 0.72, 0.78) * 9.0 * lampAt(d, vec3(0.9355, 0.1476, 0.3209), vec2(0.1, 0.8), soft * 0.7)
    + vec3(1.0, 0.9, 0.88) * 12.0 * lampAt(d, vec3(0.3536, 0.8, 0.4849), vec2(0.09), soft * 0.7));
}
`;

export const BACK = `in vec2 v_uv;
out vec4 o_color;
uniform vec2 u_view, u_middle, u_meet;
uniform float u_time, u_pulse, u_beat;
vec3 glowAt(vec2 px, vec2 at, float size, vec3 color) {
  vec2 d = (px - at) / size;
  return color * exp(-dot(d, d));
}
void main() {
  vec2 px = vec2(v_uv.x, 1.0 - v_uv.y) * u_view;
  float tall = u_middle.y * 2.0, up = 1.0 - px.y / tall, wide = min(u_view.x, tall);
  vec3 color = mix(vec3(0.74, 0.13, 0.13), vec3(0.42, 0.034, 0.1), smoothstep(-0.05, 0.44, up));
  color = mix(color, vec3(0.07, 0.006, 0.032), smoothstep(0.3, 1.05, up));
  // 아래에서 노을이 번지고 위에서는 장밋빛이 천천히 흐른다.
  color += glowAt(px, vec2(u_view.x * (0.5 + 0.05 * sin(u_time * 0.4)), tall * 1.1), wide * 0.68, vec3(0.62, 0.36, 0.22));
  color += glowAt(px, vec2(u_view.x * (0.12 + 0.08 * sin(u_time * 0.31)), tall * 0.4), wide * 0.6, vec3(0.3, 0.025, 0.075));
  color += glowAt(px, vec2(u_view.x * (0.92 + 0.06 * cos(u_time * 0.27)), tall * 0.16), wide * 0.62, vec3(0.12, 0.012, 0.085));
  // 조명이 있는 왼쪽 위에서 빛줄기가 비스듬히 내려온다.
  vec2 from = px - vec2(-0.3 * wide, -0.34 * tall);
  float angle = atan(from.y, from.x);
  float beam = (0.5 + 0.5 * sin(angle * 19.0 + u_time * 0.21)) * (0.5 + 0.5 * sin(angle * 31.0 - u_time * 0.16 + 1.3));
  color += vec3(0.62, 0.2, 0.2) * beam * exp(-length(from) / tall * 1.7) * 0.75;
  color += glowAt(px, u_meet, wide * 0.42, vec3(0.5, 0.12, 0.13)) * u_beat;
  // 두 하트가 만나는 순간 빛이 둥글게 퍼진다.
  if (u_pulse > 0.0) {
    float r = length(px - u_meet) / wide;
    color += vec3(0.75, 0.3, 0.3) * (exp(-r * r * 9.0) * exp(-u_pulse * 1.5) * 1.1 + exp(-pow((r - u_pulse * 0.85) * 9.0, 2.0)) * exp(-u_pulse * 2.6) * 0.8) * smoothstep(0.0, 0.05, u_pulse);
  }
  o_color = vec4(color, 1.0);
}`;

/** 초점이 나간 불빛. 하트 모양 조리개로 찍은 것처럼 맺히고 테두리가 가운데보다 조금 밝다 */
export const BOKEH_VERTEX = `layout(location = 0) in vec4 a_disc;
layout(location = 1) in vec3 a_way;
uniform vec2 u_view, u_middle;
uniform float u_time, u_ratio, u_rise;
out vec2 v_look;
out vec3 v_tint;
void main() {
  float tall = u_middle.y * 2.0;
  float y = fract(a_disc.y + (u_time * 0.018 + u_rise) * a_way.x);
  vec2 px = vec2((a_disc.x + 0.02 * sin(u_time * 0.5 + a_way.z * 6.283)) * u_view.x, (1.12 - y * 1.24) * tall);
  v_look = vec2(a_disc.w * (0.7 + 0.3 * sin(u_time * a_way.y + a_way.z * 6.283)) * smoothstep(0.0, 0.08, y) * (1.0 - smoothstep(0.9, 1.0, y)), a_disc.z);
  v_tint = mix(vec3(1.0, 0.42, 0.3), vec3(1.0, 0.3, 0.52), a_way.z);
  gl_Position = vec4(px.x / u_view.x * 2.0 - 1.0, 1.0 - px.y / u_view.y * 2.0, 0.0, 1.0);
  gl_PointSize = a_disc.z * u_ratio;
}`;
export const BOKEH = `in vec2 v_look;
in vec3 v_tint;
out vec4 o_color;
/** 하트 테두리까지의 거리. 안쪽이 음수다 */
float heartAt(vec2 p) {
  p.x = abs(p.x);
  if (p.x + p.y > 1.0) return length(p - vec2(0.25, 0.75)) - 0.3536;
  vec2 a = p - vec2(0.0, 1.0), b = p - 0.5 * max(p.x + p.y, 0.0);
  return sqrt(min(dot(a, a), dot(b, b))) * sign(p.x - p.y);
}
void main() {
  float away = heartAt(vec2(gl_PointCoord.x - 0.5, 0.96 - gl_PointCoord.y) * vec2(1.36, 1.3)), soft = clamp(3.4 / v_look.y, 0.04, 0.3);
  o_color = vec4(v_tint * v_look.x * (1.0 - smoothstep(-soft, 0.0, away)) * (0.55 + 0.75 * smoothstep(-0.2, -0.04, away)), 0.0);
}`;

export const HEART_VERTEX = `layout(location = 0) in vec3 a_place;
layout(location = 1) in vec3 a_normal;
layout(location = 2) in vec4 a_center;
layout(location = 3) in vec4 a_turn;
layout(location = 4) in vec4 a_axis;
layout(location = 5) in vec4 a_color;
layout(location = 6) in vec4 a_near0;
layout(location = 7) in vec4 a_near1;
${SPACE}
// 하트 가장자리에서 값이 삼각형 밖으로 튀어 흰 점이 찍히지 않게 한다.
centroid out vec3 v_normal, v_at, v_place;
flat out vec4 v_color, v_near0, v_near1;
flat out float v_radius;
mat3 turnAt(vec3 a) {
  vec3 s = sin(a), c = cos(a);
  return mat3(c.z, s.z, 0.0, -s.z, c.z, 0.0, 0.0, 0.0, 1.0) * mat3(1.0, 0.0, 0.0, 0.0, c.y, s.y, 0.0, -s.y, c.y) * mat3(c.x, 0.0, -s.x, 0.0, 1.0, 0.0, s.x, 0.0, c.x);
}
void main() {
  mat3 turn = turnAt(a_turn.xyz);
  vec3 p = turn * a_place, n = turn * a_normal;
  // 부딪힌 방향으로 눌리면 그 옆으로 부푼다.
  float squash = clamp(a_turn.w, -0.28, 0.28), swell = 1.0 - squash * 0.5;
  vec3 along = a_axis.xyz * dot(p, a_axis.xyz), tall = a_axis.xyz * dot(n, a_axis.xyz);
  p = along * (1.0 + squash) + (p - along) * swell;
  v_normal = tall / (1.0 + squash) + (n - tall) / swell;
  v_at = a_center.xyz + p * a_center.w;
  v_place = a_place;
  v_color = a_color;
  v_near0 = a_near0;
  v_near1 = a_near1;
  v_radius = a_center.w;
  gl_Position = toClip(v_at);
}`;

export const HEART = `centroid in vec3 v_normal, v_at, v_place;
flat in vec4 v_color, v_near0, v_near1;
flat in float v_radius;
out vec4 o_color;
uniform sampler2D u_back;
uniform vec2 u_view, u_middle;
uniform float u_haze;
const float CAMERA = 900.0;
${STUDIO}
vec3 backAt(vec2 px) { return texture(u_back, vec2(px.x / u_view.x, 1.0 - px.y / u_view.y)).rgb; }
/** 옆 하트가 빛을 가린 정도 */
float hiddenBy(vec4 near, vec3 n) {
  vec3 to = near.xyz - v_at;
  float far2 = max(dot(to, to), 1.0);
  return clamp(near.w * near.w / far2, 0.0, 1.0) * max(dot(n, to / sqrt(far2)) * 0.8 + 0.2, 0.0);
}
/** 비친 빛의 길을 맞닿은 하트가 막은 정도. 떨어져 있는 하트까지 비추면 겉면에 구멍이 난 것처럼 보인다 */
float blockedBy(vec4 near, vec3 r) {
  vec3 to = near.xyz - v_at;
  float along = dot(to, r), miss = sqrt(max(dot(to, to) - along * along, 0.0));
  return smoothstep(0.0, near.w * 0.4, along) * (1.0 - smoothstep(near.w * 0.6, near.w * 1.04, miss)) * (1.0 - smoothstep(near.w * 1.15, near.w * 1.9, length(to)));
}
void main() {
  vec3 n = normalize(v_normal), v = normalize(vec3(0.0, 0.0, CAMERA) - v_at), r = reflect(-v, n);
  float nv = max(dot(n, v), 0.0), rim = pow(1.0 - nv, 5.0);
  vec2 px = u_middle + vec2(v_at.x, -v_at.y) * CAMERA / (CAMERA - v_at.z);
  // 두 볼 사이 골짜기와 옆 하트에 가린 곳은 어둡다.
  vec3 deep = v_place - vec3(0.0, 1.02, 0.0);
  float open = (1.0 - 0.55 * exp(-dot(deep, deep) * 9.0)) * (1.0 - 0.85 * hiddenBy(v_near0, n)) * (1.0 - 0.85 * hiddenBy(v_near1, n));
  float blocked = max(blockedBy(v_near0, r), blockedBy(v_near1, r));
  vec3 sharp = mix(studioAt(r, 0.0), vec3(0.5, 0.03, 0.06), blocked), hazy = mix(studioAt(r, 0.45), vec3(0.4, 0.024, 0.05), blocked);
  vec3 base = v_color.rgb, color;
  int kind = int(v_color.a + 0.5);
  float dusk = clamp(dot(n, DUSK) * 0.6 + 0.4, 0.0, 1.0);
  if (kind == 2) {
    // 장밋빛 금속
    color = (hazy * 1.5 + sharp * 0.42 + vec3(0.2, 0.1, 0.09)) * mix(base, vec3(1.0), rim) * mix(0.4, 1.0, open);
  } else if (kind == 3) {
    // 속이 비치는 젤리. 뒤의 풍경이 뒤집혀 맺히고, 빛이 모이는 아래쪽이 환하다.
    vec3 behind = backAt(px + vec2(-n.x, n.y) * v_radius * 1.15) * 1.3;
    float thick = nv * 1.35, edge = length(n.xy);
    color = behind * exp(-(1.0 - base) * thick * 1.5) + base * (0.12 + 0.18 * dusk);
    float focus = pow(clamp(dot(normalize(n.xy + 1e-4), normalize(-KEY.xy)) * 0.5 + 0.5, 0.0, 1.0), 5.0) * smoothstep(0.25, 0.75, edge) * (1.0 - smoothstep(0.8, 1.0, edge));
    color += mix(base, vec3(1.0, 0.8, 0.7), 0.45) * focus;
    color = color * mix(0.55, 1.0, open) + sharp * (0.045 + 0.95 * rim) * mix(0.4, 1.0, open);
  } else {
    // 붉은빛은 살갗처럼 속으로 스며서 그늘 쪽까지 번진다. 그늘은 잿빛이 되지 않고 색이 짙어진다.
    vec3 soak = vec3(0.7, 0.3, 0.36), wrap = clamp((dot(n, KEY) + soak) / (1.0 + soak), 0.0, 1.0);
    vec3 rich = pow(base, vec3(1.0 + 0.55 * (1.0 - wrap.g)));
    vec3 lit = rich * (wrap * wrap * 1.25 + roomAt(n) * 0.4 * open);
    lit += pow(base, vec3(0.75)) * vec3(1.0, 0.24, 0.17) * dusk * dusk * (0.16 + 0.7 * pow(1.0 - nv, 1.5)) * open;
    float coat = 0.042 + 0.958 * rim;
    if (kind == 1) {
      // 진주. 보는 각도에 따라 옅은 무지갯빛이 돈다.
      vec3 sheen = 0.5 + 0.5 * cos(6.2832 * (nv * 1.1 + vec3(0.0, 0.3, 0.6)));
      color = lit * (1.0 - coat) + sheen * vec3(0.5, 0.3, 0.32) * pow(1.0 - nv, 1.4) * nv * 1.8 * open + (hazy * 0.14 + sharp * (0.024 + 0.8 * rim)) * mix(0.35, 1.0, open);
    } else {
      color = lit * mix(0.62, 1.0, open) * (1.0 - coat) + (sharp * coat + hazy * 0.05) * mix(0.35, 1.0, open);
    }
  }
  float haze = clamp(u_haze + (20.0 - v_at.z) / 900.0, 0.0, 0.85);
  // 아주 밝은 픽셀이 테두리에 섞이면 가장자리를 다듬어도 톱니가 남아서 밝기를 막아 둔다.
  o_color = vec4(min(mix(color, backAt(px), haze), mix(1.3, 3.5, smoothstep(0.1, 0.4, nv))), 1.0);
}`;

/** 두 하트를 잇는 붉은 실 */
export const THREAD_VERTEX = `layout(location = 0) in vec3 a_at;
layout(location = 1) in vec4 a_look;
${SPACE}
out vec4 v_look;
void main() {
  v_look = a_look;
  gl_Position = toClip(a_at);
}`;
export const THREAD = `in vec4 v_look;
out vec4 o_color;
/** 두 하트에서 출발한 빛이 실을 따라 온 거리(px), 세기, 실의 길이 */
uniform vec3 u_flow;
${STUDIO}
void main() {
  // 가닥을 꼬아 놓은 결이 비스듬히 지나간다.
  float side = v_look.z, turn = v_look.w * 1.05 + side * 1.7, strand = abs(sin(turn));
  vec3 n = normalize(vec3(v_look.xy * (side + cos(turn) * 0.32), sqrt(max(1.0 - side * side, 0.02))));
  float key = clamp((dot(n, KEY) + 0.35) / 1.35, 0.0, 1.0);
  vec3 base = vec3(0.95, 0.018, 0.045);
  vec3 color = base * (key * key * 2.2 + roomAt(n) * 0.75) * (0.42 + 0.58 * strand) + vec3(1.0, 0.55, 0.5) * pow(max(dot(reflect(vec3(0.0, 0.0, -1.0), n), KEY), 0.0), 18.0) * 0.8;
  float gap = min(v_look.w, abs(u_flow.z - v_look.w)) - u_flow.x;
  color += vec3(1.0, 0.42, 0.34) * u_flow.y * (exp(-gap * gap / 60.0) * 9.0 + exp(-abs(gap) / 26.0) * 1.6);
  o_color = vec4(color, 1.0);
}`;

/** 반짝이. 십자로 뻗는 빛이 돌면서 켜졌다 꺼진다 */
export const SPARK_VERTEX = `layout(location = 0) in vec4 a_spark;
layout(location = 1) in vec3 a_way;
uniform vec2 u_view, u_middle, u_meet;
uniform float u_time, u_ratio, u_rise, u_pulse;
out vec3 v_look;
void main() {
  float tall = u_middle.y * 2.0, y = fract(a_spark.y + (u_time * 0.05 + u_rise * 1.2) * a_way.x);
  vec2 px = vec2(a_spark.x * u_view.x, (1.05 - y * 1.1) * tall);
  float light = a_spark.w * pow(max(sin(u_time * a_way.y + a_way.z * 6.283), 0.0), 6.0);
  if (a_way.x < 0.0) {
    // 두 하트가 만날 때 사방으로 튀는 것
    float angle = a_way.z * 6.283;
    px = u_meet + vec2(cos(angle), sin(angle)) * a_spark.x * min(u_view.x, tall) * (1.0 - exp(-u_pulse * 3.2)) - vec2(0.0, u_pulse * 22.0);
    light = u_pulse > 0.0 ? a_spark.w * exp(-u_pulse * 1.7) * (0.5 + 0.5 * sin(u_time * a_way.y * 5.0 + a_way.z * 40.0)) : 0.0;
  }
  v_look = vec3(light, a_way.z * 0.7 + u_time * 0.25, 0.0);
  gl_Position = light < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(px.x / u_view.x * 2.0 - 1.0, 1.0 - px.y / u_view.y * 2.0, 0.0, 1.0);
  gl_PointSize = a_spark.z * u_ratio;
}`;
export const SPARK = `in vec3 v_look;
out vec4 o_color;
void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  d = mat2(cos(v_look.y), sin(v_look.y), -sin(v_look.y), cos(v_look.y)) * d;
  float r = length(d), fade = 1.0 - smoothstep(0.5, 1.0, r);
  float ray = exp(-abs(d.x) * 26.0) * exp(-abs(d.y) * 3.2) + exp(-abs(d.y) * 26.0) * exp(-abs(d.x) * 3.2);
  o_color = vec4(vec3(1.0, 0.8, 0.72) * v_look.x * (exp(-r * r * 60.0) * 3.0 + ray) * fade, 0.0);
}`;

/** 한 방향으로 흐리기. 두 방향을 번갈아 칠하면 고르게 번진다 */
export const BLUR = `in vec2 v_uv;
out vec4 o_color;
uniform sampler2D u_image;
uniform vec2 u_way;
void main() {
  o_color = texture(u_image, v_uv) * 0.227027 + (texture(u_image, v_uv + u_way * 1.384615) + texture(u_image, v_uv - u_way * 1.384615)) * 0.316216
    + (texture(u_image, v_uv + u_way * 3.230769) + texture(u_image, v_uv - u_way * 3.230769)) * 0.07027;
}`;

export const COPY = `in vec2 v_uv;
out vec4 o_color;
uniform sampler2D u_image;
void main() { o_color = texture(u_image, v_uv); }`;
