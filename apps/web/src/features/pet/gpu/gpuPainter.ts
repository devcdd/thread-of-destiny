import type { TActor } from "@/features/pet/actor";
import { GLASS } from "@/features/pet/components/Scenery";
import { PARK_TILE } from "@/features/pet/components/stageArt";
import { CURTAINS, FLOORS, WALLS, type IHome, type TFloorMaterial } from "@/features/pet/home";
import type { IInk } from "@/features/pet/ink";
import { castsShadow, type IPainter, type IStageFrame, type IView } from "@/features/pet/painter";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { toStage } from "@/features/pet/rig";
import { markInks } from "@/features/pet/stageMarks";
import { BEHIND, CLOCKS, MOTIONS, WALL_HEARTS, type IItem, type TLayer } from "@/features/pet/stageRoom";
import { ART_HEIGHT, CENTER_X } from "@/features/pet/stageView";
import { bakeInks } from "./bake";
import { createFigurePainter } from "./figure";
import { Gpu, type ITarget, type TUniforms } from "./gl";
import { HALL_LIGHT, lampsIn, lampUniforms, PARK_LIGHT, roomLight, skyUniforms, type ILamp } from "./light";
import { BEHIND_FRAGMENT, BRIGHT_FRAGMENT, LAYER_FRAGMENT, PICTURE_FRAGMENT, POST_FRAGMENT, SPOT_FRAGMENT, SPREAD_FRAGMENT } from "./lightShaders";
import { Pen } from "./pen";
import { HALL_FRAGMENT, PARK_SKY_FRAGMENT } from "./placeShaders";
import { BED, CHAIR_INKS, CURTAIN_ROD, curtainInks, furnitureInks, HAND_INKS, handInks, lookOf, parkInks, WINDOW_FRAME, type ILook } from "./props";
import { AIR_FRAGMENT, PATCH_VERTEX, PLACE_VERTEX, ROOM_FRAGMENT, SKY_FRAGMENT } from "./roomShaders";
import { SHADE_FRAGMENT, SPRITE_FRAGMENT, SPRITE_VERTEX } from "./shaders";
import { bendSprite, createKiln, createSprite, createSpriteCache, drawSprite, dropSprite, type ISprite } from "./sprite";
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
const NO_HAZE = [0, 0, 0, 0] as const;
const PROP_LIMIT = 100;
/** 물건은 캐릭터보다 바깥선을 가늘게 둘러서 캐릭터가 먼저 눈에 띄게 한다 */
const PROP_LINE = 1.15;
/** 번지는 빛을 만들 때 반씩 줄여 가는 단계 수 */
const BLOOM_STEPS = 4;
/** 뒤쪽 장면을 다시 그리는 간격(초). 비와 눈, 벽의 하트는 움직임이 커서 더 자주 그린다 */
const BEHIND_SECONDS = 0.06;
const BEHIND_SECONDS_LIVELY = 0.03;
/** 기기가 못 따라가면 한 단계씩 낮추는 해상도 */
const QUALITIES = [1, 0.8, 0.66, 0.5];
/** GPU가 이 시간(ms) 안에 한 프레임을 못 끝내면 늦은 것으로 보고, 늦은 프레임이 TOO_LATE만큼 쌓이면 해상도를 낮춘다 */
const FRAME_MS = 14;
const TOO_LATE = 12;
/** 비칠 캐릭터가 없을 때의 바닥 높이 */
const NO_GROUND = 1e5;

/** 빛줄기가 지나는 네모 */
const BEAM_AREA = [20, 50, 250, 290] as const;
/** 이은 자리의 굴곡과 그늘이 이어지게 타일 양옆에서 더 굽는 폭 */
const PARK_PAD = 44;

interface IDrawOptions {
  alpha?: number;
  gloss?: number;
  fabric?: number;
  glow?: number;
  haze?: readonly number[];
  /** 아래 그림에 드리우는 그늘. 옮길 거리와 진하기다 */
  cast?: readonly [dx: number, dy: number, strength: number];
}

type TParkLayer = Parameters<typeof parkInks>[0];
/** 산책길 층마다 그림이 있는 높이와 재질. 멀수록 하늘색을 많이 섞는다 */
const PARK_LAYERS: Record<TParkLayer, IDrawOptions & { top: number; bottom: number }> = {
  hills: { top: 146, bottom: 270, fabric: 4, haze: [0.72, 0.87, 1, 0.42] },
  trees: { top: 100, bottom: 520, fabric: 4, haze: [0.8, 0.9, 1, 0.1] },
  path: { top: 226, bottom: 330, fabric: 0 },
  front: { top: 296, bottom: 346 },
  near: { top: 350, bottom: 520, fabric: 4 },
};

