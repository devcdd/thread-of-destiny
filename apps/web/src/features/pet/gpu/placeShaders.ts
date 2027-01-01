import { COMMON, LIGHTING, SHADE_TONE } from "./shaders";

/** 방 밖의 두 장소, 산책길 하늘과 노래 무대를 화소마다 계산해 그린다 */

/** 산책길 하늘. 색과 날씨는 창밖 하늘(SKY_FRAGMENT)과 같은 값을 받고, 해는 stageArt의 PARK_SKY와 같은 자리에 둔다 */
export const PARK_SKY_FRAGMENT = `
in vec2 v_at;
out vec4 o_color;
uniform float u_time;
uniform float u_walked;
uniform float u_topY;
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
  float d = length(q - vec2(-20.0, 2.0)) - 9.6;
  d = min(d, length(q - vec2(-7.0, -5.0)) - 13.0);
  d = min(d, length(q - vec2(9.0, -3.0)) - 11.6);
  d = min(d, length(q - vec2(21.0, 2.4)) - 8.4);
  d = max(d, q.y - 8.0);
  return vec3(upTo(d), upTo(2.6 - q.y), upTo(abs(d) - 0.35 / k));
}

void main() {
  vec2 p = v_at;
  float up = clamp((222.0 - p.y) / (222.0 - min(u_topY, -20.0)), 0.0, 1.0);
  // 하늘은 다섯 겹의 색으로 끊어 칠한다. 경계는 완만하게 굽은 선이다.
  up += sin(p.x * 0.013) * 0.016;
  up = 0.1 + 0.2 * (upTo(0.16 - up) + upTo(0.34 - up) + upTo(0.54 - up) + upTo(0.76 - up));
  vec3 color = mix(u_low, u_top, up);
  // 보라와 주황 사이를 분홍으로 잇는다. 둘을 바로 섞으면 잿빛이 낀다.
  color = mix(color, vec3(0.86, 0.42, 0.4), u_golden * 0.5 * smoothstep(0.0, 0.26, up) * smoothstep(0.7, 0.26, up));
  float shown = u_weather.x;
  vec2 d = p - vec2(300.0, mix(58.0, 104.0, u_golden));
  float r = length(d);
  if (u_night < 0.5) {
    vec3 sun = mix(vec3(0.94, 0.75, 0.38), vec3(0.94, 0.56, 0.32), u_golden);
    color = mix(color, mix(color, vec3(1.0, 0.93, 0.74), 0.24), shown * upTo(r - 46.0));
    color = mix(color, mix(color, vec3(1.0, 0.93, 0.74), 0.34), shown * upTo(r - 30.0));
    color = mix(color, sun, shown * upTo(r - 19.0));
    color = mix(color, INK * INK, shown * upTo(abs(r - 19.0) - 0.35) * 0.5);
  } else {
    for (int i = 0; i < 2; i++) {
      float size = 17.0 + float(i) * 15.0;
      vec2 cell = floor(p / size);
      vec2 star = (cell + 0.2 + 0.6 * vec2(hash(cell + 3.0), hash(cell + 71.0))) * size;
      float lit = step(0.5, hash(cell + 19.0)) * (0.55 + 0.45 * sin(u_time * (1.2 + hash(cell) * 2.0) + hash(cell + 5.0) * 6.28));
      color += vec3(1.0, 0.95, 0.82) * lit * smoothstep(0.9 + float(i) * 0.7, 0.2, length(p - star)) * shown * (0.35 + 0.65 * up);
    }
    float moon = smoothstep(19.8, 18.6, r) * smoothstep(16.2, 18.2, length(d - vec2(10.6, -6.4)));
    color += vec3(0.62, 0.66, 0.9) * (upTo(r - 46.0) * 0.03 + upTo(r - 31.0) * 0.05) * shown;
    color = mix(color, vec3(0.94, 0.84, 0.6), moon * shown);
  }
  for (int i = 0; i < 9; i++) {
    float f = float(i);
    float depth = 0.55 + 0.45 * hash(vec2(f, 3.0));
    float x = mod(60.0 + f * 151.0 - u_walked * (0.05 + 0.08 * depth) - u_time * 1.4 * depth + 160.0, 760.0) - 160.0;
    vec3 cloud = cloudAt(p, vec2(x, 64.0 - 34.0 * mod(f, 5.0) * 0.8 + 46.0 * hash(vec2(f, 8.0))), (0.75 + 0.75 * depth) * (1.0 + 0.7 * smoothstep(0.6, 1.0, u_weather.y)));
    // 맑은 날에도 몇 점은 떠 있고, 흐린 날에는 넷이 더 낀다.
    float amount = (i < 5 ? 1.0 : smoothstep(0.6, 1.0, u_weather.y)) * mix(1.0, 0.42, u_night * shown);
    color = mix(color, u_cloud * mix(vec3(1.0), mix(vec3(0.8, 0.86, 0.93), vec3(0.84, 0.72, 0.8), u_golden), cloud.y), cloud.x * amount);
    color = mix(color, INK * INK, cloud.z * amount * 0.4 * (1.0 - u_night * 0.6));
  }
  o_color = vec4(color, 1.0);
}`;

