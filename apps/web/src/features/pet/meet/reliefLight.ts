import type { Gpu, IProgram, ITarget, ITexture, ITwinTarget, TUniforms } from "@/features/pet/gpu/gl";
import { SPREAD_FRAGMENT } from "@/features/pet/gpu/lightShaders";
import { PATCH_VERTEX } from "@/features/pet/gpu/roomShaders";
import { COMMON } from "@/features/pet/gpu/shaders";
import type { ISheet } from "./landPainter";
import { HOOD, RING_EDGE, RINGS, SKY_SPAN, type IPool, type ISceneLight } from "./nightPainter";
import type { IStampFollower } from "./stillKiln";
import type { ISceneView } from "./venuePieces";

/**
 * GPU로 만나기의 바깥 장소를 비춘다. 장소는 canvas 2D가 그대로 그리고, 여기서는 그 위에 겹칠 빛만 만든다.
 * stillKiln이 찍은 그림을 받아 적어 굴곡과 색을 작은 두 장에 모은 다음, 불빛과 달빛을 화소마다 다시 셈한다.
 * 장소가 아니라 찍힌 그림을 보고 비춰서, 장소를 더해도 여기는 고칠 것이 없다
 */

/** 셰이더가 한 번에 세는 불빛의 수 */
const POOL_LIMIT = 24;
/** CSS 픽셀 하나에 빛을 셈하는 칸 수. 빛은 부드러워서 화면보다 성기게 셈해도 된다 */
const LIGHT_RATIO = 1.25;
/** 색을 GPU에 올릴 때 그림 한 칸의 화소 수. 선은 canvas 2D의 그림에 이미 있다 */
const PAINT_RATIO = 1.3;
/** 한 프레임에 그림을 GPU로 올리는 데 쓰는 시간 */
const UPLOAD_BUDGET_MS = 4;
/** 처음 올린 그림의 빛이 서서히 켜지는 프레임 수 */
const FADE_FRAMES = 18;
/** 이만큼(프레임) 찍히지 않은 그림은 GPU에서 내린다 */
const KEEP_FRAMES = 900;
/** 깊이를 8비트에 담을 때 나누는 값. 바닥의 아래 끝보다 크다 */
const DEEPEST = 1200;

/** 등불이 등보다 뒤에 있는 것을 비추는 거리(장면 좌표). 앞의 값까지는 그대로 비추고 뒤의 값에서 사라진다 */
const REACH_BEHIND = [60, 150] as const;

const STAMP_VERTEX = `
uniform vec4 u_box;
uniform vec4 u_linear;
uniform vec2 u_shift;
uniform vec2 u_size;
out vec2 v_uv;
void main() {
  v_uv = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 at = u_box.xy + v_uv * u_box.zw;
  at = u_linear.xy * at.x + u_linear.zw * at.y + u_shift;
  gl_Position = vec4(at / u_size * 2.0 - 1.0, 0.0, 1.0);
}`;

/** 굴곡과 깊이를 0번에, 색을 1번에 모은다. 앞에 찍힌 그림이 뒤의 것을 덮는다 */
const STAMP_FRAGMENT = `
in vec2 v_uv;
layout(location = 0) out vec4 o_bump;
layout(location = 1) out vec4 o_paint;
uniform sampler2D u_image;
uniform sampler2D u_bumps;
uniform vec4 u_linear;
/** 0이면 누워 있어서 굴곡 없이 비춘다 */
uniform float u_depth;
uniform float u_alpha;
void main() {
  vec4 paint = texture(u_image, v_uv) * u_alpha;
  if (paint.a < 0.004) discard;
  vec2 lean = texture(u_bumps, v_uv).xy * 2.0 - 1.0;
  float scale = max(0.001, sqrt(abs(u_linear.x * u_linear.w - u_linear.y * u_linear.z)));
  lean = (u_linear.xy * lean.x + u_linear.zw * lean.y) / scale;
  o_bump = vec4(clamp(lean, -1.0, 1.0) * 0.5 + 0.5, u_depth, 1.0) * paint.a;
  o_paint = paint;
}`;

/** 캐릭터 앞에 놓인 그림의 모양 */
const COVER_FRAGMENT = `
in vec2 v_uv;
out vec4 o_color;
uniform sampler2D u_image;
uniform float u_alpha;
void main() {
  o_color = vec4(0.0, 0.0, 0.0, texture(u_image, v_uv).a * u_alpha);
}`;

