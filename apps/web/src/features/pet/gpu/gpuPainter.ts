import type { TActor } from "@/features/pet/actor";
import { GLASS } from "@/features/pet/components/Scenery";
import { CURTAINS, FLOORS, WALLS, type IHome, type TFloorMaterial } from "@/features/pet/home";
import type { IInk } from "@/features/pet/ink";
import { castsShadow, type IPainter, type IStageExtra, type IStageFrame, type IStagePlaced, type IView } from "@/features/pet/painter";
import { settledOf, type TSettled } from "@/features/pet/meet/groundPainter";
import { bakePark, PARK_AREAS, PARK_LAMPS, PARK_TILE, releaseSheets, type TParkLayer, type TParkSheets } from "@/features/pet/parkPainter";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { toStage } from "@/features/pet/rig";
import { markInks } from "@/features/pet/stageMarks";
import { BEHIND, CLOCKS, MOTIONS, WALL_HEARTS, type IItem, type TLayer } from "@/features/pet/stageRoom";
import { ART_HEIGHT, CENTER_X } from "@/features/pet/stageView";
import { bakeInks } from "./bake";
import { createFigurePainter } from "./figure";
import { FIGURE_FRAGMENT, FIGURE_SHADE_FRAGMENT } from "./figureShaders";
import { Gpu, type IProgram, type ITarget, type ITexture, type TUniforms } from "./gl";
import { HALL_LIGHT, lampsIn, lampUniforms, parkLamp, parkLight, roomLight, skyUniforms, type ILamp } from "./light";
import { BEHIND_FRAGMENT, BRIGHT_FRAGMENT, CAST_FRAGMENT, CAST_SLANT, LAYER_FRAGMENT, PAINTED_FRAGMENT, POST_FRAGMENT, SPOT_FRAGMENT, SPREAD_FRAGMENT } from "./lightShaders";
import { Pen } from "./pen";
import { createPace, QUALITIES } from "./pace";
import { HALL_FRAGMENT, PARK_FALL_FRAGMENT, PARK_SKY_FRAGMENT } from "./placeShaders";
import { BED, CHAIR_INKS, furnitureInks, HAND_INKS, handInks, lookOf, type ILook } from "./props";
import { CURTAIN_ROD, curtainInks, WINDOW_FRAME } from "./windowInks";
import { AIR_FRAGMENT, PATCH_VERTEX, PLACE_VERTEX, ROOM_FRAGMENT, SKY_FRAGMENT } from "./roomShaders";
import { SHADE_FRAGMENT, SPRITE_FRAGMENT, SPRITE_VERTEX } from "./shaders";
import { bendSprite, createKiln, createSprite, createSpriteCache, drawSprite, type ISprite } from "./sprite";
import { linearOf } from "./tint";

/**
 * 연인 키우기를 WebGL2로 그린다. 손그림에서 색과 부푼 굴곡을 구워 두고, 매 프레임 창과 조명에서 오는 빛을 비춘다.
 * 움직임은 petStage가 계산한 것을 그대로 써서 canvas 2D로 그릴 때와 똑같이 움직인다
 */

const PATTERN_IDS: Record<IHome["pattern"], number> = { none: 0, dots: 1, stripes: 2, hearts: 3, check: 4 };
/** 가로줄이 놓이는 깊이는 Scenery의 FLOOR_ROWS와 같다. 셰이더 배열 길이에 맞춰 뒤를 채운다 */
const FLOOR_LOOKS: Record<TFloorMaterial, { id: number; gloss: number; rows: readonly number[] }> = {
  plank: { id: 0, gloss: 0.85, rows: [16, 36, 61, 92, 134, 186, 248, 320] },
  tile: { id: 1, gloss: 1, rows: [14, 32, 55, 84, 118, 160, 210, 268] },
  sheet: { id: 2, gloss: 0.7, rows: [44, 128, 236, 366, 520, 700, 900, 1100] },
  carpet: { id: 3, gloss: 0, rows: [14, 34, 58, 86, 116, 150, 188, 230] },
};
/** 창 유리를 덮는 네모 */
const GLASS_AREA = [28, 58, 108, 98] as const;
const SHADOW = [0.34, 0.23, 0.4] as const;
const CAST_TINT = linearOf("#262c54");
const PROP_LIMIT = 100;
/** 물건은 캐릭터보다 바깥선을 가늘게 둘러서 캐릭터가 먼저 눈에 띄게 한다 */
const PROP_LINE = 1.15;
/** 번지는 빛을 만들 때 반씩 줄여 가는 단계 수 */
const BLOOM_STEPS = 4;
/** 뒤쪽 장면을 다시 그리는 간격(초). 비와 눈, 벽의 하트는 움직임이 커서 더 자주 그린다 */
const BEHIND_SECONDS = 0.06;
const BEHIND_SECONDS_LIVELY = 0.03;
/** 비칠 캐릭터가 없을 때의 바닥 높이 */
const NO_GROUND = 1e5;

/** 빛줄기가 지나는 네모 */
const BEAM_AREA = [20, 50, 250, 290] as const;
/** 이은 자리의 굴곡과 그늘이 이어지게 타일 양옆에서 더 굽는 폭 */

interface IDrawOptions {
  alpha?: number;
  gloss?: number;
  fabric?: number;
  glow?: number;
  /** 아래 그림에 드리우는 그늘. 옮길 거리와 진하기다 */
  cast?: readonly [dx: number, dy: number, strength: number];
}

