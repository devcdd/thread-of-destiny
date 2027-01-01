import type { ReactNode } from "react";
import { canvasOf } from "@/features/pet/gpu/lightOnce";
import { faded, PROP_INK } from "@/features/pet/gpu/propLook";
import type { IPoint } from "@/features/pet/ink";
import { springTo, type ISpring, type IWorld } from "@/features/pet/actor";
import type { TTold } from "@/features/pet/routine";
import type { IGarden } from "./garden";
import type { IKeepsakeCounts } from "./keepsakes";
import type { TStillKiln } from "./stillKiln";
import { Campfire, POND, SWING_HANG, SWING_ROPE, SwingFrame, SwingSeat } from "./venueArt";
import { seeded } from "./random";
import { contactShadow, drawPiece, glow, runsOf, stand, type IDrawable, type IGlow, type ILook, type IPiece, type ISceneView } from "./venuePieces";
import { createSplashes } from "./venueSplash";
import type { ISeat, ISpotAt, IToy, IVenue, THeldPart } from "./venues";
import type { IGardenPlay } from "./venuePropsGarden";
import { paintPool } from "./waterPainter";

/**
 * 만나기 바깥 장소에서 움직이거나 만지면 답하는 것. 장소 배치(venueLayouts)가 골라 놓으면 장면(venueScene)이 때맞춰 부른다.
 * 놀 것은 누른 쪽이 결과를 숫자 하나로 정하고(roll), 두 화면이 그 숫자를 똑같이 적용한다(apply)
 */

export interface ISeatShift {
  dx: number;
  lift: number;
  /** 앞뒤로 옮겨 간 거리. 회전목마처럼 깊이가 바뀌는 자리만 준다 */
  dg?: number;
}

export interface IToyPlay {
  /** 지금 만질 수 있으면 버튼에 쓸 말. 없으면 놀 것에 적힌 말을 쓴다 */
  verb?: () => string | undefined;
  roll?: (world: IWorld) => number;
  apply: (value: number, world: IWorld) => void;
  /** 안무가 프레임마다 넘기는 값(IMoves.tell)을 받는다 */
  tell?: (told: TTold, who: "me" | "mate") => void;
  /** 동물의 머리나 등이 지금 있는 자리(장소 좌표) */
  touch?: (part: THeldPart) => IPoint | undefined;
  /** 뒤늦게 온 상대에게 넘겨줄 지금 상태 */
  state?: () => number;
}

/** 타는 불을 켜지도 끄지도 않고 쬐기만 하는 모닥불의 값 */
export const WARMING = 2;

export interface IProp {
  toys?: Record<string, IToyPlay>;
  /** people은 같은 장소에 있는 사람들의 자리다. 동물이 쳐다볼 때 쓴다 */
  update?: (dt: number, world: IWorld, people?: readonly ISpotAt[]) => void;
  /** 하늘에 그린다. 구름보다 뒤다 */
  sky?: (ctx: CanvasRenderingContext2D, view: ISceneView) => void;
  /** 맨땅 바로 위, 바닥에 깔린 그림 아래에 그린다 */
  ground?: (ctx: CanvasRenderingContext2D, view: ISceneView) => void;
  /** 바닥에 깔린 그림 위, 서 있는 것 아래에 그린다 */
  back?: (ctx: CanvasRenderingContext2D, view: ISceneView) => void;
  drawables?: (view: ISceneView) => IDrawable[];
  front?: (ctx: CanvasRenderingContext2D, view: ISceneView) => void;
  /** 카메라 앞에 떠다니는 것. 밤의 어둠을 씌운 뒤에 그려서 밤의 색은 스스로 정한다 */
  air?: (ctx: CanvasRenderingContext2D, view: ISceneView) => void;
  /** 번지는 불빛. GPU로 그리는 캐릭터는 이 빛을 조명으로 받는다 */
  glows?: (darkness: number) => IGlow[];
  /** 빛줄기나 반딧불처럼 번지는 불빛으로 나타낼 수 없는 빛을 그린다 */
  lights?: (ctx: CanvasRenderingContext2D, darkness: number) => void;
  seatShift?: (seatId: string, slot: number, isTaken: boolean) => ISeatShift | undefined;
  hasMusic?: () => boolean;
  /** 만나기에 남긴 글이 바뀌면 받는다. world를 주면 새로 생긴 것을 움직여 보여 주고, 없으면 처음부터 있던 것처럼 그린다 */
  setKeepsakes?: (counts: IKeepsakeCounts, world?: IWorld, isAwaited?: boolean) => void;
  /** 텃밭이 바뀌면 받는다. play를 주면 물을 주거나 거두는 모습을 보여 주고, 없으면 지금 모습만 그린다 */
  setGarden?: (garden: IGarden, play?: IGardenPlay) => void;
}