/** 산책길에 내리는 비와 눈 */
export const PARK_FALL_FRAGMENT = `
in vec2 v_at;
out vec4 o_color;
uniform float u_time;
uniform float u_walked;
uniform vec4 u_weather;
uniform float u_night;
${COMMON}

float rainAt(vec2 p) {
  float sum = 0.0;
  for (int i = 0; i < 3; i++) {
    float f = float(i);
    vec2 size = vec2(8.0 + f * 7.0, 58.0 + f * 34.0);
    vec2 q = vec2(p.x + p.y * 0.14 + f * 37.0, p.y) / size;
    float col = floor(q.x);
    float y = q.y - u_time * (5.2 + hash(vec2(col, f)) * 1.6) + hash(vec2(col, f + 4.0)) * 7.0;
    float x = (fract(q.x) - 0.5 - (hash(vec2(col, f + 9.0)) - 0.5) * 0.6) * size.x;
    float t = fract(y);
    sum += step(0.42, hash(vec2(col, floor(y) + f * 50.0))) * smoothstep(0.5 + f * 0.16, 0.0, abs(x)) * smoothstep(0.5, 0.94, t) * smoothstep(1.0, 0.96, t) * (0.34 + 0.16 * f);
  }
  return sum;
}

float snowAt(vec2 p) {
  float sum = 0.0;
  for (int i = 0; i < 4; i++) {
    float f = float(i);
    float size = 25.0 + f * 15.0;
    vec2 q = vec2(p.x + u_walked * (0.3 + f * 0.24) + f * 61.0, p.y - u_time * (15.0 + f * 9.0));
    vec2 cell = floor(q / size);
    vec2 flake = (cell + 0.25 + 0.5 * vec2(hash(cell + f), hash(cell + f + 40.0))) * size;
    flake.x += sin(u_time * 0.9 + hash(cell + 7.0) * 6.28) * size * 0.16;
    float r = 0.9 + f * 0.62;
    sum += step(0.26, hash(cell + f * 9.0 + 2.0)) * smoothstep(r, r * 0.3, length(q - flake)) * (0.9 - 0.12 * f);
  }
  return sum;
}

void main() {
  float rain = u_weather.z > 0.0 ? rainAt(v_at) * u_weather.z : 0.0;
  float snow = u_weather.w > 0.0 ? snowAt(v_at) * u_weather.w : 0.0;
  float alpha = clamp(rain + snow, 0.0, 1.0);
  o_color = vec4(mix(vec3(0.86, 0.94, 1.0), vec3(0.42, 0.5, 0.78), u_night) * alpha, alpha);
}`;