/** 맑은 밤 산책길에 떠다니는 반딧불이 */
const FIREFLIES = 9;
const FIREFLY = [0.72, 1, 0.34] as const;

const styleOf = ({ wall, pattern, floor }: IHome) => ({ wall, pattern, floor });
type TStyle = ReturnType<typeof styleOf>;

const styleUniforms = ({ wall, pattern, floor }: TStyle): TUniforms => {
  const { color, line, material } = FLOORS[floor];
  const { id, gloss, rows } = FLOOR_LOOKS[material];
  return { u_wall: linearOf(WALLS[wall].color), u_floor: linearOf(color), u_line: linearOf(line), u_pattern: PATTERN_IDS[pattern], u_material: id, u_rows: rows, u_gloss: gloss };
};

export interface IGpuPainterOptions<TMore extends string> {
  /** 그림을 굽는 배율. 비우면 크게 보기까지 견디는 배율이다 */
  ratio?: number;
  /** 같은 canvas에 더 쓸 셰이더. fragment, vertex 순서다 */
  programs?: Record<TMore, readonly [fragment: string, vertex?: string]>;
}

export interface IGpuPainter<TMore extends string = never> extends IPainter {
  /** 같은 canvas에 방이 아닌 것을 그릴 때 쓰는 연장. 만나기가 바깥 장소의 캐릭터를 그릴 때 쓴다 */
  kit: {
    gpu: Gpu;
    programs: Record<TMore | "sprite" | "shade", IProgram>;
    kiln: ReturnType<typeof createKiln>;
    figures: ReturnType<typeof createFigurePainter>;
    /** 프레임을 그리기 전에 부른다. 그릴 수 없으면 false다 */
    begin: () => boolean;
    /** 프레임을 다 그린 뒤에 부른다 */
    end: () => void;
    /** 화면보다 낮춰 그리는 정도. canvas의 화소 수에 이미 곱해져 있다 */
    quality: () => number;
    /** 방을 그리느라 잡아 둔 장을 돌려준다. 다음에 방을 그릴 때 다시 만든다 */
    rest: () => void;
  };
}