/** 땅. 위에서 아래로 물드는 색만 깔아 둔다 */
const SOIL_FRAGMENT = `
in vec2 v_uv;
layout(location = 0) out vec4 o_bump;
layout(location = 1) out vec4 o_paint;
uniform vec3 u_from;
uniform vec3 u_to;
void main() {
  o_bump = vec4(0.5, 0.5, 0.0, 1.0);
  o_paint = vec4(mix(u_from, u_to, v_uv.y), 1.0);
}`;

/**
 * canvas 2D가 이미 곱한 빛(was)과 굴곡까지 따진 빛(now)을 견줘서, 덮으면 now로 바뀌는 색과 불투명도를 낸다.
 * 어두워질 데는 불투명도로 누르고, 밝아질 데는 색을 더한다. canvas 2D의 곱하기와 맞추려고 화면 색 그대로 셈한다
 */
const RELIGHT_FRAGMENT = `
in vec2 v_uv;
in vec2 v_at;
out vec4 o_color;
uniform sampler2D u_bump;
uniform sampler2D u_paint;
uniform vec3 u_sky[3];
/** 자리 x, y와 반지름, 세기 */
uniform vec4 u_pools[${POOL_LIMIT}];
/** 빛이 나오는 높이, 등이 선 깊이, 굴곡을 따지는지, 위아래로 눌린 정도의 역수. 깊이를 모르면 음수다 */
uniform vec4 u_lamps[${POOL_LIMIT}];
uniform vec3 u_tints[${POOL_LIMIT}];
uniform int u_poolCount;
/** 해나 달의 자리와 앞면에 닿는 세기, 테두리에 맺히는 세기 */
uniform vec4 u_orb;
uniform vec3 u_orbColor;
/** 구름 그늘의 진하기와 시각 */
uniform vec2 u_clouds;
${COMMON}
float fall(float d) {
  return d < 0.35 ? mix(1.0, 0.62, d / 0.35) : d < 0.7 ? mix(0.62, 0.18, (d - 0.35) / 0.35) : mix(0.18, 0.0, min(1.0, (d - 0.7) / 0.3));
}
float lampFall(float d) {
  float near = max(0.0, 1.0 - d * d);
  return near * near;
}
/** 등불 하나의 밝기의 네제곱 */
float lampShare(int i, vec2 at) {
  vec2 away = (at - u_pools[i].xy) * vec2(1.0, u_lamps[i].w);
  // 기둥에 달린 등은 갓이 위를 가린다. nightPainter의 ringsOf와 같은 셈이다.
  if (u_lamps[i].y >= 0.0 && u_lamps[i].w == 1.0 && away.y < 0.0) away.y *= ${HOOD.toFixed(1)};
  float light = u_pools[i].w * lampFall(length(away) / u_pools[i].z);
  light *= light;
  return light * light;
}
/** 네제곱으로 합친 밝기를 층으로 끊은 값이 그 합의 몇 배인지. nightPainter의 ringsOf와 같은 셈이다 */
float ringRate(vec2 at) {
  float total = 0.0;
  for (int i = 0; i < u_poolCount; i++) total += u_lamps[i].z * lampShare(i, at);
  float level = sqrt(sqrt(total));
  return (${RINGS.map(({ from, light }) => `${light.toFixed(2)} * smoothstep(${(from - RING_EDGE).toFixed(3)}, ${(from + RING_EDGE).toFixed(3)}, level)`).join(" + ")}) / max(total, 1e-6);
}
/** 선 그림이 이 칸을 덮은 정도. 가장자리 칸에는 뒤에 있는 누운 그림이 섞여서 깊이가 옆 칸보다 얕게 남는다 */
float coverAt(vec2 uv, float depth) {
  const vec2 SIDES[4] = vec2[](vec2(-1.0, 0.0), vec2(1.0, 0.0), vec2(0.0, -1.0), vec2(0.0, 1.0));
  vec2 apart = 1.5 / vec2(textureSize(u_bump, 0));
  float deep = depth;
  for (int i = 0; i < 4; i++) {
    vec4 near = texture(u_bump, uv + apart * SIDES[i]);
    deep = max(deep, near.z / max(near.a, 0.01) * ${DEEPEST.toFixed(1)});
  }
  return depth < 1.0 ? 0.0 : smoothstep(0.3, 0.95, depth / deep);
}
/** 빛을 보는 면과 등진 면을 또렷하게 가른다 */
float cut(float edge, float v) {
  float soft = max(fwidth(v), 0.01);
  return smoothstep(edge - soft, edge + soft, v);
}
void main() {
  vec4 bump = texture(u_bump, v_uv);
  if (bump.a < 0.01) discard;
  vec4 paint = texture(u_paint, v_uv);
  vec2 lean = bump.xy / bump.a * 2.0 - 1.0;
  // 8비트에 담느라 생긴 자잘한 기울기는 평평한 것으로 본다.
  lean *= smoothstep(0.01, 0.08, length(lean));
  vec3 n = vec3(lean, sqrt(max(0.0, 1.0 - dot(lean, lean))));
  float depth = bump.z / bump.a * ${DEEPEST.toFixed(1)};
  float isUp = step(1.0, depth);
  float level = clamp((v_at.y - ${SKY_SPAN[0].toFixed(1)}) / ${(SKY_SPAN[1] - SKY_SPAN[0]).toFixed(1)}, 0.0, 1.0) * 2.0;
  vec3 was = level < 1.0 ? mix(u_sky[0], u_sky[1], level) : mix(u_sky[1], u_sky[2], level - 1.0);
  vec2 toOrb = normalize(u_orb.xy - v_at + vec2(0.0, -60.0));
  float facing = dot(n.xy, toOrb);
  float front = cut(0.34, facing) - cut(0.34, -facing);
  vec3 now = was * (1.0 + u_orb.z * 0.5 * front) + u_orbColor * u_orb.w * 0.5 * cut(0.62, facing);
  if (u_clouds.x > 0.0) {
    // 서 있는 것은 발이 닿은 땅과 같은 그늘에 들어간다.
    vec2 under = vec2(v_at.x, (isUp > 0.0 ? depth : v_at.y) * 2.4) / 430.0;
    float shade = smoothstep(0.575, 0.59, fbm(under - vec2(u_clouds.y * 0.045, u_clouds.y * 0.012)));
    now *= mix(vec3(1.0), vec3(0.87, 0.89, 0.94), shade * u_clouds.x);
  }
  float rate = ringRate(v_at);
  float cover = coverAt(v_uv, depth);
  for (int i = 0; i < u_poolCount; i++) {
    vec4 pool = u_pools[i];
    float near = u_lamps[i].z > 0.5 ? lampShare(i, v_at) * rate : pool.w * fall(distance(v_at, pool.xy) / pool.z);
    if (near <= 0.0) continue;
    vec3 light = u_tints[i] * near;
    was += light;
    vec4 lamp = u_lamps[i];
    bool isPlaced = lamp.y >= 0.0;
    float ahead = isPlaced ? clamp((lamp.y - depth) * 1.2, -90.0, 150.0) + 24.0 : 46.0;
    vec3 to = normalize(vec3(pool.x - v_at.x, lamp.x - v_at.y, ahead));
    float lit = mix(0.24, 0.72, cut(0.3, dot(n, to)));
    // 창문처럼 어느 깊이에 있는지 모르는 빛은 평평한 벽의 밝기를 그대로 두고 굴곡만 살린다.
    float turned = isPlaced ? mix(0.4, 1.7, lit) : clamp(1.0 + 1.5 * (lit - smoothstep(-0.35, 1.0, to.z)), 0.35, 1.8);
    // 먼 산과 마을은 누운 그림이라 화면의 높이를 깊이로 보면 등보다 한참 뒤다. 거기에는 등불이 닿지 않는다.
    float reach = isPlaced ? mix(smoothstep(${REACH_BEHIND[1].toFixed(1)}, ${REACH_BEHIND[0].toFixed(1)}, lamp.y - v_at.y), 1.0, cover) : 1.0;
    now += light * reach * mix(1.0, turned, isUp * lamp.z);
  }
  // 불빛이 겹친 자리는 canvas에서 이미 가장 밝은 값에 막혀서, 굴곡을 따진 빛도 그만큼 줄인다.
  now *= min(vec3(1.0), 1.0 / max(was, 0.02));
  was = clamp(was, 0.02, 1.0);
  // 밝은 데는 완만하게 눌러 하얗게 타지 않게 한다.
  vec3 over = max(now - 0.82, 0.0);
  now = min(now, 0.82) + 0.5 * (1.0 - exp(-over / 0.5));
  vec3 ratio = now / was;
  float keep = min(1.0, min(ratio.r, min(ratio.g, ratio.b)));
  o_color = vec4(paint.rgb * (now - was * keep), (1.0 - keep) * bump.a);
}`;

