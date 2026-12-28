const COMMON = `in vec2 v_uv;
out vec4 o_color;
uniform vec2 u_view;
uniform vec2 u_center;
uniform float u_focal;
uniform vec3 u_lightDir;
uniform vec3 u_zenith, u_middle, u_low, u_glow;
vec2 pixelAt() { return vec2(v_uv.x, 1.0 - v_uv.y) * u_view; }
vec3 rayAt(vec2 px) { return normalize(vec3(px.x - u_center.x, u_center.y - px.y, u_focal)); }
/** 해나 달 쪽 지평선이 가장 밝고 위로 갈수록 짙어지는 하늘 */
vec3 skyAt(vec3 dir) {
  float up = max(dir.y, 0.0);
  float toward = max(dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(u_lightDir.x, 0.0, u_lightDir.z))), 0.0);
  vec3 color = mix(u_low, u_middle, smoothstep(0.0, 0.2, up));
  color = mix(color, u_zenith, smoothstep(0.12, 0.62, up));
  float close = max(dot(dir, u_lightDir), 0.0);
  color += u_glow * (pow(close, 6.0) * 0.22 + pow(close, 40.0) * 0.4 + pow(close, 420.0) * 0.8);
  color += u_glow * exp(-up * 16.0) * pow(toward, 5.0) * 0.35;
  return color;
}
`;

/** 구름 윗면의 높이를 미리 구워 두는 자리. x는 -48~48km, z는 0~72km다 */
export const TOPS = `in vec2 v_uv;
out vec4 o_color;
uniform sampler3D u_noise;
const int PEAKS = 10;
// 봉우리 자리(x, z), 반지름, 높이. 달이 뜨는 가운데를 비우고 양옆을 높여서 구도를 잡는다.
const vec4 PEAK[PEAKS] = vec4[PEAKS](
  vec4(-3.6, 8.4, 1.8, 1.7), vec4(3.5, 9.6, 1.9, 2.1), vec4(-7.0, 15.5, 3.1, 4.3), vec4(0.6, 17.5, 2.7, 1.9), vec4(7.4, 17.0, 3.3, 5.0),
  vec4(-15.0, 24.0, 5.0, 6.2), vec4(-2.6, 30.0, 4.4, 3.6), vec4(17.0, 28.0, 5.5, 7.4), vec4(6.0, 40.0, 5.6, 5.0), vec4(-26.0, 36.0, 7.0, 7.6));
void main() {
  vec2 at = vec2(v_uv.x * 96.0 - 48.0, v_uv.y * 72.0);
  float roll = texture(u_noise, vec3(at.x * 0.05, 0.4, at.y * 0.05)).r;
  float rise = 0.0;
  for (int i = 0; i < PEAKS; i++) {
    vec2 d = (at - PEAK[i].xy) / PEAK[i].z;
    rise = max(rise, PEAK[i].w * exp(-dot(d, d) * 1.7));
  }
  o_color = vec4(-1.2 + roll * 0.46 + rise * (0.42 + roll * 0.75), mix(0.42, 1.0, clamp(rise, 0.0, 1.0)), 0.0, 1.0);
}`;