/** 셰이더를 다 만들 때까지 기다린다. 쓸 수 없는 기기면 던진다. onLost는 그리다가 GPU를 잃었을 때 부른다 */
export const createGpuPainter = async <TMore extends string = never>(canvas: HTMLCanvasElement, onLost: () => void, options: IGpuPainterOptions<TMore> = {}): Promise<IGpuPainter<TMore>> => {
  const gpu = new Gpu(canvas);
  const more = Object.fromEntries(Object.entries<readonly [string, string?]>(options.programs ?? {}).map(([name, [fragment, vertex]]) => [name, gpu.program(fragment, vertex)])) as Record<TMore, IProgram>;
  const programs = {
    sprite: gpu.program(SPRITE_FRAGMENT, SPRITE_VERTEX),
    shade: gpu.program(SHADE_FRAGMENT, SPRITE_VERTEX),
    figure: gpu.program(FIGURE_FRAGMENT, SPRITE_VERTEX),
    figureShade: gpu.program(FIGURE_SHADE_FRAGMENT, SPRITE_VERTEX),
    room: gpu.program(ROOM_FRAGMENT, PLACE_VERTEX),
    sky: gpu.program(SKY_FRAGMENT, PATCH_VERTEX),
    air: gpu.program(AIR_FRAGMENT, PATCH_VERTEX),
    park: gpu.program(PARK_SKY_FRAGMENT, PLACE_VERTEX),
    parkFall: gpu.program(PARK_FALL_FRAGMENT, PLACE_VERTEX),
    hall: gpu.program(HALL_FRAGMENT, PLACE_VERTEX),
    spot: gpu.program(SPOT_FRAGMENT, PATCH_VERTEX),
    layer: gpu.program(LAYER_FRAGMENT, PATCH_VERTEX),
    cast: gpu.program(CAST_FRAGMENT, PATCH_VERTEX),
    behind: gpu.program(BEHIND_FRAGMENT, PLACE_VERTEX),
    painted: gpu.program(PAINTED_FRAGMENT, PATCH_VERTEX),
    bright: gpu.program(BRIGHT_FRAGMENT),
    spread: gpu.program(SPREAD_FRAGMENT),
    post: gpu.program(POST_FRAGMENT),
  };
  try {
    await gpu.ready();
  } catch (reason) {
    gpu.dispose();
    throw reason;
  }
  canvas.addEventListener("webglcontextlost", onLost);

  // 화면을 당겨도 다시 굽지 않게 크게 보기까지 견디는 배율로 한 번만 굽는다.
  const ratio = options.ratio ?? Math.min(4.8, Math.max(2, (window.devicePixelRatio || 1) * 1.6));
  const kiln = createKiln();
  const figures = createFigurePainter(gpu, programs, kiln, ratio);
  const props = createSpriteCache(gpu, kiln, PROP_LIMIT);

  const glass = (() => {
    const [left, top, width, height] = GLASS_AREA;
    const image = document.createElement("canvas");
    image.width = width * 4;
    image.height = height * 4;
    const ctx = image.getContext("2d")!;
    ctx.scale(4, 4);
    ctx.translate(-left, -top);
    ctx.fill(new Path2D(GLASS));
    return gpu.picture(image);
  })();

  /** 화면에 맞춘 크기와 지금 그리는 해상도 단계 */
  const full = { width: 0, height: 0 };
  let quality = 0;
  let scene: ITarget | undefined;
  /** 지금 그리는 장. 뒤쪽 장면을 따로 그리는 동안만 scene이 아니다 */
  let canvasTarget: ITarget | undefined;
  /** 캐릭터 뒤의 벽과 가구 */
  let behind: ITarget | undefined;
  let behindKey = "";
  let behindAt = 0;
  /** 뒤쪽 장면을 그릴 때 카메라가 있던 자리와 그때의 u_view */
  let behindX = 0;
  let behindView: number[] = [];
  /** 앞 프레임에 빠뜨린 그림 없이 다 그렸는지 */
  let isComplete = false;
  /** 조명 둘레에 번지는 빛. 흐릿해서 작게 그려도 된다 */
  let halo: ITarget | undefined;
  let bloom: ITarget[] = [];
  /** 캐릭터마다 따로 그려 두는 장. 부위끼리 드리우는 그늘이 방에는 묻지 않게 한다 */
  let layers: ITarget[] = [];
  let kept: ITarget | undefined;
  let style: TStyle | undefined;
  let oldStyle: TStyle | undefined;

  let frame!: IStageFrame;
  let view!: IView;
  let place: TUniforms = {};
  let light: TUniforms = {};
  const pen = new Pen();

  /** 그림 한 칸이 지금 그리는 해상도에서 차지하는 화소 수 */
  const pixelRatio = () => view.ratio * QUALITIES[quality]!;

  const dropTargets = () => {
    for (const target of [scene, behind, halo, kept, ...bloom, ...layers]) gpu.dropTarget(target);
    scene = behind = halo = kept = undefined;
    bloom = [];
    layers = [];
    behindKey = "";
  };

  /** canvas를 지금 해상도 단계에 맞춘다. 장은 다음에 그릴 때 그 크기로 다시 만든다 */
  const fit = () => {
    dropTargets();
    canvas.width = Math.round(full.width * QUALITIES[quality]!);
    canvas.height = Math.round(full.height * QUALITIES[quality]!);
  };

  /** 뒤쪽 장면을 화면보다 양옆으로 넓게 그려 두는 화소 수. 카메라가 이만큼 움직일 때까지는 다시 그리지 않고 밀어서 쓴다 */
  const spareOf = ({ isRoaming }: IStageFrame) => (isRoaming ? Math.round(canvas.width * 0.03) : 0);

  const makeTargets = (spare: number) => {
    const { width, height } = canvas;
    scene = gpu.target(width, height);
    behind = gpu.target(width + spare * 2, height);
    halo = gpu.target(width / 6, height / 6);
    bloom = Array.from({ length: BLOOM_STEPS }, (_, i) => gpu.target(width / 2 ** (i + 2), height / 2 ** (i + 2)));
  };

  const layerAt = (index: number) => (layers[index] ??= gpu.target(canvas.width, canvas.height, false));

  const pace = createPace(gpu, () => {
    if (quality === QUALITIES.length - 1) return;
    quality += 1;
    fit();
  });

  const begin = (isCovered = false) => {
    if (full.width === 0 || gpu.gl.isContextLost()) return false;
    pace.check();
    kiln.refill(isCovered);
    return true;
  };

  const end = () => {
    pace.mark();
    figures.sweep();
    props.sweep();
  };

  const spriteOf = (key: string, inks: () => IInk[], look: ILook, bakeRatio = ratio) =>
    props.get(key, () => createSprite(gpu, bakeInks(inks(), { ratio: bakeRatio, roundness: look.roundness, line: PROP_LINE, hasSeams: true }), Infinity));

  /** 지금 pen이 놓인 자리에 구운 그림을 그린다. 아직 못 구웠으면 건너뛴다 */
  const stamp = (sprite: ISprite | undefined, { alpha = 1, gloss = 0.05, fabric = -1, glow = 0, cast }: IDrawOptions = {}, warp = pen.warp) => {
    if (!sprite) return;
    bendSprite(sprite, warp);
    if (cast) {
      const [dx, dy, strength] = cast;
      drawSprite(gpu, programs.shade, canvasTarget, sprite, { ...place, u_shift: [dx, dy], u_tint: SHADOW, u_strength: strength * alpha }, "shade");
    }
    drawSprite(gpu, programs.sprite, canvasTarget, sprite, {
      ...place,
      ...light,
      u_alpha: alpha * pen.globalAlpha,
      u_gloss: gloss,
      u_glow: glow,
      u_fabric: fabric,
    });
  };

  /** tint가 없으면 그림자고, 있으면 그 색으로 번지는 빛이다 */
  const spot = (x: number, y: number, rx: number, ry: number, strength: number, tint?: readonly number[]) =>
    gpu.draw(
      programs.spot,
      tint ? halo : canvasTarget,
      { ...place, u_area: [x - rx, y - ry, rx * 2, ry * 2], u_tint: tint ?? SHADOW, u_strength: strength, u_isShadow: tint ? 0 : 1 },
      { blend: tint ? "screen" : "shade", mesh: gpu.quad },
    );

  /** 바닥에 닿은 자리의 그림자. 넓고 옅은 것과 좁고 짙은 것을 겹친다 */
  const groundShadow = (x: number, y: number, half: number, depth: number, strength: number) => {
    spot(x + half * 0.26, y + depth * 0.2, half * 1.75, depth * 2.6, strength * 0.5);
    spot(x + half * 0.05, y + depth * 0.2, half * 1.3, depth * 1.6, strength);
  };

  /** 캐릭터를 빈 장에 그려 둔다 */
  const paintFigure = (index: number, who: TActor, spec: ICharacterSpec, ownLight?: TUniforms) => {
    const layer = layerAt(index);
    gpu.clear(layer);
    who.pose.boil = 0;
    figures.draw(layer, index, spec, who.pose, who.place, { ...place, ...light, ...ownLight });
  };

  /** 그려 둔 캐릭터를 장면에 얹는다 */
  const placeFigure = (index: number, who: TActor) => {
    const { scale, stretchX, stretchY } = who.place;
    const { x, y } = toStage(who.place, 100, 110);
    // 볼을 당기면 어디까지든 늘어나서 그때는 화면 전체를 덮는다.
    const reach = who.pose.pulls.length > 0 ? 2000 : 215 * scale * Math.max(1, stretchX, stretchY);
    gpu.draw(programs.layer, scene, { ...place, u_area: [x - reach, y - reach, reach * 2, reach * 2], u_layer: layerAt(index) }, { blend: "over", mesh: gpu.quad });
  };

  const placeActor = (index: number, who: TActor) => {
    if (castsShadow(frame)) {
      const near = 1 / (1 + Math.max(0, who.lift) / 110);
      const { x, scale } = who.place;
      groundShadow(x, who.ground - 2 * scale, 44 * scale * (0.62 + near * 0.38), 7.5 * scale * (0.6 + near * 0.4), 0.8 * near);
      // 신발이 바닥에 닿는 자리는 좁고 짙어야 떠 있어 보이지 않는다.
      spot(x + scale, who.ground - 2.4 * scale, 40 * scale * near, 6.4 * scale * near, 1.15 * near * near);
    }
    placeFigure(index, who);
  };

  const drawItem = (item: IItem, { layer, isLit, isFlipped }: Pick<IStagePlaced, "layer" | "isLit" | "isFlipped"> = { layer: item.layer, isLit: frame.room.isLit(item), isFlipped: false }, hasShadow = true) => {
    const { name, pivotX, pivotY, playing } = item;
    const { time } = frame;
    const look = lookOf(name);
    const isOnGround = layer === "back" || layer === "floor";
    if (isOnGround && hasShadow) groundShadow(pivotX + 2, item.box.bottom - 1, ((item.box.right - item.box.left) / 2) * 0.92, 7, 0.72 / (1 + item.drop.p / 60));

    pen.within(() => {
      pen.translate(pivotX, pivotY - item.drop.p);
      pen.rotate(item.swing.p);
      pen.scale(1 - item.squash.p * 0.7, 1 + item.squash.p);
      pen.translate(-pivotX, -pivotY);
      const options: IDrawOptions = { gloss: look.gloss, fabric: look.fabric, glow: isLit ? 0.2 + Math.min(frame.darkness, 0.34) * 1.5 : 0 };
      const drawMoving = (isBehind: boolean) => {
        for (const { part, box } of item.moving) {
          if (BEHIND.has(part) !== isBehind || (part.startsWith("flame") && !isLit)) continue;
          pen.within(() => {
            if (part === "hands") return drawHands(name, isFlipped);
            MOTIONS[part]!(pen, box, time, playing > 0);
            stamp(spriteOf(`${name}/${part}`, () => furnitureInks(name).partOf(part), look), { ...options, glow: part.startsWith("flame") ? 1.1 : options.glow });
          });
        }
      };
      drawMoving(true);
      const still = spriteOf(name, () => furnitureInks(name).still, look);
      stamp(still, { ...options, cast: layer === "wall" ? [3.4, 5, 0.62] : layer === "ceiling" ? [7, 9, 0.24] : layer === "back" ? [6, 1.5, 0.4] : layer === "rug" ? [0.6, 1.6, 0.4] : [4, 1, 0.36] });
      drawMoving(false);
    });
  };

  /** 시계는 지금 시각을 가리킨다. 좌우를 뒤집어 놓은 시계도 바늘은 바로 돈다 */
  const drawHands = (name: string, isFlipped: boolean) => {
    const clock = CLOCKS[name];
    if (!clock) return;
    const [x, y, hourLength, minuteLength] = clock;
    const now = new Date();
    const minute = (now.getMinutes() / 60) * Math.PI * 2;
    const hour = ((now.getHours() % 12) / 12) * Math.PI * 2 + minute / 12;
    for (const [angle, length, width] of [
      [hour, hourLength, 2.6],
      [minute, minuteLength, 1.9],
    ] as const)
      pen.within(() => {
        pen.translate(x, y);
        pen.rotate(isFlipped ? -angle : angle);
        stamp(spriteOf(`hand/${length}`, () => handInks(length, width), { roundness: 3 }), { cast: [0.5, 0.9, 0.5] });
      });
  };

  const drawPlaced = (placed: IStagePlaced) => {
    const { item, place: move, shadow } = placed;
    if (shadow) groundShadow(shadow[0], shadow[1] - 1, shadow[2], 7, 0.72 / (1 + item.drop.p / 60));
    pen.within(() => {
      move(pen);
      drawItem(item, placed, false);
    });
  };

  const drawLayer = (layer: TLayer) => {
    for (const item of frame.room.state.items) if (item.layer === layer) drawItem(item);
    for (const placed of frame.placed ?? []) if (placed.layer === layer && layer !== "floor") drawPlaced(placed);
  };

  const drawExtra = ({ key, inks, place: move, alpha, glow }: IStageExtra) =>
    pen.within(() => {
      move(pen);
      stamp(spriteOf(`extra/${key}`, inks, { roundness: 8 }), { alpha, glow });
    });

  /** dx는 방 그림의 창에서 옆으로 벗어난 거리다. pen도 그만큼 옮겨 놓고 부른다 */
  const drawWindow = (dx: number) => {
    const { room, time, home } = frame;
    const { kind, curtain } = room.state;
    const [left, top, width, height] = GLASS_AREA;
    gpu.draw(programs.sky, canvasTarget, { ...place, u_area: [left + dx, top, width, height], u_glass: glass, u_time: time, ...skyUniforms(kind, room.when) }, { blend: "over", mesh: gpu.quad });
    stamp(spriteOf("window", () => WINDOW_FRAME, { roundness: 6 }), { gloss: 0.14, cast: [2.4, 4, 0.5] });
    const { color } = CURTAINS[home.curtain];
    const cloth = props.get(`curtain/${color}`, () => createSprite(gpu, bakeInks(curtainInks(color), { ratio, roundness: 9, line: PROP_LINE })));
    stamp(cloth, { fabric: 0, glow: room.isNight ? 0 : 0.1, cast: [3, 4, 0.5] }, (x, y, out) => {
      const hem = Math.max(0, (y - 58) / 98);
      out.x = x + dx + (Math.sin(time * 0.8 + y * 0.045) * 1.3 + curtain * 7) * hem;
      out.y = y;
    });
    stamp(spriteOf("rod", () => CURTAIN_ROD, { roundness: 5 }), { gloss: 0.3, cast: [2, 4, 0.45] });
  };

  const drawLoveHearts = () => {
    const heart = spriteOf("love", () => markInks("heart", "#f58ba6", 0), { roundness: 7 });
    for (const [i, [x, y, k]] of WALL_HEARTS.entries()) {
      const beat = k * 1.35 * (1 + Math.max(0, Math.sin(frame.time * 5.2 + i)) * 0.2);
      pen.within(() => {
        pen.translate(x, y + Math.sin(frame.time * 1.6 + i) * 4);
        pen.scale(beat, beat);
        pen.translate(-12, -12);
        stamp(heart, { gloss: 0.4, glow: 0.12, cast: [2.6, 4, 0.5] });
      });
    }
  };

  const drawBed = () => {
    const { actor, bed, time, snore } = frame;
    const sink = (1 - bed) * (view.height - view.originY - 100);
    const wood: ILook = { roundness: 13, gloss: 0.12 };
    const breath = Math.sin(time * 2.1);
    pen.within(() => {
      pen.translate(0, sink);
      groundShadow(CENTER_X, 372, 122, 13, 0.7);
      stamp(spriteOf("bed/back", () => BED.back, wood), { gloss: 0.12, cast: [6, 5, 0.45] });
    });
    placeFigure(0, actor);
    pen.within(() => {
      pen.translate(CENTER_X, 336 + sink);
      pen.scale(1, 1 + breath * 0.014);
      pen.translate(-CENTER_X, -336);
      stamp(spriteOf("bed/front", () => BED.front, { roundness: 24 }), { fabric: 0, cast: [0, -3, 0.55] });
    });
    pen.within(() => {
      pen.translate(0, sink);
      stamp(spriteOf("bed/foot", () => BED.foot, wood), { gloss: 0.12, cast: [0, -2, 0.5] });
    });
    if (snore <= 0.7) return;
    const nose = toStage(actor.place, 109, 103);
    const r = 4.5 + breath * 3;
    pen.within(() => {
      pen.translate(nose.x + r * 0.8, nose.y + r * 0.35);
      pen.scale(r / 6, r / 6);
      pen.translate(-12, -12);
      stamp(markSprite("bubble", "#eef7fd"), { alpha: 0.86, gloss: 0.9 });
    });
  };

  /** 벽과 바닥, 창문, 캐릭터보다 뒤에 있는 가구 */
  const drawBehind = (isFront: boolean, beam: TUniforms) => {
    const { room, home } = frame;
    const next = styleOf(home);
    if (!style || next.wall !== style.wall || next.pattern !== style.pattern || next.floor !== style.floor) {
      oldStyle = style;
      style = next;
    }
    const paper = { ...place, ...light, ...beam, u_ratio: pixelRatio() };
    gpu.draw(programs.room, canvasTarget, { ...paper, ...styleUniforms(next), u_alpha: 1 });
    const { fade } = room.state;
    if (fade > 0 && oldStyle) gpu.draw(programs.room, canvasTarget, { ...paper, ...styleUniforms(oldStyle), u_alpha: Math.min(fade, 0.999) }, { blend: "over" });
    if (frame.scene === "love") drawLoveHearts();
    for (const dx of frame.windows ?? [0])
      pen.within(() => {
        pen.translate(dx, 0);
        drawWindow(dx);
      });
    drawLayer("wall");
    drawLayer("rug");
    drawLayer("back");
    for (const extra of frame.extras ?? []) drawExtra(extra);
    drawBeam(beam, false);
    if (isFront) drawLayer("floor");
  };

  const drawBeam = (beam: TUniforms, isFront: boolean) => {
    if (Number(beam.u_beam) > 0.01) gpu.draw(programs.air, canvasTarget, { ...place, ...beam, u_area: BEAM_AREA, u_isFront: isFront ? 1 : 0 }, { blend: "add", mesh: gpu.quad });
  };

  const drawRoom = () => {
    const { actor, spec, mate, mateSpec, isShared, room, home, scene: name, bed, darkness, time } = frame;
    const { beam, beamColor, figure, uniforms } = roomLight(frame);
    const lamps = [...lampsIn(frame), ...(frame.lamps ?? [])];
    light = { ...uniforms, ...lampUniforms(lamps) };
    const air: TUniforms = { u_time: time, u_beam: beam, u_beamColor: beamColor };
    const cast = [...(spec ? [{ index: 0, who: actor, spec }] : []), ...(isShared && mateSpec ? [{ index: 1, who: mate, spec: mateSpec }] : [])].sort((a, b) => a.who.ground + a.who.front - b.who.ground - b.who.front);
    for (const { index, who, spec: worn } of cast) paintFigure(index, who, worn, figure);

    const isBedUp = bed > 0.02;
    // 손에 들렸거나 날아가는 동안은 가구와 천장 장식보다 앞에 있다.
    const isUp = (who: TActor) => !isBedUp && (who.mode === "held" || who.mode === "air");
    const isNear = (who: TActor) => isBedUp || who.ground >= room.floorBase - 2;
    // 바닥의 표시는 프레임마다 움직여서, 그 위에 놓이는 가구를 뒤쪽 장면에 미리 그려 두지 못한다.
    const { placed } = frame;
    const isFront = !frame.signs?.length && !placed && (cast.length > 0 ? cast.every(({ who }) => isNear(who)) : isNear(actor));
    const { kind, items } = room.state;
    const key = [view.ratio, view.originY, name, isFront, darkness.toFixed(3), room.isNight, kind, frame.extras?.length, ...Object.values(home), ...items.map(room.isLit), ...(placed ?? []).map(each => each.key + each.isLit)].join();
    const isRestless = !!placed?.some(({ item }) => item.playing > 0 || Math.abs(item.swing.v) + Math.abs(item.squash.v) + Math.abs(item.drop.p) + Math.abs(item.swing.p) + Math.abs(item.squash.p) > 0.01);
    const every = kind === "rain" || kind === "snow" || name === "love" ? BEHIND_SECONDS_LIVELY : BEHIND_SECONDS;
    const spare = spareOf(frame);
    const isPast = Math.abs(view.originX - behindX) * pixelRatio() > spare;
    if (!isComplete || key !== behindKey || isPast || room.isBusy || isRestless || time - behindAt >= every) {
      behindKey = key;
      behindAt = time;
      behindX = view.originX;
      const seen = place;
      const [sx, sy, dx, dy] = seen.u_view as number[];
      const shrink = canvas.width / (canvas.width + spare * 2);
      behindView = [sx! * shrink, sy!, dx! * shrink, dy!];
      place = { u_view: behindView };
      canvasTarget = behind;
      drawBehind(isFront, air);
      canvasTarget = scene;
      place = seen;
    }
    // 바닥에 비치는 모습은 한 명만 그릴 수 있어서 둘이 있으면 둘 다 뺀다.
    const isMirrored = !!spec && !isBedUp && !isShared;
    gpu.draw(programs.behind, scene, { ...place, u_behind: behind!, u_drawnView: behindView, ...(isMirrored ? { u_layer: layerAt(0) } : {}), u_ground: isMirrored ? actor.ground : NO_GROUND });
    for (const sign of frame.signs ?? []) drawExtra(sign);

    if (placed) {
      // 자리를 따로 정한 가구는 깊이가 저마다 달라서 캐릭터와 한 줄로 세워 뒤에서부터 그린다.
      const row = [
        ...placed.filter(each => each.layer === "floor").map(each => ({ ground: each.ground, draw: () => drawPlaced(each) })),
        ...cast.filter(({ who }) => !isBedUp && !isUp(who)).map(({ index, who }) => ({ ground: who.ground + 0.5 + who.front, draw: () => placeActor(index, who) })),
      ];
      for (const { draw } of row.sort((a, b) => a.ground - b.ground)) draw();
      if (isBedUp && spec) drawBed();
    } else {
      for (const { index, who } of cast) if (!isNear(who) && !isUp(who)) placeActor(index, who);
      if (!isFront) drawLayer("floor");
      if (isBedUp) {
        if (spec) drawBed();
      } else for (const { index, who } of cast) if (isNear(who) && !isUp(who)) placeActor(index, who);
    }
    drawLayer("ceiling");
    for (const { index, who } of cast) if (isUp(who)) placeActor(index, who);
    drawBeam(air, true);
    for (const { x, y, r, color, strength } of lamps) {
      spot(x, y, r * 1.15, r * 1.15, strength * (0.26 + darkness * 0.1), color);
      spot(x, y, r * 0.3, r * 0.3, strength * 0.22, color);
    }
  };

  const tiles = new Map<TParkLayer, ITexture>();
  const bakes = new Map<TParkLayer, ReturnType<typeof bakePark>>();
  const parkSheets: TParkSheets = new Map();
  let parkSettled: TSettled | undefined;
  /** 비나 눈이 오거나 그치면 산책길을 다시 굽는다 */
  const settlePark = (settled: TSettled | undefined) => {
    if (settled === parkSettled) return;
    parkSettled = settled;
    for (const tile of tiles.values()) gpu.dropTexture(tile);
    tiles.clear();
    bakes.clear();
    releaseSheets(parkSheets);
  };
  const tileOf = (layer: TParkLayer) => {
    const cached = tiles.get(layer);
    if (cached) return cached;
    const bake = bakes.get(layer) ?? bakePark(layer, ratio, parkSheets, parkSettled);
    bakes.set(layer, bake);
    let step: ReturnType<typeof bake.next> | undefined;
    do {
      step = kiln.bake(() => bake.next());
      if (!step) return undefined;
    } while (!step.done);
    bakes.delete(layer);
    const image = step.value;
    const tile = gpu.picture(image);
    image.width = image.height = 0;
    tiles.set(layer, tile);
    return tile;
  };

  /** 되풀이되는 산책길 한 층을 화면에 보이는 만큼 이어 그린다 */
  const drawTiled = (layer: TParkLayer, shift: number, tint: readonly number[], from = 0) => {
    const tile = tileOf(layer);
    if (!tile) return;
    const { top, bottom } = PARK_AREAS[layer];
    const left = -view.originX;
    const offset = ((shift % PARK_TILE) + PARK_TILE) % PARK_TILE;
    for (let i = Math.floor((left + offset) / PARK_TILE); i <= Math.floor((left + view.width + offset) / PARK_TILE); i++)
      gpu.draw(programs.painted, scene, { ...place, ...light, u_area: [i * PARK_TILE - offset, from + top, PARK_TILE, bottom - top], u_from: tile, u_tint: tint }, { blend: "over", mesh: gpu.quad });
  };

  /** 그려 둔 캐릭터의 모습대로 해를 등진 바닥에 그림자를 눕힌다 */
  const castFigure = (index: number, { place: at, ground }: TActor) => {
    const tall = 250 * at.scale;
    const area = [at.x - 120 * at.scale - tall * CAST_SLANT.skew, ground - 3, 240 * at.scale + tall * CAST_SLANT.skew, tall * CAST_SLANT.flat + 3];
    gpu.draw(programs.cast, scene, { ...place, u_area: area, u_from: layerAt(index), u_fromView: place.u_view!, u_ground: ground, u_slant: [-CAST_SLANT.skew, CAST_SLANT.flat], u_tint: CAST_TINT, u_strength: 0.3 }, { blend: "over", mesh: gpu.quad });
  };

  const drawPark = () => {
    const { actor, spec, mate, mateSpec, strolled, time, room } = frame;
    const { isNight, when } = room;
    const { kind } = room.state;
    const { tint, figure } = parkLight(kind, when);
    settlePark(settledOf(kind));
    const treesWalked = strolled * 0.6;
    const left = -view.originX;
    const lamps = isNight ? PARK_LAMPS.map(({ x, y }) => parkLamp(left - 200 + ((((x - treesWalked - left + 200) % PARK_TILE) + PARK_TILE) % PARK_TILE), y)) : [];
    light = { ...figure, ...lampUniforms(lamps) };
    const sky = { ...skyUniforms(kind, when), u_time: time, u_walked: strolled };
    if (mateSpec) paintFigure(1, mate, mateSpec);
    if (spec) paintFigure(0, actor, spec);
    gpu.draw(programs.park, scene, { ...place, ...sky, u_topY: -view.originY });
    drawTiled("hills", strolled * 0.25, tint);
    drawTiled("trees", treesWalked, tint);
    drawTiled("path", strolled, tint);
    // 불빛은 캐릭터 뒤에서 나니, 맨 위에 얹는 halo가 아니라 장면에 바로 그린다.
    for (const { x, y, r, color, strength } of lamps)
      for (const [size, bright] of [[1.1, 0.4], [0.3, 0.9]] as const)
        gpu.draw(programs.spot, scene, { ...place, u_area: [x - r * size, y - r * size, r * size * 2, r * size * 2], u_tint: color, u_strength: strength * bright, u_isShadow: 0 }, { blend: "screen", mesh: gpu.quad });
    if (!isNight && (kind === "clear" || kind === "partly") && castsShadow(frame)) {
      if (mateSpec) castFigure(1, mate);
      if (spec) castFigure(0, actor);
    }
    if (mateSpec) placeActor(1, mate);
    if (spec) placeActor(0, actor);
    drawTiled("front", strolled * 1.25, tint);
    if (view.height - view.originY > ART_HEIGHT + 10) drawTiled("near", strolled * 1.5, tint);
    drawTiled("canopy", strolled * 1.4, tint, -view.originY);
    if (isNight && (kind === "clear" || kind === "partly"))
      for (let i = 0; i < FIREFLIES; i++) {
        const span = view.width + 60;
        const x = left - 30 + ((((i * 131 + Math.sin(time * 0.5 + i * 2.1) * 26 - strolled * (0.7 + (i % 3) * 0.2)) % span) + span) % span);
        const y = 216 + ((i * 47) % 90) + Math.sin(time * 0.8 + i * 1.7) * 13;
        const blink = Math.max(0, Math.sin(time * (0.9 + (i % 4) * 0.17) + i * 2.6)) ** 1.6;
        spot(x, y, 11, 11, blink * 0.34, FIREFLY);
        spot(x, y, 3, 3, blink, FIREFLY);
      }
    if (kind === "rain" || kind === "snow") gpu.draw(programs.parkFall, scene, { ...place, ...sky }, { blend: "over" });
    if (!kiln.isShort) releaseSheets(parkSheets);
  };

  const drawHall = () => {
    const { actor, spec, time } = frame;
    const aims = [0, 1].map(i => CENTER_X + Math.sin(time * 1.5 + i * 2.4) * 34);
    const lamps = aims.map((x, i): ILamp => ({ x: x + (i ? 46 : -46), y: 90, r: 150, color: i ? [1, 0.78, 0.86] : [1, 0.92, 0.72], strength: 0.52 }));
    light = { ...HALL_LIGHT, ...lampUniforms(lamps) };
    if (spec) paintFigure(0, actor, spec);
    gpu.draw(programs.hall, scene, { ...place, ...light, u_time: time, u_ratio: pixelRatio(), u_topY: Math.min(-20, -view.originY), u_aims: aims });
    groundShadow(CENTER_X, 301, 50, 9, 0.9);
    pen.within(() => {
      pen.translate(CENTER_X, 300);
      stamp(spriteOf("chair", () => CHAIR_INKS, { roundness: 13 }), { gloss: 0.14, cast: [0, 3, 0.4] });
    });
    if (spec) placeFigure(0, actor);
  };

  const drawHand = () => {
    const { actor } = frame;
    // 쓰다듬는 손은 화면 밖의 사람이 내민 것이라, 캐릭터끼리 쓰다듬는 방에서는 그리지 않는다.
    if (frame.isShared || actor.act !== "pat" || actor.mode !== "free") return;
    const t = actor.actTime;
    const alpha = Math.min(1, t / 0.12) * Math.min(1, Math.max(0, actor.actLeft - 0.2) / 0.25);
    if (alpha <= 0) return;
    const at = toStage(actor.place, 100 + Math.sin(t * 9.5) * 34, 22);
    pen.within(() => {
      pen.translate(at.x, at.y + 2 - Math.abs(Math.cos(t * 9.5)) * 3);
      pen.rotate(Math.sin(t * 9.5) * 0.22);
      stamp(spriteOf("pat", () => HAND_INKS, { roundness: 7 }), { alpha, cast: [2, 6, 0.6] });
    });
  };

  const markSprite = (mark: Parameters<typeof markInks>[0], color: string) => spriteOf(`mark/${mark}${color}`, () => markInks(mark, color, 0), { roundness: 4.5 }, ratio * 1.2);

  const drawMarks = () =>
    frame.marks.each(({ mark, color, x, y, angle, size, alpha }) =>
      pen.within(() => {
        pen.translate(x, y);
        pen.rotate(angle);
        pen.scale(size, size);
        pen.translate(-12, -12);
        stamp(markSprite(mark, color), { alpha, gloss: 0.42, glow: mark === "sparkle" || mark === "star" ? 0.75 : 0.16 });
      }),
    );

  /** 밝은 데를 번지게 하고 색을 화면에 맞춰 내보낸다 */
  const develop = (target: ITarget | undefined) => {
    const { iris, time } = frame;
    const t = iris ? iris.t * iris.t * (3 - 2 * iris.t) : 0;
    const scale = pixelRatio();
    const hole = iris && kept ? [(iris.x + view.originX) * scale, canvas.height - (iris.y + view.originY) * scale, t * Math.hypot(canvas.width, canvas.height)] : [0, 0, -1];
    gpu.draw(programs.post, target, { u_scene: scene!, u_bloom: bloom[0]!, u_halo: halo!, u_kept: kept ?? bloom[0]!, u_size: [canvas.width, canvas.height], u_iris: hole, u_time: time });
  };

  const spreadLight = () => {
    const texel = ({ width, height }: ITarget) => [1 / width, 1 / height];
    gpu.draw(programs.bright, bloom[0], { u_from: scene!, u_texel: texel(scene!), u_threshold: gpu.isHdr ? 1.04 : 0.92 });
    for (let i = 1; i < bloom.length; i++) gpu.draw(programs.spread, bloom[i], { u_from: bloom[i - 1]!, u_texel: texel(bloom[i - 1]!), u_gain: 1 });
    for (let i = bloom.length - 1; i > 0; i--) gpu.draw(programs.spread, bloom[i - 1], { u_from: bloom[i]!, u_texel: texel(bloom[i]!), u_gain: 0.72 }, { blend: "add" });
  };

  return {
    figureOf: figures.figureOf,
    resize(width, height) {
      if (full.width === width && full.height === height) return;
      Object.assign(full, { width, height });
      fit();
    },
    draw(next) {
      if (!begin(next.iris?.t === 0)) return false;
      if (!scene) makeTargets(spareOf(next));
      frame = next;
      view = next.view;
      const { width, height } = full;
      place = { u_view: [(2 * view.ratio) / width, (-2 * view.ratio) / height, (2 * view.originX * view.ratio) / width - 1, 1 - (2 * view.originY * view.ratio) / height] };
      canvasTarget = scene;
      gpu.clear(halo);
      if (next.scene === "park") drawPark();
      else if (next.scene === "stage") drawHall();
      else drawRoom();
      drawHand();
      drawMarks();
      spreadLight();
      if (!next.iris && kept) {
        gpu.dropTarget(kept);
        kept = undefined;
      }
      develop(undefined);
      end();
      isComplete = !kiln.isShort;
      return isComplete;
    },
    keepScene() {
      if (!scene || !view) return;
      const still = gpu.target(canvas.width, canvas.height);
      develop(still);
      gpu.dropTarget(kept);
      kept = still;
    },
    destroy() {
      canvas.removeEventListener("webglcontextlost", onLost);
      gpu.dispose();
    },
    kit: { gpu, programs: { ...more, sprite: programs.sprite, shade: programs.shade }, kiln, figures, begin, end, quality: () => QUALITIES[quality]!, rest: dropTargets },
  };
};