/** 셈해 둔 빛을 화면에 얹는다. 밝아진 데는 둘레로 번진다 */
const VEIL_FRAGMENT = `
in vec2 v_uv;
in vec2 v_at;
out vec4 o_color;
uniform sampler2D u_from;
uniform sampler2D u_bloom;
${COMMON}
void main() {
  vec4 from = texture(u_from, v_uv);
  vec3 more = from.rgb + texture(u_bloom, v_uv).rgb * 0.12;
  // 어두운 밤하늘에서 옅은 빛이 띠로 끊겨 보이지 않게 흩뿌린다.
  o_color = vec4(more + (hash(gl_FragCoord.xy) - 0.5) / 255.0 * step(0.002, more.r + more.g + more.b), from.a);
}`;

export const RELIEF_PROGRAMS = {
  stamp: [STAMP_FRAGMENT, STAMP_VERTEX],
  cover: [COVER_FRAGMENT, STAMP_VERTEX],
  soil: [SOIL_FRAGMENT, PATCH_VERTEX],
  relight: [RELIGHT_FRAGMENT, PATCH_VERTEX],
  veil: [VEIL_FRAGMENT, PATCH_VERTEX],
  spread: [SPREAD_FRAGMENT],
} as const;

interface IStamp {
  sheet: ISheet;
  isFlat: boolean;
  matrix: DOMMatrix;
  alpha: number;
}
interface ISoil {
  /** 땅이 시작하는 높이(canvas 화소) */
  top: number;
  soil: readonly [string, string];
}

