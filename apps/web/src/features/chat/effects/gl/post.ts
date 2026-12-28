import type { Gpu, IProgram, ITarget, TUniforms } from "./gpu";

const FRAGMENT = `in vec2 v_uv;
out vec4 o_color;
`;

// 열세 자리를 겹쳐 읽어서 절반으로 줄인다. 네 자리만 읽으면 작은 불꽃이 움직일 때 번진 빛이 깜빡인다.
const DOWN = `${FRAGMENT}
uniform sampler2D u_image;
uniform vec2 u_texel;
uniform float u_threshold;
vec4 at(float x, float y) { return texture(u_image, v_uv + vec2(x, y) * u_texel); }
float weightOf(vec4 c) { return 1.0 / (1.0 + max(c.r, max(c.g, c.b))); }
void main() {
  vec4 a = at(-2.0, 2.0), b = at(0.0, 2.0), c = at(2.0, 2.0);
  vec4 d = at(-2.0, 0.0), e = at(0.0, 0.0), f = at(2.0, 0.0);
  vec4 g = at(-2.0, -2.0), h = at(0.0, -2.0), i = at(2.0, -2.0);
  vec4 j = at(-1.0, 1.0), k = at(1.0, 1.0), l = at(-1.0, -1.0), m = at(1.0, -1.0);
  if (u_threshold < 0.0) {
    o_color = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
    return;
  }
  // 한 픽셀만 아주 밝으면 번진 빛이 네모로 튀어서, 첫 단계는 밝을수록 덜 섞는다.
  vec4 q0 = (j + k + l + m) * 0.25, q1 = (a + b + d + e) * 0.25, q2 = (b + c + e + f) * 0.25, q3 = (d + e + g + h) * 0.25, q4 = (e + f + h + i) * 0.25;
  vec4 w = vec4(weightOf(q1), weightOf(q2), weightOf(q3), weightOf(q4)) * 0.125;
  float w0 = weightOf(q0) * 0.5;
  vec4 sum = (q0 * w0 + q1 * w.x + q2 * w.y + q3 * w.z + q4 * w.w) / (w0 + w.x + w.y + w.z + w.w);
  float peak = max(sum.r, max(sum.g, sum.b));
  float knee = clamp(peak - u_threshold * 0.5, 0.0, u_threshold);
  o_color = sum * max(knee * knee / (2.0 * u_threshold + 1e-4), peak - u_threshold) / max(peak, 1e-4);
}`;

const UP = `${FRAGMENT}
uniform sampler2D u_image;
uniform vec2 u_texel;
uniform float u_weight;
vec4 at(float x, float y) { return texture(u_image, v_uv + vec2(x, y) * u_texel); }
void main() {
  o_color = u_weight * (at(0.0, 0.0) * 0.25 + (at(-1.0, 0.0) + at(1.0, 0.0) + at(0.0, -1.0) + at(0.0, 1.0)) * 0.125
    + (at(-1.0, -1.0) + at(1.0, -1.0) + at(-1.0, 1.0) + at(1.0, 1.0)) * 0.0625);
}`;

/** 빛의 양을 화면 색으로 바꾸고 채팅을 얼마나 덮을지 정하는 셰이더 조각. 값은 Post.finish가 채운다 */
export const TONE = `uniform float u_exposure, u_contrast, u_saturation, u_seed, u_shade;
uniform vec3 u_sweep;
#ifdef VIVID
// 크로노스 PBR 뉴트럴이다. 물건의 색을 그대로 지키고 아주 밝은 곳만 눌러서, 사탕처럼 선명한 재질에 쓴다.
vec3 displayAt(vec3 c) {
  float low = min(c.r, min(c.g, c.b));
  c -= low < 0.08 ? low - 6.25 * low * low : 0.04;
  float peak = max(c.r, max(c.g, c.b));
  if (peak > 0.76) {
    float next = 1.0 - 0.0576 / (peak - 0.52);
    c = mix(c * next / peak, vec3(next), 1.0 - 1.0 / (0.15 * (peak - next) + 1.0));
  }
  c = pow(max(c, 0.0), vec3(u_contrast / 2.2));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return l + u_saturation * (c - l);
}
#else
// AgX 근사식이다. 밝은 빛이 색이 뒤틀리지 않고 하얗게 타들어 간다.
vec3 displayAt(vec3 c) {
  c = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104) * c;
  c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0);
  vec3 c2 = c * c, c4 = c2 * c2;
  c = 15.5 * c4 * c2 - 40.14 * c4 * c + 31.96 * c4 - 6.868 * c2 * c + 0.4298 * c2 + 0.1191 * c - 0.00232;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = l + u_saturation * (pow(max(c, 0.0), vec3(u_contrast)) - l);
  return mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116) * c;
}
#endif
float speck(vec2 p) {
  uvec2 v = uvec2(p) * uvec2(1597334677u, 3812015801u);
  uint n = (v.x ^ v.y ^ uint(u_seed)) * 1597334677u;
  return float(n ^ (n >> 15u)) / 4294967295.0;
}
vec3 toneAt(vec3 light) {
  // 어두운 하늘이 8비트에서 띠로 갈라지지 않게 한 단계보다 작은 잡음을 섞는다.
  float grain = speck(gl_FragCoord.xy) + speck(gl_FragCoord.xy + 71.0) - 1.0;
  return clamp(clamp(displayAt(light * u_exposure), 0.0, 1.0) + grain * (1.2 / 255.0), 0.0, 1.0);
}
float coverAt(vec2 uv) {
  float along = dot(uv - 0.5, u_sweep.xy) + 0.5;
  return u_sweep.z > 0.0 ? smoothstep(0.0, 1.0, (u_shade * (1.0 + u_sweep.z) - along) / u_sweep.z) : u_shade;
}
`;