// 색은 입히지 않고 받은 빛, 하늘이 트인 정도, 거리, 통과한 빛만 담는다. 여러 프레임에 나눠 그려도 해가 뜨며 바뀌는 색이 늦게 따라오지 않는다.
export const CLOUDS = `${COMMON}
uniform sampler3D u_noise;
uniform sampler2D u_tops;
uniform float u_time, u_frame, u_pixel;
uniform vec2 u_offset, u_size;
const int STEPS = 84;
const float NEAR = 1.2, FAR = 70.0, TOP = 6.4;
float phase(float c, float g) { float k = 1.0 + g * g - 2.0 * g * c; return (1.0 - g * g) / (k * sqrt(k)) * 0.0796; }
float sharp(float scale, float t) { return max(0.0, log2(scale * 64.0 * t * u_pixel)); }
/** 구름이 얼마나 짙은지. 음수면 구름 밖이고, 표면까지 남은 거리의 어림값이다 */
float densityAt(vec3 p, float t, int detail) {
  vec3 q = p + vec3(u_time * 0.035, 0.0, -u_time * 0.012);
  vec2 top = textureLod(u_tops, vec2(q.x / 96.0 + 0.5, q.z / 72.0), 0.0).xy;
  float depth = top.x - p.y, swell = top.y;
  if (depth < -swell * 0.75) return depth + swell * 0.55;
  vec4 n = textureLod(u_noise, q * vec3(0.17, 0.2, 0.17), sharp(0.17, t));
  float d = depth + (n.g * 0.62 + n.b * 0.26 + n.a * 0.12 - 0.62) * swell * 1.9;
  if (detail > 0 && d < 0.32) {
    float edge = 1.0 - smoothstep(0.0, 0.32, d);
    vec4 h = textureLod(u_noise, q * 0.83 + 0.37, sharp(0.83, t));
    d -= (1.0 - (h.g * 0.58 + h.b * 0.28 + h.a * 0.14)) * 0.42 * edge;
    if (detail > 1 && d > -0.06 && t < 10.0) {
      vec4 f = textureLod(u_noise, q * 3.1 + 0.71, sharp(3.1, t));
      d -= (1.0 - (f.g * 0.6 + f.b * 0.4)) * 0.13 * edge * (1.0 - smoothstep(2.0, 10.0, t));
    }
  }
  return d;
}
void main() {
  // 여덟 프레임에 걸쳐 한 칸씩 옮겨 그려서 여덟 배 촘촘한 그림을 채운다.
  vec2 px = (gl_FragCoord.xy + u_offset) / u_size * u_view;
  vec3 dir = rayAt(vec2(px.x, u_view.y - px.y));
  float far = dir.y > 0.0 ? min(FAR, TOP / dir.y) : FAR;
  o_color = vec4(0.0, 0.0, 0.0, 1.0);
  if (far <= NEAR) return;
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + u_frame * 0.61803399);
  float t = NEAR, last = NEAR, c = dot(dir, u_lightDir);
  vec3 phases = vec3(mix(phase(c, 0.86), phase(c, -0.2), 0.25), mix(phase(c, 0.55), phase(c, -0.12), 0.3), mix(phase(c, 0.3), phase(c, -0.06), 0.35)) * vec3(12.0, 6.0, 3.12);
  float through = 1.0, lit = 0.0;
  bool isIn = false;
  for (int i = 0; i < STEPS; i++) {
    if (t > far || through < 0.015) break;
    vec3 p = dir * t;
    float d = densityAt(p, t, 2);
    float fine = 0.008 + t * 0.0085;
    if (d <= 0.0) {
      // 표면까지 남은 만큼 건너뛰어서 빈 하늘에 걸음을 쓰지 않는다.
      last = t;
      t += max(fine, -d * 0.8 + t * 0.008);
      isIn = false;
      continue;
    }
    if (!isIn) {
      // 구름에 막 들어섰으면 앞걸음과의 사이에서 표면을 찾는다. 걸음을 무작위로 흔들면 멀리 있는 구름이 점묘처럼 자글거린다.
      isIn = true;
      float from = last, to = t;
      for (int k = 0; k < 4; k++) {
        float middle = (from + to) * 0.5;
        if (densityAt(dir * middle, middle, 2) > 0.0) to = middle; else from = middle;
      }
      t = to + fine * (0.25 + 0.3 * grain);
      p = dir * t;
      d = max(densityAt(p, t, 2), 0.004);
    }
    float soft = 0.012 + 0.0125 * t;
    // 앞의 구름에 거의 가린 자리는 빛을 새로 재지 않고 앞걸음의 값을 쓴다.
    if (through > 0.16) {
      float s = 0.012 + 0.007 * t, step = s * 1.4;
      float shadow = clamp(densityAt(p + u_lightDir * s, t, 2) / soft, 0.0, 1.0) * step;
      for (int k = 0; k < 3; k++) {
        step = step * 2.1 + 0.04;
        s += step * 0.8;
        shadow += clamp(densityAt(p + u_lightDir * s, t + s * 5.0, k < 1 ? 1 : 0) * 6.0, 0.0, 1.0) * step;
      }
      lit = dot(exp(-shadow * vec3(16.0, 5.0, 1.5)), phases);
    }
    float hold = exp(-min(d / soft, 1.0) * 0.95);
    float part = through * (1.0 - hold);
    o_color.rgb += vec3(lit, 0.25 + 0.75 * exp(-d * 5.0), t) * part;
    through *= hold;
    t += fine;
  }
  o_color.a = through;
}`;