/** 물에 비친 모습처럼 이보다 옅게 찍은 것은 비추지 않는다 */
const FAINTEST = 0.5;

/** ctx에 찍히는 그림을 순서대로 받아 적는다 */
export const createStampList = (ctx: CanvasRenderingContext2D) => {
  const list: (IStamp | ISoil)[] = [];
  const follower: IStampFollower = {
    stamp(pen, sheet, isFlat) {
      if (pen === ctx && pen.globalAlpha >= FAINTEST) list.push({ sheet, isFlat, matrix: pen.getTransform(), alpha: pen.globalAlpha });
    },
    ground(pen, top, soil) {
      const { d, f } = pen.getTransform();
      if (pen === ctx) list.push({ top: top * d + f, soil });
    },
  };
  return { list, follower };
};
export type TStampList = ReturnType<typeof createStampList>["list"];

/** 해나 달이 비추는 정도. 하늘에 있어서 그림의 뒤에서 넘어와 테두리에 맺힌다 */
export interface IOrbLight {
  x: number;
  y: number;
  color: readonly [number, number, number];
  front: number;
  rim: number;
}

/** 캐릭터 앞에 놓여 몸을 가리는 것 */
export interface ICover {
  stamps: TStampList;
  /** 굽지 않고 선과 면으로 그리는 것. 모양이 남아 있지 않아서 box만큼 따로 그려 봐야 안다 */
  sketches: ((ctx: CanvasRenderingContext2D) => void)[];
  /** 캐릭터가 화면에서 차지하는 네모 */
  box: { left: number; right: number; top: number; bottom: number };
}

export interface IReliefFrame {
  view: ISceneView;
  /** 그림 한 칸의 CSS 픽셀 수와 CSS 픽셀 하나의 canvas 화소 수 */
  zoom: number;
  ratio: number;
  /** 기기가 밀릴 때 해상도를 낮춘 정도 */
  quality: number;
  light: ISceneLight;
  orb: IOrbLight;
  clouds: { strength: number; time: number };
  stamps: TStampList;
}

interface IKept {
  image: ITexture;
  bumps: ITexture;
  isLevel: boolean;
  age: number;
  seenAt: number;
}

const hexOf = (hex: string) => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255);

/** 화면에 닿는 불빛만 센 것부터 추린다 */
export const poolUniforms = (pools: readonly IPool[], view: ISceneView): TUniforms => {
  const near = pools.filter(({ x, y, r }) => x + r > view.left && x - r < view.right && y + r > view.top && y - r < view.bottom);
  const lit = near.length > POOL_LIMIT ? [...near].sort((a, b) => b.r * b.strength - a.r * a.strength).slice(0, POOL_LIMIT) : near;
  const at = new Float32Array(POOL_LIMIT * 4);
  const lamps = new Float32Array(POOL_LIMIT * 4);
  const tints = new Float32Array(POOL_LIMIT * 3);
  for (const [i, { x, y, r, strength, tint, from, ground = -1, isSoft, flat = 1 }] of lit.entries()) {
    at.set([x, y, r, strength], i * 4);
    lamps.set([from, ground, isSoft ? 0 : 1, 1 / flat], i * 4);
    tints.set(tint.split(",").map(each => Number(each) / 255), i * 3);
  }
  return { u_pools: at, u_lamps: lamps, u_tints: tints, u_poolCount: lit.length };
};

