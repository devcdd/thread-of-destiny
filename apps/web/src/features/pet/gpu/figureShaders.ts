import { SHADE_SUN, TONES } from "./figureLook";
import { COMMON, LIGHTING, shadeFragment } from "./shaders";

/** 캐릭터를 그리는 셰이더. 방과 가구(SPRITE_FRAGMENT)는 부드럽게 부풀려 비춘다. 캐릭터는 그늘을 그림에 그려 넣어서 굴곡 없이 시간대의 빛과 등불, 부위가 드리우는 그늘만 입힌다 */

const float = (v: number) => v.toFixed(3);
const between = ([from, to]: readonly [number, number], v: string) => `smoothstep(${float(from)}, ${float(to)}, ${v})`;

/** 번진 실루엣에서 그늘로 볼 경계 */
const CAST_EDGE = [0.44, 0.56] as const;

/** 구운 부위에 빛을 비춘다. 색은 알파를 곱해서 내보낸다 */
export const FIGURE_FRAGMENT = `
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
uniform float u_glow;
uniform sampler2D u_cast;
uniform vec4 u_castBox;
uniform vec2 u_castShift;
uniform vec3 u_castTint;
uniform float u_castStrength;
/** 베어 문 자리의 가운데와 반지름 */
uniform vec3 u_bites[6];
uniform int u_biteCount;
${COMMON}
${LIGHTING}

void main() {
  vec4 paint = texture(u_paint, v_uv);
  if (paint.a * u_alpha < 0.003) discard;
  vec3 albedo = toLinear(paint.rgb / paint.a);
  vec4 relief = texture(u_relief, v_reliefUv);
  mat2 turn = mat2(v_turn.xy, v_turn.zw);
  float size = sqrt(abs(determinant(turn)));
  vec2 slope = transpose(inverse(turn)) * relief.xy * size * u_puff;
  float skin = clamp(relief.z, 0.0, 1.0);

  if (u_castStrength > 0.0) {
    float soft = texture(u_cast, (v_rest - u_castShift - u_castBox.xy) / u_castBox.zw).r;
    albedo *= mix(vec3(1.0), u_castTint, ${between(CAST_EDGE, "soft")} * u_castStrength);
  }

  vec3 n = normalize(vec3(-slope, 1.0));
  float facing = dot(n, u_sunFrom);
  float sun = mix(${float(SHADE_SUN)}, 1.0, mix(${between(TONES.cloth, "facing")}, ${between(TONES.skin, "facing")}, skin));

  // 살갗은 그늘이 붉게, 천은 보랏빛으로 진다.
  vec3 shade = mix(u_shade, vec3(0.93, 0.70, 0.66) * (0.5 + 0.5 * u_shade / max(luma(u_shade), 0.001) * 0.72), skin);
  vec3 light = mix(shade, vec3(1.07, 1.05, 1.02), sun) * u_sunColor;
  light += lampsOn(n, v_at, 46.0);
  vec3 color = albedo * light;

  color += albedo * u_glow;

  float alpha = paint.a * u_alpha;
  for (int i = 0; i < u_biteCount; i++) {
    float bitten = length(v_rest - u_bites[i].xy) - u_bites[i].z;
    color *= mix(0.72, 1.0, smoothstep(0.0, 2.4, bitten));
    alpha *= smoothstep(-0.25, 0.25, bitten);
  }
  o_color = vec4(color, 1.0) * alpha;
}`;

/** 부위가 아래 부위에 드리우는 또렷한 그늘 */
export const FIGURE_SHADE_FRAGMENT = shadeFragment(...CAST_EDGE);