/** 이번 프레임에 새로 그린 칸만 앞의 그림과 섞는다. 키보드가 오르내려 구도가 바뀌면 앞의 그림을 새 구도에 맞춰 옮겨 읽는다 */
export const CLOUD_MERGE = `in vec2 v_uv;
out vec4 o_color;
uniform sampler2D u_fresh, u_before;
uniform vec2 u_cell, u_offset;
uniform vec4 u_from;
uniform float u_keep;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy), cell = ivec2(u_cell);
  vec2 uv = v_uv * u_from.xy + u_from.zw;
  bool isMoving = u_from != vec4(1.0, 1.0, 0.0, 0.0);
  bool isNew = u_keep < 0.0 || uv.y < 0.0 || uv.y > 1.0;
  o_color = isNew ? texture(u_fresh, v_uv) : isMoving ? texture(u_before, uv) : texelFetch(u_before, at, 0);
  if (at % cell == ivec2(u_offset)) o_color = mix(texelFetch(u_fresh, at / cell, 0), o_color, isNew ? 0.0 : u_keep);
}`;

/** 하늘과 은하수, 높이 뜬 얇은 구름. 결이 부드러워서 절반 크기로 그린다. 알파에는 얇은 구름을 통과한 빛을 담는다 */
export const SKY = `${COMMON}
uniform sampler3D u_noise;
uniform float u_time, u_orbRadius, u_milky;
uniform vec2 u_orb;
uniform vec3 u_veil;
void main() {
  vec2 px = pixelAt();
  vec3 dir = rayAt(px);
  // 지평선 아래는 지평선 색으로 채운다. 먼 구름이 이 색에 묻힌다.
  dir = normalize(vec3(dir.x, max(dir.y, 0.004), dir.z));
  vec3 color = skyAt(dir);
#ifdef MOON
  // 은하수. 비스듬한 띠 안에서 별 먼지와 어두운 먼지 띠가 갈라진다.
  float across = dot(dir, normalize(vec3(0.8, -0.5, 0.34))) - 0.12;
  vec3 q = dir * 0.9 + vec3(0.13, 0.4, 0.71);
  float dust = texture(u_noise, q).r * 0.42 + texture(u_noise, q * 2.7 + 0.2).r * 0.28 + texture(u_noise, q * 6.3 + 0.5).r * 0.18 + texture(u_noise, q * 13.0).r * 0.12;
  float rift = texture(u_noise, q * 1.7 + 0.31).r * 0.6 + texture(u_noise, q * 4.4 + 0.7).r * 0.4;
  float band = exp(-across * across * 26.0), core = exp(-across * across * 120.0);
  vec3 light = mix(vec3(0.36, 0.46, 0.82), vec3(0.92, 0.72, 0.78), core) * band * (0.25 + 1.5 * smoothstep(0.2, 0.52, dust));
  color += light * (1.0 - 0.82 * core * smoothstep(0.26, 0.46, rift)) * u_milky;
#endif
  float wisp = 0.0;
  if (dir.y > 0.02) {
    vec2 at = dir.xz / (dir.y + 0.2) * 0.2 + vec2(u_time * 0.0075 + 0.12, 0.05);
    vec2 warp = texture(u_noise, vec3(at * 1.3, 0.2)).rg - 0.5;
    float sheet = texture(u_noise, vec3(at * vec2(0.9, 2.2) + warp * 0.18, 0.62)).r;
    vec2 fine = at * vec2(3.2, 8.5) + warp * 0.9;
    float strand = texture(u_noise, vec3(fine, 0.15)).r * 0.6 + texture(u_noise, vec3(fine * 2.3, 0.85)).g * 0.4;
    wisp = smoothstep(0.24, 0.5, sheet) * smoothstep(0.16, 0.62, strand) * smoothstep(0.02, 0.2, dir.y);
    float close = max(dot(dir, u_lightDir), 0.0);
#ifdef MOON
    // 달 바로 둘레에는 푸르고 붉은 테가 옅게 낀다.
    float away = length(px - u_orb) / u_orbRadius;
    vec3 corona = mix(vec3(1.0), mix(vec3(0.8, 0.94, 1.2), vec3(1.1, 0.97, 0.88), smoothstep(1.1, 1.8, away)), smoothstep(0.98, 1.25, away) * (1.0 - smoothstep(1.7, 2.6, away)));
    vec3 lit = u_veil * (0.02 + pow(close, 12.0) * 0.12 + pow(close, 80.0) * 0.75) * corona;
#else
    vec3 lit = u_veil * (0.3 + pow(close, 8.0) * 0.7);
#endif
    color = color * (1.0 - wisp * 0.72) + lit * wisp;
  }
  o_color = vec4(color, 1.0 - wisp * 0.72);
}`;