export const createReliefLight = (gpu: Gpu, programs: Record<keyof typeof RELIEF_PROGRAMS, IProgram>) => {
  const kept = new Map<ISheet, IKept>();
  const level = gpu.values({ width: 1, height: 1, data: new Uint8Array([128, 128, 0, 255]) });
  let shapes: ITwinTarget | undefined;
  let lit: ITarget | undefined;
  let bloom: ITarget[] = [];
  let shape: ITarget | undefined;
  const sketchpad = document.createElement("canvas");
  let sketched: ITexture | undefined;
  let count = 0;

  const forget = (sheet: ISheet, { image, bumps, isLevel }: IKept) => {
    gpu.dropTexture(image);
    if (!isLevel) gpu.dropTexture(bumps);
    kept.delete(sheet);
  };

  const upload = (sheet: ISheet): IKept => {
    const { box, image, bumps } = sheet;
    const small = document.createElement("canvas");
    const shrink = Math.min(1, (PAINT_RATIO * (box.right - box.left)) / image.width);
    small.width = Math.max(1, Math.round(image.width * shrink));
    small.height = Math.max(1, Math.round(image.height * shrink));
    const ctx = small.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, small.width, small.height);
    const made: IKept = { image: gpu.picture(small), bumps: bumps ? gpu.values(bumps) : level, isLevel: !bumps, age: 0, seenAt: count };
    small.width = small.height = 0;
    kept.set(sheet, made);
    return made;
  };

  const dropTargets = () => {
    for (const target of [shapes, lit, shape, ...bloom]) gpu.dropTarget(target);
    shapes = lit = shape = undefined;
    bloom = [];
  };

  const fit = (width: number, height: number) => {
    if (shapes?.width === width && shapes.height === height) return;
    dropTargets();
    shapes = gpu.twin(width, height);
    lit = gpu.target(width, height);
    bloom = [4, 4, 8].map(shrink => gpu.target(width / shrink, height / shrink));
  };

  /** 찍은 자리를 셰이더에 넘기는 값. size는 찍을 때 쓴 canvas의 화소 수다 */
  const placeOf = ({ sheet: { box }, matrix: { a, b, c, d, e, f } }: IStamp, size: readonly number[]): TUniforms => ({
    u_box: [box.left, box.top, box.right - box.left, box.bottom - box.top],
    u_linear: [a, b, c, d],
    u_shift: [e, f],
    u_size: size,
  });

  /** sketches를 box만큼만 그려서 올린다. fine은 장면 좌표 1에 드는 화소 수다 */
  const sketchOf = ({ sketches, box }: ICover, fine: number) => {
    const [width, height] = [Math.ceil((box.right - box.left) * fine), Math.ceil((box.bottom - box.top) * fine)];
    // 크기를 다시 넣으면 그림과 펜의 상태가 함께 비워진다.
    [sketchpad.width, sketchpad.height] = [width, height];
    const pen = sketchpad.getContext("2d")!;
    pen.setTransform(fine, 0, 0, fine, -box.left * fine, -box.top * fine);
    for (const draw of sketches) {
      pen.save();
      draw(pen);
      pen.restore();
    }
    sketched = gpu.repicture(sketchpad, sketched);
    return { image: sketched, area: [box.left, box.top, width / fine, height / fine] };
  };

  return {
    /** 앞에 놓여 캐릭터를 가리는 것의 모양을 모은다. 돌려준 값을 캐릭터와 그림자를 그리는 셰이더(COVERED)에 넘긴다 */
    cover({ view, zoom, ratio }: Pick<IReliefFrame, "view" | "zoom" | "ratio">, cover: ICover | undefined): TUniforms {
      if (!cover || cover.stamps.length + cover.sketches.length === 0) return { u_covers: level, u_coverSize: [0, 0] };
      const k = zoom * ratio;
      const size = [(view.right - view.left) * k, (view.bottom - view.top) * k];
      const [width, height] = [Math.round(gpu.canvas.width / 2), Math.round(gpu.canvas.height / 2)];
      if (shape?.width !== width || shape.height !== height) {
        gpu.dropTarget(shape);
        shape = gpu.target(width, height, false);
      }
      gpu.clear(shape);
      for (const each of cover.stamps) {
        if ("soil" in each || each.sheet.image.width === 0) continue;
        gpu.draw(programs.cover, shape, { ...placeOf(each, size), u_image: (kept.get(each.sheet) ?? upload(each.sheet)).image, u_alpha: each.alpha }, { blend: "over", mesh: gpu.quad });
      }
      if (cover.sketches.length > 0) {
        const { image, area } = sketchOf(cover, k / 2);
        gpu.draw(programs.cover, shape, { u_box: area, u_linear: [k, 0, 0, k], u_shift: [-view.left * k, -view.top * k], u_size: size, u_image: image, u_alpha: 1 }, { blend: "over", mesh: gpu.quad });
      }
      return { u_covers: shape, u_coverSize: [gpu.canvas.width, gpu.canvas.height] };
    },
    /** 받아 적은 그림을 비춰 화면에 얹는다. screen은 장면 좌표를 화면으로 옮기는 값이다 */
    draw({ view, zoom, ratio, quality, light, orb, clouds, stamps }: IReliefFrame, screen: readonly number[]) {
      count += 1;
      const [width, height] = [view.right - view.left, view.bottom - view.top];
      const fine = zoom * LIGHT_RATIO * quality;
      fit(Math.round(width * fine), Math.round(height * fine));
      const size = [width * zoom * ratio, height * zoom * ratio];
      gpu.clear(shapes);
      const until = performance.now() + UPLOAD_BUDGET_MS;
      for (const each of stamps) {
        if ("soil" in each) {
          const [from, to] = each.soil.map(hexOf);
          gpu.draw(programs.soil, shapes, { u_view: [2 / size[0]!, 2 / size[1]!, -1, -1], u_area: [0, each.top, size[0]!, Math.max(0, size[1]! - each.top)], u_from: from!, u_to: to! }, { mesh: gpu.quad });
          continue;
        }
        const { sheet, isFlat, matrix, alpha } = each;
        // 장소를 떠나 버린 그림은 크기가 0이다.
        const own = kept.get(sheet) ?? (sheet.image.width > 0 && performance.now() < until ? upload(sheet) : undefined);
        if (!own) continue;
        if (own.seenAt !== count) own.age += 1;
        own.seenAt = count;
        const ground = matrix.f / (zoom * ratio) + view.top;
        gpu.draw(
          programs.stamp,
          shapes,
          {
            ...placeOf(each, size),
            u_image: own.image,
            u_bumps: own.bumps,
            u_depth: isFlat || own.isLevel ? 0 : Math.min(1, Math.max(0.01, ground / DEEPEST)),
            u_alpha: alpha * Math.min(1, own.age / FADE_FRAMES),
          },
          { blend: "over", mesh: gpu.quad },
        );
      }
      const flat = [2 / width, 2 / height, (-2 * view.left) / width - 1, (-2 * view.top) / height - 1];
      const area = [view.left, view.top, width, height];
      gpu.clear(lit);
      gpu.draw(
        programs.relight,
        lit,
        { u_view: flat, u_area: area, u_bump: shapes!, u_paint: shapes!.second, u_sky: new Float32Array(light.sky.flat()), ...poolUniforms(light.pools, view), u_orb: [orb.x, orb.y, orb.front, orb.rim], u_orbColor: orb.color, u_clouds: [clouds.strength, clouds.time] },
        { mesh: gpu.quad },
      );
      let from: ITarget = lit!;
      for (const next of bloom) {
        gpu.draw(programs.spread, next, { u_from: from, u_texel: [1.5 / from.width, 1.5 / from.height], u_gain: 1 });
        from = next;
      }
      gpu.draw(programs.veil, undefined, { u_view: screen, u_area: area, u_from: lit!, u_bloom: from }, { blend: "over", mesh: gpu.quad });
      for (const [sheet, own] of kept) if (sheet.image.width === 0 || count - own.seenAt > KEEP_FRAMES) forget(sheet, own);
    },
    /** 집에 들어가 있는 동안 GPU 메모리를 돌려준다 */
    rest() {
      for (const [sheet, own] of kept) forget(sheet, own);
      if (sketched) gpu.dropTexture(sketched);
      sketched = undefined;
      dropTargets();
    },
  };
};