export interface IPropKit {
  venue: IVenue;
  look: ILook;
  isNight: boolean;
  /** 움직임 줄이기 */
  isStill?: boolean;
  kiln: TStillKiln;
  /** 하늘과 땅이 만나는 높이 */
  horizon: number;
  /** 장면이 시작된 뒤 흐른 시간(초) */
  now: () => number;
  toy: (id: string) => IToy;
  seat: (id: string) => ISeat;
  /** 서 있는 그림 가운데 id가 붙은 것 */
  piece: (id: string) => IPiece | undefined;
}

export type TPropMaker = (kit: IPropKit) => IProp;

/** 누르면 한 번 반짝이고 끝나는 놀 것 */
export const burst =
  (id: string, play: (toy: IToy, value: number, world: IWorld) => void, roll?: (world: IWorld) => number): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    return { toys: { [id]: { roll, apply: (value, world) => play(toy, value, world) } } };
  };

/** 안무가 tell로 넘긴 값을 사람마다 들고 있는다. 안무가 끝나거나 그만두면 tell이 끊겨서, 다음 프레임에 잊는다 */
export const createHeard = <T,>() => {
  const heard = new Map<string, { value: T; isFresh: boolean }>();
  return {
    hear: (who: string, value: T) => void heard.set(who, { value, isFresh: true }),
    last: (who: string) => heard.get(who)?.value,
    values: () => [...heard.values()].map(({ value }) => value),
    clear: () => heard.clear(),
    update() {
      for (const [who, each] of heard) {
        if (!each.isFresh) heard.delete(who);
        each.isFresh = false;
      }
    },
  };
};

/** 안무가 쥐고 있는 동안만 있는 값. 걸어 나가서 tell이 끊기면 바로 놓은 것이 되고, 둘이 함께 쥐고 있으면 내 것을 따른다 */
export const createHold = () => {
  const told = createHeard<TTold>();
  const at = (name: string) => (told.last("me") ?? told.last("mate"))?.[name];
  return {
    tell: (next: TTold, who: "me" | "mate") => told.hear(who, next),
    update: told.update,
    /** 안무가 넘긴 숫자. 쥐고 있지 않거나 그 값이 없으면 비운다 */
    value(name: string) {
      const value = at(name);
      return typeof value === "number" ? value : undefined;
    },
    point(name: string) {
      const point = at(name);
      return typeof point === "function" ? point() : undefined;
    },
    get isHeld() {
      return told.values().length > 0;
    },
    /** 상대만 쥐고 있다. 하나뿐인 것은 이때 내가 쓸 수 없다 */
    get isMates() {
      return !told.last("me") && !!told.last("mate");
    },
  };
};

interface IStagedExtras {
  /** 다음 단계에 얹을 것. 쓸 차례가 될 때까지 앞에 놓여 있다 */
  spares?: readonly { node: ReactNode; x: number; front: number }[];
  /** 안무가 굴리는 것. 바닥에 닿는 점이 (0, 0)이고 반지름은 radius다 */
  rolling?: { node: ReactNode; radius: number };
  /** 만지면 말랑하게 눌렸다 돌아온다 */
  isSoft?: boolean;
}