/** 하늘에 해나 달을 놓고 구름과 눈부심을 얹는다. 전체 크기로 그리는 것은 여기에 모은다 */
export const COMPOSE = `${COMMON}
uniform sampler2D u_sky, u_clouds, u_glare;
uniform vec2 u_orb, u_size;
uniform float u_orbRadius, u_front;
uniform vec3 u_orbLight, u_light, u_ambientHigh, u_ambientLow;
#ifdef MOON
uniform sampler2D u_moonColor, u_moonSlope;
uniform vec2 u_turn;
uniform vec3 u_orbSun;
vec3 moonAt(vec2 d) {
  // 북쪽이 위인 지도를 떠오르는 달처럼 기울인다.
  d = vec2(d.x * u_turn.x + d.y * u_turn.y, d.y * u_turn.x - d.x * u_turn.y);
  vec3 n = vec3(d, sqrt(max(0.0, 1.0 - dot(d, d))));
  vec2 uv = vec2(d.x, -d.y) * 0.5 + 0.5;
  vec3 albedo = pow(texture(u_moonColor, uv).rgb, vec3(2.2));
  vec2 slope = (vec2(texture(u_moonSlope, vec2(uv.x * 0.5, uv.y)).r, texture(u_moonSlope, vec2(uv.x * 0.5 + 0.5, uv.y)).r) - 0.5) * 0.7;
  vec3 bumped = normalize(n + vec3(slope, 0.0) * 1.7);
  float sun = max(dot(bumped, u_orbSun), 0.0) * smoothstep(-0.02, 0.14, dot(n, u_orbSun));
  float lit = sun * (1.5 / (0.35 + sun + max(bumped.z, 0.05)) * 0.6 + 0.4);
  // 밝은 고원과 어두운 바다의 차이를 눈으로 보던 만큼 벌린다.
  albedo = mix(vec3(dot(albedo, vec3(0.3, 0.6, 0.1))), albedo, 1.25);
  return pow(albedo, vec3(1.55)) * lit * u_orbLight + albedo * vec3(0.004, 0.006, 0.011);
}
#endif
/** 낮은 해상도의 구름을 캣멀롬 곡선으로 늘린다. 이중선형으로 늘리면 마름모꼴 각이 보이고 결이 뭉개진다 */
vec4 cloudAt() {
  vec2 at = v_uv * u_size, base = floor(at - 0.5) + 0.5, f = at - base;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2, p0 = (base - 1.0) / u_size, p3 = (base + 2.0) / u_size, p12 = (base + w2 / w12) / u_size;
  vec4 sum = texture(u_clouds, vec2(p12.x, p0.y)) * w12.x * w0.y + texture(u_clouds, vec2(p0.x, p12.y)) * w0.x * w12.y
    + texture(u_clouds, p12) * w12.x * w12.y + texture(u_clouds, vec2(p3.x, p12.y)) * w3.x * w12.y + texture(u_clouds, vec2(p12.x, p3.y)) * w12.x * w3.y;
  return max(sum / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y), 0.0);
}
void main() {
  vec2 px = pixelAt();
  vec4 sky = texture(u_sky, v_uv), cloud = cloudAt();
  vec3 color = sky.rgb;
  vec2 d = vec2(px.x - u_orb.x, u_orb.y - px.y) / u_orbRadius;
#ifdef MOON
  float r = length(d), edge = fwidth(r) + 1e-5;
  float disc = 1.0 - smoothstep(1.0 - edge * 1.4, 1.0 + edge * 0.4, r);
  if (disc > 0.0) color += moonAt(d) * disc * sky.a;
#else
  color += u_orbLight * exp(-dot(d, d) * 1.4) * sky.a;
#endif
  // 두꺼운 구름 뒤로 해가 비쳐 보이지 않게 남은 몇 퍼센트를 잘라 낸다.
  color *= clamp((cloud.a - 0.03) / 0.97, 0.0, 1.0);
  float weight = 1.0 - min(cloud.a, 1.0);
  if (weight > 0.004) {
    float t = cloud.b / weight;
    float open = clamp((rayAt(px).y * t + 1.25) / 1.9, 0.0, 1.0);
    vec3 lit = (u_light * cloud.r + mix(u_ambientLow, u_ambientHigh, open) * cloud.g) * mix(u_front, 1.0, smoothstep(1.5, 15.0, t));
    color += mix(lit, sky.rgb * weight, 1.0 - exp(-pow(t * 0.027, 1.5)));
  }
#ifndef MOON
  color += texture(u_glare, v_uv).rgb;
#endif
  o_color = vec4(color, 1.0);
}`;