const COMPOSITE = `${FRAGMENT}
${TONE}
uniform sampler2D u_scene, u_bloom;
uniform vec2 u_size;
uniform float u_bloomAmount, u_vignette;
void main() {
  vec3 light = texture(u_scene, v_uv).rgb + texture(u_bloom, v_uv).rgb * u_bloomAmount;
  vec2 from = (v_uv - 0.5) * u_size / max(u_size.x, u_size.y);
  light *= 1.0 - u_vignette * smoothstep(0.12, 0.62, dot(from, from) * 2.4);
  float alpha = coverAt(v_uv);
  o_color = vec4(toneAt(light) * alpha, alpha);
}`;

export interface ITone {
  exposure: number;
  contrast: number;
  saturation: number;
  /** 0이면 채팅이 그대로 보이고 1이면 장면이 다 덮는다 */
  shade: number;
  /** 어느 쪽부터 덮을지의 방향(x, y)과 경계의 부드러움. 부드러움이 0이면 한꺼번에 덮는다 */
  sweep: readonly [number, number, number];
}

export interface IGrade extends ITone {
  /** 번진 빛을 얼마나 더할지와, 어느 밝기부터 번지게 할지 */
  bloom: number;
  threshold: number;
  vignette: number;
}

const LEVELS = 7;

/** 밝은 곳의 빛을 번지게 하고 화면에 나올 색으로 바꾼다 */
export class Post {
  private readonly down: IProgram;
  private readonly up: IProgram;
  private readonly composite: IProgram;
  private chain: ITarget[] = [];
  private frame = 0;

  constructor(
    private readonly gpu: Gpu,
    { isVivid = false }: { isVivid?: boolean } = {},
  ) {
    this.down = gpu.program(DOWN);
    this.up = gpu.program(UP);
    this.composite = gpu.program((isVivid ? "#define VIVID\n" : "") + COMPOSITE);
  }

  resize(width: number, height: number) {
    this.chain.forEach(target => this.gpu.drop(target));
    this.chain = [];
    for (let level = 1; level <= LEVELS && Math.min(width, height) >> level > 3; level += 1) this.chain.push(this.gpu.target(width >> level, height >> level));
  }

  /** 번진 빛의 단계별 그림. 0이 가장 선명하다 */
  get blurs(): readonly ITarget[] {
    return this.chain;
  }

  /** 단계를 차례로 줄인다. 이 다음에 gather를 불러야 번진 빛이 된다 */
  spread(scene: ITarget, threshold: number) {
    let from = scene;
    this.chain.forEach((target, level) => {
      this.gpu.draw(this.down, target, { u_image: from, u_texel: [1 / from.width, 1 / from.height], u_threshold: level === 0 ? threshold : -1 });
      from = target;
    });
  }

  /** 작은 단계부터 거꾸로 더해 올려서 넓게 번진 빛을 만든다 */
  gather(): ITarget {
    for (let level = this.chain.length - 1; level > 0; level -= 1) {
      const from = this.chain[level]!;
      this.gpu.draw(this.up, this.chain[level - 1], { u_image: from, u_texel: [1 / from.width, 1 / from.height], u_weight: 0.86 }, { blend: "add" });
    }
    return this.chain[0]!;
  }

  /** TONE이 받는 값 */
  finish({ exposure, contrast, saturation, shade, sweep }: ITone): TUniforms {
    this.frame = (this.frame + 1) % 1024;
    return { u_exposure: exposure, u_contrast: contrast, u_saturation: saturation, u_shade: shade, u_sweep: sweep, u_seed: this.frame * 7919 };
  }

  render(scene: ITarget, grade: IGrade) {
    this.spread(scene, grade.threshold);
    this.gpu.draw(this.composite, undefined, { ...this.finish(grade), u_scene: scene, u_bloom: this.gather(), u_size: [scene.width, scene.height], u_bloomAmount: grade.bloom, u_vignette: grade.vignette });
  }
}