/** 노래 무대. 커튼과 무대 바닥, 발밑 조명, 빛줄기까지 한 번에 그린다 */
export const HALL_FRAGMENT = `
in vec2 v_at;
out vec4 o_color;
uniform float u_time;
uniform float u_ratio;
uniform float u_topY;
/** 두 조명이 바닥을 비추는 x */
uniform vec2 u_aims;
${COMMON}
${LIGHTING}
${SHADE_TONE}
float inside(float d) { return clamp(0.5 - d * u_ratio, 0.0, 1.0); }

/** 커튼 주름. 튀어나온 데와 비스듬한 데, 파인 데를 세 톤으로 끊고 파인 자리에 잉크 선을 긋는다 */
vec3 velvet(vec3 color, float phase) {
  float ridge = sin(phase);
  float soft = max(fwidth(ridge), 0.02);
  float tone = 0.62 + 0.2 * smoothstep(-0.55 - soft, -0.55 + soft, ridge) + 0.18 * smoothstep(0.35 - soft, 0.35 + soft, ridge);
  float line = smoothstep(soft * 1.6, 0.0, 1.0 + ridge) * 0.5;
  return mix(color * tone, INK * INK * 0.5, line);
}

float beamAt(vec2 p, float from, float to) {
  float t = (p.y - u_topY) / (296.0 - u_topY);
  float half_ = mix(9.0, 72.0, t);
  float d = abs(p.x - mix(from, to, t)) / half_;
  return inside((d - 1.0) * half_) * step(t, 1.0) * 0.16;
}

void main() {
  vec2 p = v_at;
  vec3 color;
  float mirrored = p.x < 180.0 ? p.x : 360.0 - p.x;
  float spot = inside((length((p - vec2(180.0, 150.0)) / vec2(132.0, 150.0)) - 1.0) * 130.0);

  if (p.y < 238.0) {
    color = velvet(vec3(0.15, 0.115, 0.235), p.x * 0.17 + 1.2 * sin(p.x * 0.041) + 0.1 * sin(u_time * 0.6 + p.y * 0.012));
    color *= 0.8 + 0.5 * spot;
    color *= 1.0 - 0.3 * inside(230.0 - p.y);
  } else if (p.y < 358.0) {
    float dy = p.y - 238.0;
    float near = 1.0 + dy / 150.0;
    float x = 180.0 + (p.x - 180.0) / near;
    float col = floor(x / 19.0);
    float u = x - col * 19.0;
    float id = hash(vec2(col + 70.0, 4.0));
    color = mix(vec3(0.46, 0.27, 0.16), vec3(0.4, 0.23, 0.135), step(0.5, id));
    color = mix(color, INK * INK * 0.6, 0.6 * inside(min(u, 19.0 - u) * near - 0.35));
    vec2 pool = (p - vec2(dot(u_aims, vec2(0.5)), 298.0)) / vec2(118.0, 26.0);
    color *= mix(vec3(0.62, 0.57, 0.7), vec3(1.5, 1.36, 1.14), inside((length(pool) - 1.0) * 26.0));
    color *= 1.0 - 0.3 * inside(dy - 7.0);
  } else if (p.y < 374.0) {
    float t = (p.y - 358.0) / 16.0;
    color = vec3(0.56, 0.36, 0.22) * (1.0 - 0.28 * step(0.6, t));
    color = mix(color, INK * INK * 0.6, inside(min(p.y - 358.0, 374.0 - p.y) - 0.4) * 0.7);
  } else {
    float u = mod(p.x + 460.0 - 32.0, 64.0);
    float t = (p.y - 374.0) / 120.0;
    float panel = min(min(u, 64.0 - u) - 5.0, p.y - 382.0);
    color = vec3(0.26, 0.145, 0.09) * (1.0 - 0.18 * step(0.4, t));
    color = mix(color, INK * INK * 0.4, 0.7 * max(inside(abs(panel) - 0.4), inside(min(u, 64.0 - u) - 0.4)));
  }

  // 양옆 커튼. 아래로 갈수록 바람에 흔들리고 밑단에 금색 술을 두른다.
  float sway = sin(u_time * 1.1 + p.y * 0.03) * 2.4 * max(0.0, p.y / 240.0);
  float edge = 66.0 + 13.0 * smoothstep(240.0, -170.0, p.y) + 2.0 * sin(p.y * 0.05 + u_time * 0.8) + (p.x < 180.0 ? sway : -sway);
  float hem = 243.0 + 2.6 * sin(mirrored * 0.29);
  float drape = inside(mirrored - edge) * inside(p.y - hem);
  color *= 1.0 - 0.3 * inside(mirrored - edge - 9.0) * inside(p.y - hem - 4.0);
  if (drape > 0.0) {
    float phase = (mirrored - edge) * 0.29 + 0.7 * sin(p.y * 0.012 + mirrored * 0.02) + sway * 0.05;
    vec3 cloth = velvet(vec3(0.62, 0.17, 0.15), phase);
    float trim = inside(abs(p.y - hem + 6.0) - 2.6);
    cloth = mix(cloth, vec3(0.82, 0.62, 0.28) * (0.8 + 0.2 * step(0.0, sin(phase * 2.0))), trim);
    cloth = mix(cloth, INK * INK, 0.8 * max(inside(abs(mirrored - edge) - 0.4), inside(abs(p.y - hem) - 0.4)));
    color = mix(color, cloth, drape);
  }

  // 위에 드리운 물결 커튼
  float arc = fract((p.x - 32.0) / 56.0) * 2.0 - 1.0;
  float low = 18.0 + 15.0 * sqrt(max(0.0, 1.0 - arc * arc));
  color *= 1.0 - 0.3 * inside(p.y - low - 7.0);
  float valance = inside(p.y - low);
  if (valance > 0.0) {
    float fall = 1.0 - (low - p.y) / 70.0;
    vec3 cloth = velvet(vec3(0.56, 0.145, 0.13), arc * 9.0 + arc * fall * 3.0);
    cloth = mix(cloth, vec3(0.82, 0.62, 0.28), inside(abs(p.y - low + 2.4) - 1.7));
    cloth = mix(cloth, INK * INK, 0.8 * inside(abs(p.y - low) - 0.4));
    color = mix(color, cloth, valance);
  }

  color += vec3(1.0, 0.92, 0.68) * beamAt(p, 70.0, u_aims.x) * 0.34;
  color += vec3(1.0, 0.7, 0.86) * beamAt(p, 290.0, u_aims.y) * 0.32;

  // 발밑 조명
  if (p.y > 290.0) {
    vec2 q = vec2(mod(p.x + 460.0, 56.0) - 28.0, p.y - 358.0);
    float bulb = inside(length(q) - 9.0) * inside(q.y);
    color = mix(color, vec3(0.98, 0.8, 0.44), bulb);
    color += vec3(1.0, 0.68, 0.28) * (inside(length(q) - 17.0) * 0.1 + inside(length(q) - 28.0) * 0.07) * (0.9 + 0.1 * sin(u_time * 3.0 + floor((p.x + 460.0) / 56.0)));
  }
  o_color = vec4(color, 1.0);
}`;