/** 해 둘레의 밝은 하늘만 남긴다. 구름에 가린 만큼 어두워서, 바깥으로 문지르면 구름 사이로 빛줄기가 뻗는다 */
export const SHAFT_MASK = `in vec2 v_uv;
out vec4 o_color;
uniform sampler2D u_clouds;
uniform vec2 u_view, u_orb;
uniform float u_reach;
void main() {
  vec2 d = (vec2(v_uv.x, 1.0 - v_uv.y) * u_view - u_orb) / u_reach;
  float open = smoothstep(0.2, 0.95, texture(u_clouds, v_uv).a);
  o_color = vec4(vec3(open * exp(-dot(d, d) * 2.6)), 1.0);
}`;
const SMEAR = `uniform sampler2D u_image;
uniform vec2 u_view, u_orb;
uniform float u_length;
vec3 smear(vec2 uv) {
  vec2 step = (vec2(u_orb.x / u_view.x, 1.0 - u_orb.y / u_view.y) - uv) * u_length / 12.0;
  vec3 sum = vec3(0.0);
  float weight = 1.0, total = 0.0;
  for (int i = 0; i < 12; i++) {
    sum += texture(u_image, uv + step * float(i)).rgb * weight;
    total += weight;
    weight *= 0.94;
  }
  return sum / total;
}
`;
export const SHAFT = `in vec2 v_uv;
out vec4 o_color;
${SMEAR}
void main() { o_color = vec4(smear(v_uv), 1.0); }`;