/** 만질 때마다 한 단계씩 자라고, 다 자란 뒤에 만지면 처음으로 돌아가는 것. 모래성과 눈사람과 돌탑이다 */
export const staged =
  (id: string, stages: readonly ReactNode[], doneVerb: string, shadows: readonly [first: number, rest: number] = [13, 26], { spares = [], rolling, isSoft = false }: IStagedExtras = {}): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const pieces = stages.map((node, index) => stand(node, toy.x, toy.ground, shadows[index ? 1 : 0]));
    const waiting = spares.map(({ node, x, front }) => stand(node, toy.x + x, toy.ground + front, 0));
    const ball = rolling && runsOf(rolling.node).inks;
    const squash: ISpring = { p: 0, v: 0 };
    if (isSoft) for (const piece of pieces) piece.squash = squash;
    const told = createHeard<TTold>();
    const isTold = (name: string) => told.values().some(each => each[name]);
    const drawBall = (ctx: CanvasRenderingContext2D, { x, r, turn }: TTold) => {
      if (!rolling || !ball || typeof x !== "number" || typeof r !== "number" || typeof turn !== "number") return;
      contactShadow(ctx, x, toy.ground + 1, r * 1.05, Math.max(3, r * 0.22), 0.3);
      ctx.save();
      ctx.translate(x, toy.ground - r);
      ctx.rotate(turn);
      ctx.scale(r / rolling.radius, r / rolling.radius);
      ctx.translate(0, rolling.radius);
      kit.kiln.draw(ctx, ball);
      ctx.restore();
    };
    let stage = 0;
    return {
      toys: {
        [id]: {
          verb: () => (stage === pieces.length - 1 ? doneVerb : toy.verb),
          roll: () => (stage + 1) % pieces.length,
          apply(value, world) {
            stage = ((Math.round(value) % pieces.length) + pieces.length) % pieces.length;
            squash.v += stage ? 0.9 : 0;
            // 굴리던 눈덩이가 바뀐 그림에 겹쳐 남지 않게 한다.
            told.clear();
            if (stage === 0) for (const side of [-1, 0, 1]) world.emit("dust", toy.x + side * 26, toy.ground - 20, { vx: side * 50 });
            else world.emit("sparkle", toy.x, toy.ground - 40 - stage * 14);
          },
          tell: (next, who) => told.hear(who, next),
          state: () => stage,
        },
      },
      update(dt) {
        if (isSoft) springTo(squash, 0, 4.2, 0.3, dt);
        told.update();
      },
      drawables: () => [
        {
          ground: toy.ground,
          draw(ctx) {
            drawPiece(ctx, kit.kiln, pieces[stage]!, kit.now());
            for (const each of told.values()) drawBall(ctx, each);
          },
        },
        ...waiting.flatMap((piece, index) => (index < stage || isTold("scattered") || (index === stage && isTold("lifted")) ? [] : [{ ground: piece.ground, draw: (ctx: CanvasRenderingContext2D) => drawPiece(ctx, kit.kiln, piece, kit.now()) }])),
      ],
    };
  };

const UNLIT: ReadonlySet<string> = new Set(["flame", "flame-b"]);

