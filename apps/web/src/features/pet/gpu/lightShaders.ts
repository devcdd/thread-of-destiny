import { COMMON, LIGHTING } from "./shaders";

/** 그림자와 불빛, 여러 장을 합치고 화면에 내보내는 셰이더 */

/** 타원으로 번지는 얼룩. 그림자는 아래 색에 곱하고 불빛은 더한다 */
export const SPOT_FRAGMENT = `
in vec2 v_uv;
out vec4 o_color;
uniform vec3 u_tint;
uniform float u_strength;
/** 1이면 그림자, 0이면 불빛 */
uniform float u_isShadow;
void main() {
  float r = length(v_uv * 2.0 - 1.0);
  float k = pow(max(1.0 - r, 0.0), 2.0) * (1.0 + 1.6 * r);
  o_color = u_isShadow > 0.5 ? vec4(mix(vec3(1.0), u_tint, k * u_strength), 1.0) : vec4(u_tint * k * u_strength, 0.0);
}`;

/** 따로 그려 둔 한 장을 같은 자리에 얹는다. 네모는 PATCH_VERTEX로 정한다 */
export const LAYER_FRAGMENT = `
in vec2 v_at;
out vec4 o_color;
uniform sampler2D u_layer;
uniform vec4 u_view;
void main() { o_color = texture(u_layer, (v_at * u_view.xy + u_view.zw) * 0.5 + 0.5); }`;

/** canvas에 칠한 그림을 네모에 맞춰 얹는다. 장면은 선형 색이라 바꿔서 얹고, 밤에는 가로등 둘레만 제 색으로 밝힌다 */
export const PAINTED_FRAGMENT = `
in vec2 v_at;
in vec2 v_uv;
out vec4 o_color;
uniform sampler2D u_from;
uniform vec3 u_tint;
${COMMON}
${LIGHTING}
void main() {
  vec4 paint = texture(u_from, v_uv);
  if (paint.a <= 0.0) discard;
  o_color = vec4(toLinear(paint.rgb / paint.a) * (u_tint + lampsOn(vec3(0.0, 0.0, 1.0), v_at, 40.0)) * paint.a, paint.a);
}`;

/** 그려 둔 뒤쪽 장면을 옮기면서, 매끈한 바닥에는 캐릭터를 바닥 선에서 뒤집어 흐릿하게 비춘다 */
export const BEHIND_FRAGMENT = `
in vec2 v_at;
out vec4 o_color;
uniform sampler2D u_behind;
uniform sampler2D u_layer;
uniform vec4 u_view;
/** 캐릭터가 디딘 높이. 비칠 캐릭터가 없으면 아주 큰 값이다 */
uniform float u_ground;
vec2 uvAt(vec2 p) { return (p * u_view.xy + u_view.zw) * 0.5 + 0.5; }
void main() {
  vec4 behind = texture(u_behind, uvAt(v_at));
  vec3 color = behind.rgb;
  float down = v_at.y - u_ground;
  if (down > 0.0 && down < 130.0 && behind.a < 0.995) {
    vec2 from = vec2(v_at.x, u_ground - down);
    float blur = 0.5 + down * 0.05;
    vec4 sum = texture(u_layer, uvAt(from)) * 0.28;
    for (int i = 0; i < 6; i++) {
      float a = float(i) * 1.0472;
      sum += texture(u_layer, uvAt(from + vec2(cos(a), sin(a) * 1.6) * blur)) * 0.12;
    }
    sum *= (1.0 - behind.a) * exp(-down / 38.0);
    color = color * (1.0 - sum.a) + sum.rgb;
  }
  o_color = vec4(color, 1.0);
}`;

/** 1을 넘는 빛만 남기면서 네 점의 평균으로 줄인다 */
export const BRIGHT_FRAGMENT = `
in vec2 v_uv;
out vec4 o_color;
uniform sampler2D u_from;
uniform vec2 u_texel;
uniform float u_threshold;
void main() {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 side = vec2(i & 1, i >> 1) * 2.0 - 1.0;
    vec3 c = min(texture(u_from, v_uv + side * u_texel).rgb, vec3(6.0));
    float over = max(max(c.r, max(c.g, c.b)) - u_threshold, 0.0);
    sum += c * (over / (over + 0.6));
  }
  o_color = vec4(sum * 0.25, 1.0);
}`;

/** 반으로 줄이거나 두 배로 늘리면서 번지게 한다 */
export const SPREAD_FRAGMENT = `
in vec2 v_uv;
out vec4 o_color;
uniform sampler2D u_from;
uniform vec2 u_texel;
uniform float u_gain;
void main() {
  vec3 sum = texture(u_from, v_uv).rgb * 4.0;
  for (int i = 0; i < 4; i++) {
    vec2 side = vec2(i & 1, i >> 1) * 2.0 - 1.0;
    sum += texture(u_from, v_uv + side * u_texel * 1.4).rgb * 2.0;
    sum += texture(u_from, v_uv + (i < 2 ? vec2(side.x, 0.0) : vec2(0.0, side.x)) * u_texel * 2.0).rgb;
  }
  o_color = vec4(sum / 16.0 * u_gain, 1.0);
}`;

export const POST_FRAGMENT = `
in vec2 v_uv;
out vec4 o_color;
uniform sampler2D u_scene;
uniform sampler2D u_bloom;
/** 조명 둘레에 번지는 빛 */
uniform sampler2D u_halo;
uniform sampler2D u_kept;
uniform vec2 u_size;
/** 앞 장면을 걷어 내는 동그라미의 가운데와 반지름(화소). 반지름이 음수면 걷을 것이 없다 */
uniform vec3 u_iris;
uniform float u_time;
${COMMON}
void main() {
  vec2 pixel = v_uv * u_size;
  float out_ = u_iris.z >= 0.0 ? smoothstep(-1.0, 1.0, length(pixel - u_iris.xy) - u_iris.z) : 0.0;
  vec3 c = texture(u_scene, v_uv).rgb;
  // 1을 넘지 않게 더해서 하얀 등갓에 그린 무늬가 빛에 묻히지 않는다.
  c += texture(u_halo, v_uv).rgb * max(1.0 - c, 0.0) + texture(u_bloom, v_uv).rgb;
  // 밝은 데만 부드럽게 눌러서 벽지와 옷 색은 고른 그대로 보인다.
  const float KNEE = 0.8;
  c = min(c, KNEE) + (1.0 - KNEE) * (1.0 - exp(-max(c - KNEE, 0.0) / (1.0 - KNEE)));
  vec2 q = v_uv - 0.5;
  c *= 1.0 - dot(q, q) * 0.16;
  c = toGamma(c);
  c = mix(c, texture(u_kept, v_uv).rgb, out_);
  // 넓은 벽의 옅은 색 변화가 띠로 끊겨 보이지 않게 아주 작은 잡티를 섞는다.
  c += (hash(pixel + fract(u_time) * 61.0) - 0.5) / 255.0;
  o_color = vec4(c, 1.0);
}`;
