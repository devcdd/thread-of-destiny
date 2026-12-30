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

/** 구운 그림에 빛을 비춘다. 색은 알파를 곱해서 내보낸다 */
export const SPRITE_FRAGMENT = `
in vec2 v_uv;
in vec2 v_reliefUv;
in vec2 v_rest;
in vec2 v_at;
in vec4 v_turn;
out vec4 o_color;
uniform sampler2D u_paint;
uniform sampler2D u_relief;
uniform float u_alpha;
uniform float u_puff;
uniform float u_gloss;
uniform float u_shine;
uniform float u_glow;
uniform sampler2D u_cast;
uniform vec4 u_castBox;
uniform vec2 u_castShift;
uniform vec3 u_castTint;
uniform float u_castStrength;
uniform int u_fabric;
/** 멀리 있는 것에 섞는 하늘색과 섞는 정도 */
uniform vec4 u_haze;
/** 베어 문 자리의 가운데와 반지름 */
uniform vec3 u_bites[6];
uniform int u_biteCount;
${COMMON}
${LIGHTING}

/** 뜨개코 하나의 높이. 위로 벌어진 V자 두 가닥이다 */
float stitchAt(vec2 p) {
  float x = abs(fract(p.x) - 0.5);
  float leg = 1.0 - pow((x - 0.25) / 0.25, 2.0);
  return max(leg, 0.0) * sin(3.14159 * fract(p.y + x * 1.2));
}

/** 옷감의 결. xy는 기울기에, z는 색 밝기에 더한다. 화면에서 너무 잘아지는 결은 얼룩으로 보여서 흐려지게 한다 */
vec3 fabricAt(vec2 p) {
  float pixel = length(fwidth(p));
  if (u_fabric == 1) {
    vec2 size = vec2(3.0, 2.3);
    vec2 q = p / size;
    float h = stitchAt(q);
    vec2 d = vec2(stitchAt(q + vec2(0.06, 0.0)) - h, stitchAt(q + vec2(0.0, 0.08)) - h) / vec2(0.06, 0.08);
    return vec3(d * vec2(0.17, 0.12), (h - 0.55) * 0.2) * smoothstep(1.5, 0.6, pixel);
  }
  if (u_fabric == 2) {
    float twill = sin((p.x * 0.8 + p.y) * 5.0);
    float thread = noise(vec2(p.x * 2.6 + p.y * 1.2, p.y * 0.8));
    float wash = noise(p * vec2(0.16, 0.07) + 3.0) - 0.45;
    return vec3(vec2(0.05, 0.06) * twill * smoothstep(0.9, 0.35, pixel), (thread - 0.5) * 0.16 * smoothstep(1.4, 0.5, pixel) + wash * 0.3);
  }
  if (u_fabric == 4) {
    // 봉제 인형과 플리스의 짧은 털. 잘게 서 있어서 결보다는 보송한 얼룩으로 보인다.
    vec2 a = p * vec2(2.1, 1.7), b = p * vec2(4.3, 3.6) + 9.0;
    float tuft = noise(a), hairs = noise(b);
    vec2 d = vec2(noise(a + vec2(0.5, 0.0)) - tuft, noise(a + vec2(0.0, 0.5)) - tuft) * 0.62 * smoothstep(1.5, 0.5, pixel);
    d += vec2(noise(b + vec2(0.5, 0.0)) - hairs, noise(b + vec2(0.0, 0.5)) - hairs) * 0.4 * smoothstep(0.8, 0.25, pixel);
    return vec3(d, (tuft - 0.5) * 0.13 + (hairs - 0.5) * 0.1 * smoothstep(0.8, 0.25, pixel) + (noise(p * 0.22) - 0.5) * 0.1);
  }
  if (u_fabric == 5) {
    // 러그의 긴 털. 바닥에 누워 있어서 가로보다 세로 결이 짧게 보인다.
    float clump = noise(p * vec2(0.11, 0.19) + 4.0);
    vec2 q = p + (vec2(clump, noise(p * vec2(0.11, 0.19) + 21.0)) - 0.5) * vec2(4.0, 2.0);
    vec2 a = q * vec2(1.9, 0.95), b = q * vec2(4.0, 1.9) + 9.0;
    float pile = noise(a), hairs = noise(b);
    vec2 d = vec2(noise(a + vec2(0.5, 0.0)) - pile, noise(a + vec2(0.0, 0.5)) - pile) * vec2(0.72, 0.5) * smoothstep(1.5, 0.5, pixel);
    d.x += (noise(b + vec2(0.5, 0.0)) - hairs) * 0.42 * smoothstep(0.8, 0.25, pixel);
    return vec3(d, (pile - 0.5) * 0.17 + (hairs - 0.5) * 0.13 * smoothstep(0.8, 0.25, pixel) + (clump - 0.5) * 0.2);
  }
  float fine = noise(p * 2.4);
  return vec3((vec2(noise(p * 2.4 + vec2(0.5, 0.0)), noise(p * 2.4 + vec2(0.0, 0.5))) - fine) * 0.16 * smoothstep(1.3, 0.4, pixel), 0.0);
}

/** 정수리에서 흘러내리는 결. x는 몇 번째 가닥인지, y는 정수리에서 잰 길이다 */
vec2 strandOf(vec2 p) {
  vec2 d = p - vec2(100.0, 18.0);
  float spread = 14.0 + 48.0 * smoothstep(-6.0, 74.0, d.y);
  return vec2(d.x / spread, length(vec2(d.x * 0.72, d.y)));
}

void main() {
  vec4 paint = texture(u_paint, v_uv);
  if (paint.a * u_alpha < 0.003) discard;
  vec3 albedo = toLinear(paint.rgb / paint.a);
  vec4 relief = texture(u_relief, v_reliefUv);
  mat2 turn = mat2(v_turn.xy, v_turn.zw);
  float size = sqrt(abs(determinant(turn)));
  vec2 slope = transpose(inverse(turn)) * relief.xy * size * u_puff;
  float skin = clamp(relief.z, 0.0, 1.0);
  float hair = clamp(relief.w, 0.0, 1.0);

  float ring = 0.0;
  if (hair > 0.01) {
    vec2 strand = strandOf(v_rest);
    float broad = noise(vec2(strand.x * 6.0 + 40.0, strand.y * 0.022));
    float fine = noise(vec2(strand.x * 22.0 + 90.0, strand.y * 0.03));
    // 머리카락은 가닥이 뭉친 덩어리로 갈라진다. 덩어리마다 가운데가 볼록하고 사이에 골이 진다.
    float lock = strand.x * 4.6 + (noise(vec2(strand.x * 2.1 + 9.0, strand.y * 0.018)) - 0.5) * 1.1 + 0.5;
    float place = fract(lock);
    float own = noise(vec2(floor(lock) * 3.7 + 20.0, 0.5));
    float parted = smoothstep(16.0, 62.0, strand.y);
    float crease = smoothstep(0.13, 0.0, min(place, 1.0 - place)) * parted;
    albedo *= mix(1.0, (0.88 + 0.14 * broad + 0.1 * fine) * (0.92 + 0.16 * own) * (1.0 - 0.3 * crease), hair);
    albedo *= mix(1.0, mix(0.9, 1.22, smoothstep(10.0, 150.0, strand.y)), hair);
    slope.x += hair * ((0.5 - place) * 0.7 * parted + (broad - 0.5) * 0.24 + (fine - 0.5) * 0.2);
    // 머리를 두르는 윤기 띠. 덩어리마다 높이가 다르고 끝으로 갈수록 가늘어져서 톱니처럼 맺힌다.
    float bow = 1.0 - pow(2.0 * place - 1.0, 2.0);
    float middle = strand.y - 37.0 - (own - 0.5) * 7.0 - (1.0 - bow) * 5.0 + strand.x * strand.x * 6.0;
    float reach = 1.2 + (4.4 + 2.6 * own) * bow;
    float crown = smoothstep(1.0, 0.2, abs(middle) / reach) * smoothstep(1.12, 0.68, abs(strand.x + 0.06)) * (0.72 + 0.4 * fine);
    float sheen = exp(-pow((strand.y - 36.0) / 17.0, 2.0)) * 0.16;
    float tips = exp(-pow((strand.y - 122.0 - (own - 0.5) * 22.0) / 12.0, 2.0)) * 0.26 * bow;
    ring = hair * (crown * 0.95 + sheen + tips) * u_shine;
  }

  float cloth = (1.0 - skin) * (1.0 - hair);
  if (u_fabric >= 0 && cloth > 0.01) {
    vec3 grain = fabricAt(v_rest);
    slope += grain.xy * cloth;
    albedo *= 1.0 + grain.z * cloth;
  }

  if (u_castStrength > 0.0) {
    float soft = texture(u_cast, (v_rest - u_castShift - u_castBox.xy) / u_castBox.zw).r;
    albedo *= mix(vec3(1.0), u_castTint, smoothstep(0.1, 0.92, soft) * u_castStrength);
  }

  vec3 n = normalize(vec3(-slope, 1.0));
  float sun = sunOn(n);
  float edge = 1.0 - n.z;

  // 살갗은 그늘이 붉게, 천은 보랏빛으로 진다.
  vec3 shade = mix(u_shade, vec3(0.93, 0.70, 0.66) * (0.5 + 0.5 * u_shade / max(luma(u_shade), 0.001) * 0.72), skin);
  vec3 light = mix(shade, vec3(1.07, 1.05, 1.02), sun) * u_sunColor;
  light += lampsOn(n, v_at, 46.0);
  vec3 color = albedo * light;

  // 천과 살갗의 보송한 가장자리
  color += albedo * u_sunColor * edge * edge * mix(0.42, 0.20, skin) * (1.0 - hair * 0.7);
  // 뒤에서 넘어온 빛이 오른쪽 위 테두리에 맺힌다.
  float rim = smoothstep(0.34, 0.9, edge) * smoothstep(0.1, 0.9, dot(n.xy, vec2(u_sunFrom.x > 0.0 ? -0.82 : 0.82, -0.57)));
  color += (albedo * 0.7 + 0.05) * vec3(1.0, 0.88, 0.84) * u_sunColor * rim * 0.55;

  vec3 halfway = normalize(u_sunFrom + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(n, halfway), 0.0), 42.0);
  float shiny = u_fabric == 3 ? cloth : 0.0;
  color += u_sunColor * spec * (u_gloss + skin * 0.05 + shiny * 0.3);
  // 가죽과 나일론은 창문이 비친 것처럼 넓은 빛이 한 줄 더 맺힌다.
  color += (albedo * 0.6 + 0.12) * u_sunColor * shiny * smoothstep(0.86, 0.97, dot(n, normalize(vec3(-0.5, -0.36, 0.78)))) * 0.55;
  color += (albedo * 1.35 + vec3(0.19, 0.16, 0.13)) * u_sunColor * ring;
  color += albedo * u_glow;
  color = mix(color, u_haze.rgb, u_haze.a);

  float alpha = paint.a * u_alpha;
  for (int i = 0; i < u_biteCount; i++) {
    float bitten = length(v_rest - u_bites[i].xy) - u_bites[i].z;
    color *= mix(0.72, 1.0, smoothstep(0.0, 2.4, bitten));
    alpha *= smoothstep(-0.25, 0.25, bitten);
  }
  o_color = vec4(color, 1.0) * alpha;
}`;

/** 부위가 아래 부위에 드리우는 그늘. 아래 색에 곱한다 */
export const SHADE_FRAGMENT = `
in vec2 v_uv;
out vec4 o_color;
uniform sampler2D u_soft;
uniform vec3 u_tint;
uniform float u_strength;
void main() {
  float dark = smoothstep(0.12, 0.95, texture(u_soft, v_uv).r) * u_strength;
  o_color = vec4(mix(vec3(1.0), u_tint, dark), 1.0);
}`;