/** 빛줄기를 한 번 더 고르고 해 둘레의 눈부심을 더한다. 거리에 따라 빠르게 옅어져서 해의 테두리가 보이지 않는다 */
export const GLARE = `in vec2 v_uv;
out vec4 o_color;
${SMEAR}
uniform sampler2D u_clouds;
uniform vec3 u_shaftLight, u_flare;
uniform float u_orbRadius, u_time;
void main() {
  float seen = 0.0;
  for (int i = 0; i < 9; i++) {
    vec2 at = (u_orb + vec2(float(i % 3) - 1.0, float(i / 3) - 1.0) * u_orbRadius * 0.6) / u_view;
    seen += texture(u_clouds, vec2(at.x, 1.0 - at.y)).a / 9.0;
  }
  vec2 d = (vec2(v_uv.x, 1.0 - v_uv.y) * u_view - u_orb) / u_orbRadius;
  float r = length(d), angle = atan(d.y, d.x);
  float spike = pow(abs(cos(angle * 3.0 + 0.5)), 60.0) + pow(abs(cos(angle * 5.0 + 1.3 + u_time * 0.02)), 110.0) * 0.6 + pow(abs(cos(angle * 8.0 - 0.7 - u_time * 0.03)), 160.0) * 0.35;
  float burn = 20.0 / (0.5 + pow(r, 2.05)) + spike * 1.7 * exp(-r * 0.2) + 0.2 * exp(-r * 0.09);
  o_color = vec4(smear(v_uv) * u_shaftLight + u_flare * seen * burn, 1.0);
}`;

export const STAR_VERTEX = `layout(location = 0) in vec4 a_star;
layout(location = 1) in vec3 a_look;
uniform vec2 u_view, u_orb;
uniform float u_ratio, u_time, u_orbRadius, u_amount;
out vec4 v_color;
void main() {
  vec2 at = a_star.xy + vec2(-0.0016, 0.0009) * u_time;
  vec2 px = at * u_view;
  float twinkle = 1.0 + a_look.y * sin(u_time * a_look.z + a_look.x * 40.0) * sin(u_time * a_look.z * 0.63 + a_look.x * 17.0);
  float away = length(px - u_orb) / u_orbRadius;
  float light = a_star.z * twinkle * u_amount * smoothstep(1.02, 1.05, away) * mix(0.25, 1.0, smoothstep(1.0, 3.6, away));
  vec3 tint = mix(vec3(0.62, 0.78, 1.25), vec3(1.2, 0.92, 0.66), a_look.x);
  v_color = vec4(tint * light, a_star.w);
  gl_Position = vec4(at.x * 2.0 - 1.0, 1.0 - at.y * 2.0, 0.0, 1.0);
  gl_PointSize = a_star.w * u_ratio * 7.0;
}`;
// 구름에 가렸는지는 여기서 본다. 꼭짓점에서 방금 그린 텍스처를 읽으면 GPU가 앞 그림이 끝날 때까지 멈춘다.
export const STAR = `in vec4 v_color;
out vec4 o_color;
uniform sampler2D u_clouds, u_sky;
uniform vec2 u_pixels;
void main() {
  vec2 uv = gl_FragCoord.xy / u_pixels;
  float through = smoothstep(0.35, 1.0, texture(u_clouds, uv).a) * texture(u_sky, uv).a;
  vec2 d = (gl_PointCoord - 0.5) * 7.0;
  float r2 = dot(d, d);
  float glow = exp(-r2 * 4.2) + 0.028 / (0.35 + r2) * (1.0 - smoothstep(2.0, 12.0, r2));
  o_color = vec4(v_color.rgb * glow * through, 0.0);
}`;