/** 모닥불. 켜 두면 불티가 오르고 둘레가 밝아진다 */
export const campfire =
  (id: string): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const piece = stand(<Campfire />, toy.x, toy.ground, 21);
    let isLit = false;
    let sparkIn = 0;
    const hold = createHold();
    /** 불꽃의 크기. 갓 붙은 불은 작고, 입으로 불면 커졌다가 가라앉는다 */
    const flame: ISpring = { p: 0, v: 0 };
    return {
      toys: {
        [id]: {
          tell: hold.tell,
          verb: () => (isLit ? "모닥불 쬐기" : toy.verb),
          roll: () => (isLit ? WARMING : 1),
          apply(value, world) {
            if (value === WARMING) return;
            isLit = value > 0;
            if (isLit) world.emit("sparkle", toy.x, toy.ground - 30, { size: 0.7 });
            else for (const side of [-1, 0, 1]) world.emit("dust", toy.x + side * 12, toy.ground - 24, { vx: side * 16, vy: -60, size: 0.8 });
          },
          state: () => (isLit ? 1 : 0),
        },
      },
      update(dt, world) {
        hold.update();
        springTo(flame, isLit ? (hold.value("flame") ?? 1) : 0, isLit ? 1.1 : 2.6, isLit ? 0.6 : 1, dt);
        const grow = Math.max(0, flame.p);
        piece.moved = { flame: { grow }, "flame-b": { grow } };
        if (!isLit) return;
        sparkIn -= dt;
        if (sparkIn > 0) return;
        sparkIn = 0.5;
        world.emit("sparkle", toy.x + (world.random() - 0.5) * 22, toy.ground - 36, { vy: -90, size: 0.5 });
      },
      drawables: () => [{ ground: piece.ground, draw: ctx => drawPiece(ctx, kit.kiln, piece, kit.now(), flame.p > 0.06 ? undefined : UNLIT) }],
      glows: darkness => (isLit ? [{ x: toy.x, y: toy.ground - 27, ground: toy.ground, r: (190 + Math.sin(kit.now() * 9) * 10) * (0.4 + 0.6 * Math.min(1.2, flame.p)), tint: "255, 170, 90", strength: (0.3 + darkness * 0.6) * Math.min(1, flame.p) }] : []),
    };
  };

/** 주우면 없어졌다가 seconds 뒤에 다시 생기는 것. 그림은 놀 것과 같은 id로 세워 둔다. fruit라고 적은 부분이 있으면 덤불은 남고 그 부분만 없어진다 */
export const pickups =
  (ids: readonly string[], seconds = 45): TPropMaker =>
  kit => {
    const gone = new Map<string, number>();
    const toys: Record<string, IToyPlay> = {};
    for (const id of ids) {
      const toy = kit.toy(id);
      toys[id] = {
        verb: () => (gone.has(id) ? undefined : toy.verb),
        apply(_, world) {
          gone.set(id, seconds);
          world.emit("sparkle", toy.x, toy.ground - 16);
        },
      };
    }
    return {
      toys,
      update(dt) {
        for (const [id, left] of gone) {
          if (left - dt <= 0) gone.delete(id);
          else gone.set(id, left - dt);
        }
        for (const id of ids) {
          const piece = kit.piece(id);
          if (!piece) continue;
          if (piece.runs.some(({ part }) => part === "fruit")) piece.taken = gone.has(id) ? "fruit" : undefined;
          else piece.isHidden = gone.has(id);
        }
      },
    };
  };

