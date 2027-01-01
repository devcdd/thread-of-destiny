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

/**
 * 따로 그려 둔 캐릭터의 모습대로 해를 등진 바닥에 눕는 그림자. 눕는 방향과 길이는 나무와 집의 그림자(venuePieces의 drawCast)와 같다.
 * 뛰어오르면 그림자가 발에서 떨어지고, 머리 쪽으로 갈수록 번진다
 */
export const CAST_SLANT = { skew: 0.52, flat: 0.34 };
/** 앞에 놓인 그림에 가린 정도. u_covers에는 가리는 그림의 모양이 화면 위아래를 뒤집어 담겨 있다. u_coverSize를 넘기지 않으면 가리는 것이 없다 */
export const COVERED = `
uniform sampler2D u_covers;
uniform vec2 u_coverSize;
float covered() {
  if (u_coverSize.x < 1.0) return 0.0;
  vec2 at = gl_FragCoord.xy / u_coverSize;
  // 화면보다 성기게 담은 모양이라 가장자리가 흐릿하다. 가운데를 기준으로 다시 또렷하게 자른다.
  return smoothstep(0.25, 0.65, texture(u_covers, vec2(at.x, 1.0 - at.y)).a);
}`;

export const CAST_FRAGMENT = `
in vec2 v_at;
out vec4 o_color;
uniform sampler2D u_from;
/** 장면 좌표를 u_from의 자리로 옮기는 값 */
uniform vec4 u_fromView;
uniform float u_ground;
/** 키 1마다 그림자가 옆과 아래로 뻗는 거리. 아래가 음수면 뒤로 눕는다 */
uniform vec2 u_slant;
uniform vec3 u_tint;
uniform float u_strength;
${COVERED}
float solid(vec2 p) {
  vec2 uv = (p * u_fromView.xy + u_fromView.zw) * 0.5 + 0.5;
  return uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0 ? 0.0 : texture(u_from, uv).a;
}
void main() {
  float up = (v_at.y - u_ground) / u_slant.y;
  vec2 from = vec2(v_at.x - up * u_slant.x, u_ground - up);
  float blur = 1.6 + max(up, 0.0) * 0.045;
  float sum = 0.0;
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 2.39996;
    sum += solid(from + vec2(cos(a), sin(a)) * blur * sqrt((float(i) + 0.5) / 12.0) * vec2(1.0, 1.7));
  }
  float shade = sum / 12.0 * u_strength * smoothstep(-6.0, 4.0, up) * (1.0 - 0.35 * smoothstep(0.0, 200.0, up)) * (1.0 - covered());
  o_color = vec4(u_tint * shade, shade);
}`;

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

/** 떠오르는 표시를 놓는 네모. u_spot은 가운데 x, y와, 네모의 반폭을 돌린 축이다 */
export const MARK_VERTEX = `
uniform vec4 u_view;
uniform vec4 u_spot;
out vec2 v_uv;
void main() {
  v_uv = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 side = v_uv * 2.0 - 1.0;
  vec2 at = u_spot.xy + side.x * u_spot.zw + side.y * vec2(-u_spot.w, u_spot.z);
  gl_Position = vec4(at * u_view.xy + u_view.zw, 0.0, 1.0);
}`;

/** 화면 색으로 구운 표시를 그대로 얹는다. 앞 장면을 걷어 내는 동안에는 걷힌 자리에만 보인다 */
export const MARK_FRAGMENT = `
in vec2 v_uv;
out vec4 o_color;
uniform sampler2D u_from;
uniform float u_alpha;
/** POST_FRAGMENT의 u_iris와 같은 값이다 */
uniform vec3 u_iris;
void main() {
  float shown = u_iris.z >= 0.0 ? 1.0 - smoothstep(-1.0, 1.0, length(gl_FragCoord.xy - u_iris.xy) - u_iris.z) : 1.0;
  o_color = texture(u_from, v_uv) * u_alpha * shown;
}`;

/** 그려 둔 뒤쪽 장면을 옮기면서, 매끈한 바닥에는 캐릭터를 바닥 선에서 뒤집어 흐릿하게 비춘다 */
export const BEHIND_FRAGMENT = `
in vec2 v_at;
out vec4 o_color;
uniform sampler2D u_behind;
uniform sampler2D u_layer;
uniform vec4 u_view;
/** 뒤쪽 장면을 그려 둘 때의 자리. 그 뒤에 카메라가 옆으로 움직였으면 u_view와 다르다 */
uniform vec4 u_drawnView;
/** 캐릭터가 디딘 높이. 비칠 캐릭터가 없으면 아주 큰 값이다 */
uniform float u_ground;
vec2 uvAt(vec2 p) { return (p * u_view.xy + u_view.zw) * 0.5 + 0.5; }
void main() {
  vec4 behind = texture(u_behind, (v_at * u_drawnView.xy + u_drawnView.zw) * 0.5 + 0.5);
  vec3 color = behind.rgb;
  float down = v_at.y - u_ground;
  if (down > 0.0 && down < 130.0 && behind.a < 0.995) {
    vec2 from = vec2(v_at.x, u_ground - down);
    // 발에서 멀어질수록 넓게 흩어야 옷의 각진 밑단이 네모난 얼룩으로 남지 않는다.
    float blur = 0.6 + down * 0.17;
    vec4 sum = texture(u_layer, uvAt(from)) * 0.08;
    for (int i = 0; i < 14; i++) {
      float a = float(i) * 2.39996;
      sum += texture(u_layer, uvAt(from + vec2(cos(a), sin(a) * 1.5) * blur * sqrt((float(i) + 0.5) / 14.0))) * 0.0657;
    }
    sum *= (1.0 - behind.a) * exp(-down / 24.0);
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
const float KNEE = 0.8;
vec3 eased(vec3 c) { return min(c, KNEE) + (1.0 - KNEE) * (1.0 - exp(-max(c - KNEE, 0.0) / (1.0 - KNEE))); }
void main() {
  vec2 pixel = v_uv * u_size;
  float out_ = u_iris.z >= 0.0 ? smoothstep(-1.0, 1.0, length(pixel - u_iris.xy) - u_iris.z) : 0.0;
  vec3 c = texture(u_scene, v_uv).rgb;
  // 1을 넘지 않게 더해서 하얀 등갓에 그린 무늬가 빛에 묻히지 않는다.
  c += texture(u_halo, v_uv).rgb * max(1.0 - c, 0.0) + texture(u_bloom, v_uv).rgb;
  // 밝은 데만 부드럽게 눌러서 벽지와 옷 색은 고른 그대로 보인다. 색마다 따로 누른 값만 쓰면 불빛 옆이 모두 하얘져서, 색을 지킨 값과 섞는다.
  float peak = max(c.r, max(c.g, c.b));
  c = mix(eased(c), c * eased(vec3(peak)).r / max(peak, 0.001), 0.55);
  vec2 q = v_uv - 0.5;
  c *= 1.0 - dot(q, q) * 0.16;
  c = toGamma(c);
  c = mix(c, texture(u_kept, v_uv).rgb, out_);
  // 넓은 벽의 옅은 색 변화가 띠로 끊겨 보이지 않게 아주 작은 잡티를 섞는다.
  c += (hash(pixel + fract(u_time) * 61.0) - 0.5) / 255.0;
  o_color = vec4(c, 1.0);
}`;