const styleOf = ({ wall, pattern, floor }: IHome) => ({ wall, pattern, floor });
type TStyle = ReturnType<typeof styleOf>;

const styleUniforms = ({ wall, pattern, floor }: TStyle): TUniforms => {
  const { color, line, material } = FLOORS[floor];
  const { id, gloss, rows } = FLOOR_LOOKS[material];
  return { u_wall: linearOf(WALLS[wall].color), u_floor: linearOf(color), u_line: linearOf(line), u_pattern: PATTERN_IDS[pattern], u_material: id, u_rows: rows, u_gloss: gloss };
};

/** 셰이더를 다 만들 때까지 기다린다. 쓸 수 없는 기기면 던진다. onLost는 그리다가 GPU를 잃었을 때 부른다 */
export const createGpuPainter = async (canvas: HTMLCanvasElement, onLost: () => void): Promise<IPainter> => {
  const gpu = new Gpu(canvas);
  const programs = {
    sprite: gpu.program(SPRITE_FRAGMENT, SPRITE_VERTEX),
    shade: gpu.program(SHADE_FRAGMENT, SPRITE_VERTEX),
    room: gpu.program(ROOM_FRAGMENT, PLACE_VERTEX),
    sky: gpu.program(SKY_FRAGMENT, PATCH_VERTEX),
    air: gpu.program(AIR_FRAGMENT, PATCH_VERTEX),
    park: gpu.program(PARK_SKY_FRAGMENT, PLACE_VERTEX),
    hall: gpu.program(HALL_FRAGMENT, PLACE_VERTEX),
    spot: gpu.program(SPOT_FRAGMENT, PATCH_VERTEX),
    layer: gpu.program(LAYER_FRAGMENT, PATCH_VERTEX),
    behind: gpu.program(BEHIND_FRAGMENT, PLACE_VERTEX),
    picture: gpu.program(PICTURE_FRAGMENT, PATCH_VERTEX),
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
  const ratio = Math.min(4.8, Math.max(2, (window.devicePixelRatio || 1) * 1.6));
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

  const makeTargets = () => {
    for (const target of [scene, behind, halo, kept, ...bloom, ...layers]) gpu.dropTarget(target);
    const width = (canvas.width = Math.round(full.width * QUALITIES[quality]!));
    const height = (canvas.height = Math.round(full.height * QUALITIES[quality]!));
    scene = gpu.target(width, height);
    behind = gpu.target(width, height);
    behindKey = "";
    halo = gpu.target(width / 6, height / 6);
    bloom = Array.from({ length: BLOOM_STEPS }, (_, i) => gpu.target(width / 2 ** (i + 2), height / 2 ** (i + 2)));
    layers = [];
    kept = undefined;
  };

  const layerAt = (index: number) => (layers[index] ??= gpu.target(canvas.width, canvas.height, false));

  /** 앞 프레임을 GPU가 다 그렸는지 본다. 밀리는 일이 이어지면 해상도를 낮춘다 */
  const pace = (() => {
    const { gl } = gpu;
    let fence: WebGLSync | null = null;
    let markedAt = 0;
    let late = 0;
    return {
      check() {
        if (!fence) return;
        const isDone = gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.SIGNALED;
        // 초당 120번 그리는 화면에서는 다음 프레임이 일찍 온다. 아직 늦은 것이 아니니 더 기다려 본다.
        if (!isDone && performance.now() - markedAt < FRAME_MS) return;
        gl.deleteSync(fence);
        fence = null;
        late = isDone ? Math.max(0, late - 0.5) : late + 1;
        if (late < TOO_LATE || quality === QUALITIES.length - 1) return;
        late = 0;
        quality += 1;
        makeTargets();
      },
      mark() {
        if (fence) return;
        fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        markedAt = performance.now();
        gl.flush();
      },
    };
  })();

  const spriteOf = (key: string, inks: () => IInk[], look: ILook, bakeRatio = ratio) =>
    props.get(key, () => createSprite(gpu, bakeInks(inks(), { ratio: bakeRatio, roundness: look.roundness, line: PROP_LINE, hasSeams: true }), Infinity));

  /** 지금 pen이 놓인 자리에 구운 그림을 그린다. 아직 못 구웠으면 건너뛴다 */
  const stamp = (sprite: ISprite | undefined, { alpha = 1, gloss = 0.05, fabric = -1, glow = 0, haze = NO_HAZE, cast }: IDrawOptions = {}, warp = pen.warp) => {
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
      u_puff: 1,
      u_gloss: gloss,
      u_shine: 0,
      u_glow: glow,
      u_fabric: fabric,
      u_castStrength: 0,
      u_haze: haze,
      u_biteCount: 0,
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
      groundShadow(who.place.x, who.ground + 1, 44 * who.place.scale * (0.62 + near * 0.38), 7.5 * who.place.scale * (0.6 + near * 0.4), 0.8 * near);
    }
    placeFigure(index, who);
  };

  const drawItem = (item: IItem) => {
    const { name, pivotX, pivotY, layer, playing } = item;
    const { time } = frame;
    const look = lookOf(name);
    const isLit = frame.room.isLit(item);
    const isOnGround = layer === "back" || layer === "floor";
    if (isOnGround) groundShadow(pivotX + 2, item.box.bottom - 1, ((item.box.right - item.box.left) / 2) * 0.92, 7, 0.72 / (1 + item.drop.p / 60));

    pen.within(() => {
      pen.translate(pivotX, pivotY - item.drop.p);
      pen.rotate(item.swing.p);
      pen.scale(1 - item.squash.p * 0.7, 1 + item.squash.p);
      pen.translate(-pivotX, -pivotY);
      const options: IDrawOptions = { gloss: look.gloss, fabric: look.fabric, glow: isLit ? 0.2 : 0 };
      const drawMoving = (isBehind: boolean) => {
        for (const { part, box } of item.moving) {
          if (BEHIND.has(part) !== isBehind || (part.startsWith("flame") && !isLit)) continue;
          pen.within(() => {
            if (part === "hands") return drawHands(name);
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

  /** 시계는 지금 시각을 가리킨다 */
  const drawHands = (name: string) => {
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
        pen.rotate(angle);
        stamp(spriteOf(`hand/${length}`, () => handInks(length, width), { roundness: 3 }), { cast: [0.5, 0.9, 0.5] });
      });
  };

  const drawLayer = (layer: TLayer) => {
    for (const item of frame.room.state.items) if (item.layer === layer) drawItem(item);
  };

  const drawWindow = () => {
    const { room, time, home } = frame;
    const { kind, curtain } = room.state;
    gpu.draw(programs.sky, canvasTarget, { ...place, u_area: GLASS_AREA, u_glass: glass, u_time: time, ...skyUniforms(kind, room.isNight) }, { blend: "over", mesh: gpu.quad });
    stamp(spriteOf("window", () => WINDOW_FRAME, { roundness: 6 }), { gloss: 0.14, cast: [2.4, 4, 0.5] });
    const { color } = CURTAINS[home.curtain];
    const cloth = props.get(`curtain/${color}`, () => createSprite(gpu, bakeInks(curtainInks(color), { ratio, roundness: 9, line: PROP_LINE })));
    stamp(cloth, { fabric: 0, glow: room.isNight ? 0 : 0.1, cast: [3, 4, 0.5] }, (x, y, out) => {
      const hem = Math.max(0, (y - 58) / 98);
      out.x = x + (Math.sin(time * 0.8 + y * 0.045) * 1.3 + curtain * 7) * hem;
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
    drawWindow();
    drawLayer("wall");
    drawLayer("rug");
    drawLayer("back");
    drawBeam(beam, false);
    if (isFront) drawLayer("floor");
  };

  const drawBeam = (beam: TUniforms, isFront: boolean) => {
    if (Number(beam.u_beam) > 0.01) gpu.draw(programs.air, canvasTarget, { ...place, ...beam, u_area: BEAM_AREA, u_isFront: isFront ? 1 : 0 }, { blend: "add", mesh: gpu.quad });
  };

  const drawRoom = () => {
    const { actor, spec, room, home, scene: name, bed, darkness, time } = frame;
    const { beam, beamColor, figure, uniforms } = roomLight(frame);
    const lamps = lampsIn(frame);
    light = { ...uniforms, ...lampUniforms(lamps) };
    const air: TUniforms = { u_time: time, u_beam: beam, u_beamColor: beamColor };
    if (spec) paintFigure(0, actor, spec, figure);

    const isBedUp = bed > 0.02;
    // 손에 들렸거나 날아가는 동안은 가구와 천장 장식보다 앞에 있다.
    const isUp = !isBedUp && (actor.mode === "held" || actor.mode === "air");
    const isFront = isBedUp || actor.ground >= room.floorBase - 2;
    const { kind, items } = room.state;
    const key = [view.ratio, view.originX, view.originY, name, isFront, darkness.toFixed(3), room.isNight, kind, ...Object.values(home), ...items.map(room.isLit)].join();
    const every = kind === "rain" || kind === "snow" || name === "love" ? BEHIND_SECONDS_LIVELY : BEHIND_SECONDS;
    if (!isComplete || key !== behindKey || room.isBusy || time - behindAt >= every) {
      behindKey = key;
      behindAt = time;
      canvasTarget = behind;
      drawBehind(isFront, air);
      canvasTarget = scene;
    }
    const isMirrored = !!spec && !isBedUp;
    gpu.draw(programs.behind, scene, { ...place, u_behind: behind!, ...(isMirrored ? { u_layer: layerAt(0) } : {}), u_ground: isMirrored ? actor.ground : NO_GROUND });

    if (spec && !isFront && !isUp) placeActor(0, actor);
    if (!isFront) drawLayer("floor");
    if (spec && isFront && !isUp) {
      if (isBedUp) drawBed();
      else placeActor(0, actor);
    }
    drawLayer("ceiling");
    if (spec && isUp) placeActor(0, actor);
    drawBeam(air, true);
    for (const { x, y, r, color, strength } of lamps) {
      spot(x, y, r * 1.15, r * 1.15, strength * (0.26 + darkness * 0.1), color);
      spot(x, y, r * 0.3, r * 0.3, strength * 0.22, color);
    }
  };

  /**
   * 산책길 한 층에 빛까지 입혀 둔 그림. 걷는 동안 화면을 가득 채운 층이 여러 장 겹쳐 흘러서 매 프레임 빛을 계산하면 느리다.
   * 빛이 바뀌지 않는 장면이라 한 번만 입히면 된다
   */
  const tiles = new Map<TParkLayer, { target: ITarget; area: readonly number[] }>();
  const tileOf = (layer: TParkLayer) => {
    const cached = tiles.get(layer);
    if (cached) return cached;
    const { top, bottom, ...options } = PARK_LAYERS[layer];
    const tileRatio = Math.min(ratio, 3.4);
    const area = { top, bottom, left: -PARK_PAD, right: PARK_TILE + PARK_PAD };
    const sprite = kiln.bake(() => createSprite(gpu, bakeInks(parkInks(layer), { ratio: tileRatio, roundness: 15, line: PROP_LINE, hasSeams: true, area, cells: 1 }), Infinity));
    if (!sprite) return undefined;
    const target = gpu.target(PARK_TILE * tileRatio, (bottom - top) * tileRatio, false);
    const [screenPlace, screenTarget] = [place, canvasTarget];
    place = { u_view: [2 / PARK_TILE, 2 / (bottom - top), -1, (-2 * top) / (bottom - top) - 1] };
    canvasTarget = target;
    gpu.clear(target);
    pen.within(() => stamp(sprite, options));
    place = screenPlace;
    canvasTarget = screenTarget;
    dropSprite(gpu, sprite);
    const tile = { target, area: [0, top, PARK_TILE, bottom - top] };
    tiles.set(layer, tile);
    return tile;
  };

  /** 되풀이되는 산책길 한 층을 화면에 보이는 만큼 이어 그린다 */
  const drawTiled = (layer: TParkLayer, shift: number) => {
    const tile = tileOf(layer);
    if (!tile) return;
    const { target, area } = tile;
    const [, top, width, height] = area as [number, number, number, number];
    const left = -view.originX;
    const offset = ((shift % PARK_TILE) + PARK_TILE) % PARK_TILE;
    for (let i = Math.floor((left + offset) / PARK_TILE); i <= Math.floor((left + view.width + offset) / PARK_TILE); i++)
      gpu.draw(programs.picture, scene, { ...place, u_area: [i * PARK_TILE - offset, top, width, height], u_from: target }, { blend: "over", mesh: gpu.quad });
  };

  const drawPark = () => {
    const { actor, spec, mate, mateSpec, strolled, time } = frame;
    light = { ...PARK_LIGHT, u_lampCount: 0 };
    if (mateSpec) paintFigure(1, mate, mateSpec);
    if (spec) paintFigure(0, actor, spec);
    gpu.draw(programs.park, scene, { ...place, u_time: time, u_walked: strolled, u_topY: -view.originY });
    drawTiled("hills", strolled * 0.25);
    drawTiled("trees", strolled * 0.6);
    drawTiled("path", strolled);
    if (mateSpec) placeActor(1, mate);
    if (spec) placeActor(0, actor);
    drawTiled("front", strolled * 1.25);
    if (view.height - view.originY > ART_HEIGHT + 10) drawTiled("near", strolled * 1.6);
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
    if (actor.act !== "pat" || actor.mode !== "free") return;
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
      if (full.width === width && full.height === height && scene) return;
      Object.assign(full, { width, height });
      makeTargets();
    },
    draw(next) {
      if (!scene || gpu.gl.isContextLost()) return false;
      pace.check();
      kiln.refill();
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
      pace.mark();
      figures.sweep();
      props.sweep();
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
  };
};