/** 별똥별. 꼬리 쪽으로 가늘어지는 띠 하나를 꼭짓점 번호로 만든다 */
export const METEOR_VERTEX = `uniform vec2 u_view;
uniform vec4 u_path;
uniform float u_width;
out vec2 v_at;
void main() {
  v_at = vec2(float(gl_VertexID >> 1), float(gl_VertexID & 1) * 2.0 - 1.0);
  vec2 along = u_path.zw - u_path.xy;
  vec2 side = normalize(vec2(-along.y, along.x)) * u_width;
  vec2 px = mix(u_path.xy - normalize(along) * u_width, u_path.zw, v_at.x) + side * v_at.y;
  gl_Position = vec4(px.x / u_view.x * 2.0 - 1.0, 1.0 - px.y / u_view.y * 2.0, 0.0, 1.0);
}`;
export const METEOR = `in vec2 v_at;
out vec4 o_color;
uniform float u_light;
uniform float u_length;
void main() {
  // 머리는 둥글게 타오르고 꼬리는 실처럼 가늘어진다.
  float along = v_at.x * u_length, side = v_at.y;
  float line = exp(-side * side * mix(110.0, 420.0, v_at.x)) * pow(1.0 - v_at.x, 2.2) * smoothstep(0.0, 0.5, along - 0.6);
  float head = exp(-(side * side + (along - 1.0) * (along - 1.0)) * 26.0) * 1.6 + 0.05 / (0.12 + side * side + (along - 1.0) * (along - 1.0)) * (1.0 - smoothstep(0.2, 1.0, abs(side))) * smoothstep(0.0, 0.8, along) * (1.0 - smoothstep(1.2, 2.0, along));
  o_color = vec4((mix(vec3(0.9, 1.0, 1.12), vec3(0.42, 0.62, 1.2), v_at.x) * line + vec3(1.0, 1.04, 1.1) * head) * u_light, 0.0);
}`;
/** 새. 몸통에서 양쪽으로 뻗는 띠를 그리고 날갯짓은 꼭짓점에서 접는다 */
export const BIRD_VERTEX = `layout(location = 0) in vec4 a_bird;
layout(location = 1) in vec2 a_beat;
uniform vec2 u_view;
uniform float u_time, u_unit;
void main() {
  float at = float(gl_VertexID >> 1), rim = float(gl_VertexID & 1) * 2.0 - 1.0;
  float side = (at - 3.0) / 3.0, span = abs(side);
  // 몇 번 치고 미끄러지기를 되풀이한다.
  float glide = smoothstep(-0.2, 0.5, sin(u_time * 0.9 + a_beat.x * 6.283));
  float beat = sin(u_time * a_beat.y + a_beat.x * 6.283) * glide;
  float lift = (span * 0.55 - span * span * 0.42) * (0.7 + 1.5 * beat) - 0.12 * beat;
  float bend = -0.16 * span * span;
  float thick = mix(0.085, 0.0, span * span) + (span < 0.05 ? 0.05 : 0.0);
  vec2 local = vec2(side * (1.0 - 0.14 * abs(beat)), -lift - rim * thick - bend);
  vec2 px = a_bird.xy * u_view + vec2(u_time * a_bird.w, -u_time * a_bird.w * 0.16) + local * a_bird.z * u_unit;
  gl_Position = vec4(px.x / u_view.x * 2.0 - 1.0, 1.0 - px.y / u_view.y * 2.0, 0.0, 1.0);
}`;
export const BIRD = `out vec4 o_color;
uniform vec4 u_color;
void main() { o_color = vec4(u_color.rgb * u_color.a, u_color.a); }`;

/** 햇살에 반짝이는 알갱이. 해에서 멀어지면 보이지 않는다 */
export const MOTE_VERTEX = `layout(location = 0) in vec4 a_mote;
layout(location = 1) in vec3 a_way;
uniform vec2 u_view, u_orb;
uniform float u_ratio, u_time;
out float v_light;
void main() {
  vec2 at = vec2(a_mote.x + sin(u_time * 0.5 + a_way.z * 6.283) * 0.03, fract(a_mote.y - u_time * a_way.x));
  float near = exp(-length(at * u_view - u_orb) / u_view.x * 2.2);
  v_light = a_mote.w * near * (0.5 + 0.5 * sin(u_time * a_way.y + a_way.z * 6.283)) * smoothstep(0.0, 0.12, at.y) * (1.0 - smoothstep(0.86, 1.0, at.y));
  gl_Position = vec4(at.x * 2.0 - 1.0, 1.0 - at.y * 2.0, 0.0, 1.0);
  gl_PointSize = a_mote.z * u_ratio;
}`;
export const MOTE = `in float v_light;
out vec4 o_color;
uniform vec3 u_light;
void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  o_color = vec4(u_light * v_light * exp(-dot(d, d) * 4.0) * (1.0 - smoothstep(0.7, 1.0, length(d))), 0.0);
}`;