/** 물에 퍼지는 동그라미. after초 뒤에 생기게 미리 넣어 둘 수 있다 */
export const createRipples = (seconds = 1.6) => {
  const ripples: { x: number; y: number; age: number; size: number }[] = [];
  return {
    add: (x: number, y: number, after = 0, size = 1) => void ripples.push({ x, y, age: -after, size }),
    update(dt: number) {
      for (const ripple of ripples) ripple.age += dt;
      for (let index = ripples.length - 1; index >= 0; index--) if (ripples[index]!.age > seconds) ripples.splice(index, 1);
    },
    draw(ctx: CanvasRenderingContext2D) {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
      ctx.lineWidth = 2.4;
      for (const ripple of ripples) {
        if (ripple.age < 0) continue;
        const t = ripple.age / seconds;
        ctx.globalAlpha = 1 - t;
        ctx.beginPath();
        ctx.ellipse(ripple.x, ripple.y, (8 + t * 46) * ripple.size, (3 + t * 13) * ripple.size, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
  };
};

/** 연못. 돌을 던지면 물결이 퍼지고 오리가 운다 */
export const pond =
  (id: string): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const ripples = createRipples();
    const splashes = createSplashes();
    return {
      toys: {
        [id]: {
          roll: world => Math.round((world.random() - 0.5) * 260),
          apply(value, world) {
            const [x, ground] = [toy.x + value, toy.ground + ((value * 7) % 30)];
            splashes.add(x, ground);
            ripples.add(x, ground, 0.04);
            ripples.add(x, ground, 0.24, 0.72);
            ripples.add(x, ground, 0.5, 0.5);
            world.emit("note", toy.x + Math.cos(kit.now() * 0.22) * 130, toy.ground - 26, { size: 0.8 });
          },
        },
      },
      update(dt) {
        ripples.update(dt);
        splashes.update(dt);
      },
      drawables: () => splashes.drawables(kit.kiln),
      ground: ctx => paintPool(ctx, { x: toy.x, y: toy.ground, ...POND, shallow: "#a6e6dc", deep: "#3f9fd2" }, kit.now(), kit.isNight),
      back: ctx => ripples.draw(ctx),
    };
  };

/** 둘이 나란히 타는 그네. 앉은 칸만 흔들린다 */
export const swing =
  (seatId: string): TPropMaker =>
  kit => {
    const seat = kit.seat(seatId);
    const foot = seat.ground - 6;
    const frame = stand(<SwingFrame />, seat.x, foot);
    const board = runsOf(<SwingSeat />).inks;
    const swings = seat.slots.map(() => ({ reach: { p: 0, v: 0 } as ISpring, isTaken: false }));
    const angleOf = (slot: number) => Math.sin(kit.now() * 2.3 + slot * 1.4) * (swings[slot]?.reach.p ?? 0);
    return {
      update(dt) {
        for (const each of swings) springTo(each.reach, each.isTaken ? 0.17 : 0, 0.5, 1, dt);
      },
      drawables: () => [
        {
          ground: foot - 2,
          draw(ctx) {
            drawPiece(ctx, kit.kiln, frame, kit.now());
            for (const [slot, offset] of seat.slots.entries()) {
              ctx.save();
              ctx.translate(seat.x + offset, foot - SWING_HANG);
              ctx.rotate(-angleOf(slot));
              kit.kiln.draw(ctx, board);
              ctx.restore();
            }
          },
        },
      ],
      seatShift(id, slot, isTaken) {
        if (id !== seatId || !swings[slot]) return undefined;
        swings[slot].isTaken = isTaken;
        const angle = angleOf(slot);
        return { dx: Math.sin(angle) * SWING_ROPE, lift: (1 - Math.cos(angle)) * SWING_ROPE };
      },
    };
  };

/** 처마에 달린 등불처럼 밤에만 은은하게 번지는 빛. 흔들리는 박자가 서로 엇갈린다 */
export const lanterns =
  (spots: readonly (readonly [x: number, y: number, r: number])[], tint = "255, 196, 140"): TPropMaker =>
  kit => ({
    glows: darkness => (darkness < 0.05 ? [] : spots.map(([x, y, r]) => ({ x, y, r, tint, strength: (0.2 + darkness * 0.8) * (0.9 + Math.sin(kit.now() * 2.1 + x * 0.05) * 0.1) }))),
  });

const TURN = Math.PI * 2;
const FALL_TILE = 1300;
const FALL_TALL = 1110;

export interface IFalling {
  /** 한 장의 모양. 가운데가 (0, 0)이고 반지름 12 안에 들어간다 */
  shape: string;
  count: number;
  colors: readonly string[];
  size: readonly [min: number, max: number];
  /** 1초에 떨어지는 거리 */
  fall: number;
  /** 좌우로 흔들리는 폭 */
  drift?: number;
  /** 1초에 옆으로 밀리는 거리 */
  wind?: number;
}

/** 끝이 살짝 갈라진 벚꽃잎 */
export const PETAL = "M0 11 C-8 6 -11 -3 -6 -9 C-4 -11 -1 -10 0 -7 C1 -10 4 -11 6 -9 C11 -3 8 6 0 11 Z";

const LEAF_SPRITE = 64;
/** 이만큼에 하나는 카메라 바로 앞을 지나간다 */
const NEAR_EVERY = 8;

const leafSpriteOf = (shape: string, tint: string, isNight: boolean) => {
  const canvas = canvasOf(LEAF_SPRITE, LEAF_SPRITE);
  const pen = canvas.getContext("2d")!;
  const path = new Path2D(shape);
  pen.translate(LEAF_SPRITE / 2, LEAF_SPRITE / 2);
  pen.scale(2, 2);
  pen.fillStyle = faded(tint);
  pen.fill(path);
  pen.strokeStyle = PROP_INK;
  pen.globalAlpha = 0.6;
  pen.lineWidth = 0.7;
  pen.stroke(path);
  pen.globalAlpha = 1;
  if (isNight) {
    pen.globalCompositeOperation = "source-atop";
    pen.fillStyle = "rgba(52, 60, 150, 0.42)";
    pen.fillRect(-LEAF_SPRITE, -LEAF_SPRITE, LEAF_SPRITE * 2, LEAF_SPRITE * 2);
  }
  return canvas;
};

/** 화면 가득 떨어지는 꽃잎과 단풍. 폭 1300짜리 한 장을 옆으로 이어 붙여서 화면이 넓어도 수가 같다 */
export const falling =
  ({ shape, count, colors, size, fall, drift = 30, wind = 0 }: IFalling): TPropMaker =>
  kit => {
    const random = seeded(97);
    let sprites: HTMLCanvasElement[] | undefined;
    const bits = Array.from({ length: count }, (_, index) => {
      const isNear = index % NEAR_EVERY === 0;
      return {
        x: random() * FALL_TILE,
        y: random() * FALL_TALL,
        phase: random() * TURN,
        speed: (0.7 + random() * 0.6) * (isNear ? 1.7 : 1),
        size: (size[0] + random() * (size[1] - size[0])) * (isNear ? 2.6 : 1.15),
        /** 걸을 때 땅보다 빨리 지나가는 정도 */
        slip: isNear ? 0.5 : 0,
        tint: Math.floor(random() * colors.length),
      };
    });
    return {
      air(ctx, view) {
        const time = kit.now();
        sprites ??= colors.map(tint => leafSpriteOf(shape, tint, kit.isNight));
        ctx.save();
        for (const { x: from, y: high, phase, speed, size: reach, slip, tint } of bits) {
          const y = ((high + time * fall * speed) % FALL_TALL) - 20;
          const at = from + Math.sin(time * 0.8 + phase) * drift + time * wind * speed - view.left * slip;
          const angle = time * 0.9 * speed + phase;
          // 얇은 잎이 팔랑이며 뒤집힌다.
          const flip = 0.3 + 0.7 * Math.abs(Math.sin(time * 1.7 * speed + phase * 2));
          const span = (reach / 12) * (LEAF_SPRITE / 4);
          for (let x = at + Math.ceil((view.left - 30 - at) / FALL_TILE) * FALL_TILE; x < view.right + 30; x += FALL_TILE) {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(angle);
            ctx.scale(1, flip);
            ctx.drawImage(sprites[tint]!, -span, -span, span * 2, span * 2);
            ctx.restore();
          }
        }
        ctx.restore();
      },
    };
  };

/** 밤에만 깜박이며 떠다니는 반딧불이 */
export const fireflies =
  (area: ISceneView, count: number): TPropMaker =>
  kit => {
    const random = seeded(53);
    const flies = Array.from({ length: count }, () => ({
      x: area.left + random() * (area.right - area.left),
      y: area.top + random() * (area.bottom - area.top),
      phase: random() * TURN,
      pace: 0.4 + random() * 0.5,
    }));
    return {
      lights(ctx, darkness) {
        if (!kit.isNight || darkness < 0.05) return;
        const time = kit.now();
        for (const fly of flies) {
          const blink = Math.max(0, Math.sin(time * 1.3 * fly.pace + fly.phase));
          if (blink < 0.05) continue;
          const x = fly.x + Math.sin(time * fly.pace + fly.phase) * 46;
          const y = fly.y + Math.cos(time * fly.pace * 1.4 + fly.phase * 2) * 24;
          glow(ctx, x, y, 24, "226, 255, 150", blink * 0.95);
          ctx.fillStyle = `rgba(250, 255, 200, ${blink})`;
          ctx.beginPath();
          ctx.arc(x, y, 2.4, 0, TURN);
          ctx.fill();
        }
      },
    };
  };
