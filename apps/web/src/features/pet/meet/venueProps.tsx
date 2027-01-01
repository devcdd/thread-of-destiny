import type { ReactNode } from "react";
import { canvasOf } from "@/features/pet/gpu/lightOnce";
import { drawSoftly } from "@/features/pet/gpu/soften";
import { springTo, type ISpring, type IWorld } from "@/features/pet/actor";
import type { IKeepsakeCounts } from "./keepsakes";
import type { TStillKiln } from "./stillKiln";
import { Campfire, POND, SWING_ROPE, SwingFrame, SwingSeat } from "./venueArt";
import { Butterfly, Crab, Duck } from "./venueArtCritters";
import { seeded } from "./random";
import { drawPiece, flat, glow, runsOf, stand, type IDrawable, type IGlow, type ILook, type IPiece, type ISceneView } from "./venuePieces";
import type { ISeat, ISpotAt, IToy, IVenue } from "./venues";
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
  /** 뒤늦게 온 상대에게 넘겨줄 지금 상태 */
  state?: () => number;
}

export interface IProp {
  toys?: Record<string, IToyPlay>;
  update?: (dt: number, world: IWorld) => void;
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
  setKeepsakes?: (counts: IKeepsakeCounts, world?: IWorld) => void;
}

export interface IPropKit {
  venue: IVenue;
  look: ILook;
  isNight: boolean;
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

/** 만질 때마다 한 단계씩 자라고, 다 자란 뒤에 만지면 처음으로 돌아가는 것. 모래성과 눈사람이다 */
export const staged =
  (id: string, stages: readonly ReactNode[], doneVerb: string, shadows: readonly [first: number, rest: number] = [20, 40]): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const pieces = stages.map((node, index) => stand(node, toy.x, toy.ground, shadows[index ? 1 : 0]));
    let stage = 0;
    return {
      toys: {
        [id]: {
          verb: () => (stage === pieces.length - 1 ? doneVerb : toy.verb),
          roll: () => (stage + 1) % pieces.length,
          apply(value, world) {
            stage = ((Math.round(value) % pieces.length) + pieces.length) % pieces.length;
            if (stage === 0) for (const side of [-1, 0, 1]) world.emit("dust", toy.x + side * 26, toy.ground - 20, { vx: side * 50 });
            else world.emit("sparkle", toy.x, toy.ground - 40 - stage * 14);
          },
          state: () => stage,
        },
      },
      drawables: () => [{ ground: toy.ground, draw: ctx => drawPiece(ctx, kit.kiln, pieces[stage]!, kit.now()) }],
    };
  };

const UNLIT: ReadonlySet<string> = new Set(["flame", "flame-b"]);

/** 모닥불. 켜 두면 불티가 오르고 둘레가 밝아진다 */
export const campfire =
  (id: string): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const piece = stand(<Campfire />, toy.x, toy.ground, 30);
    let isLit = false;
    let sparkIn = 0;
    return {
      toys: {
        [id]: {
          verb: () => (isLit ? "불 끄기" : toy.verb),
          roll: () => (isLit ? 0 : 1),
          apply(value, world) {
            isLit = value > 0;
            world.emit(isLit ? "sparkle" : "dust", toy.x, toy.ground - 60);
          },
          state: () => (isLit ? 1 : 0),
        },
      },
      update(dt, world) {
        if (!isLit) return;
        sparkIn -= dt;
        if (sparkIn > 0) return;
        sparkIn = 0.5;
        world.emit("sparkle", toy.x + (world.random() - 0.5) * 30, toy.ground - 48, { vy: -90, size: 0.5 });
      },
      drawables: () => [{ ground: piece.ground, draw: ctx => drawPiece(ctx, kit.kiln, piece, kit.now(), isLit ? undefined : UNLIT) }],
      glows: darkness => (isLit ? [{ x: toy.x, y: toy.ground - 38, ground: toy.ground, r: 190 + Math.sin(kit.now() * 9) * 10, tint: "255, 170, 90", strength: 0.3 + darkness * 0.6 }] : []),
    };
  };

/** 주우면 없어졌다가 seconds 뒤에 다시 생기는 것. 그림은 놀 것과 같은 id로 세워 둔다 */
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
          world.emit("star", toy.x, toy.ground - 24, { vy: -220 });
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
          if (piece) piece.isHidden = gone.has(id);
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
    return {
      toys: {
        [id]: {
          roll: world => Math.round((world.random() - 0.5) * 260),
          apply(value, world) {
            ripples.add(toy.x + value, toy.ground + ((value * 7) % 30));
            world.emit("bubble", toy.x + value, toy.ground - 6, { size: 0.7 });
            world.emit("note", toy.x + Math.cos(kit.now() * 0.22) * 130, toy.ground - 26, { size: 0.8 });
          },
        },
      },
      update: dt => ripples.update(dt),
      ground: ctx => paintPool(ctx, { x: toy.x, y: toy.ground, ...POND, shallow: "#a6e6dc", deep: "#3f9fd2" }, kit.now(), kit.isNight),
      back: ctx => ripples.draw(ctx),
    };
  };

/** 물 위를 맴도는 오리들. at은 맴도는 가운데, reach는 좌우와 앞뒤로 벗어나는 거리다 */
export const ducks =
  (at: ISpotAt, bodies: readonly string[], reach: readonly [side: number, depth: number] = [130, 26]): TPropMaker =>
  kit => {
    const flock = bodies.map((body, index) => ({ inks: runsOf(<Duck body={body} />).inks, phase: index * 2.6 }));
    return {
      drawables: () =>
        flock.map(({ inks, phase }) => {
          const time = kit.now();
          const x = at.x + Math.cos(time * 0.22 + phase) * reach[0];
          const y = at.ground - 2 + Math.sin(time * 0.44 + phase) * reach[1];
          return {
            ground: y,
            draw: ctx => {
              const side = Math.sin(time * 0.22 + phase) < 0 ? 1 : -1;
              const bob = Math.sin(time * 3 + phase) * 1.5;
              ctx.save();
              ctx.translate(x, y);
              ctx.save();
              ctx.globalAlpha *= 0.26;
              ctx.transform(side, 0, Math.sin(time * 2.2 + phase) * 0.05, -0.72, 0, -bob);
              kit.kiln.draw(ctx, inks);
              ctx.restore();
              // 헤엄치는 뒤로 벌어지는 물살
              ctx.lineCap = "round";
              for (let i = 0; i < 3; i++) {
                const t = (time * 0.5 + i / 3) % 1;
                ctx.strokeStyle = `rgba(255, 255, 255, ${Math.sin(t * Math.PI) * 0.5})`;
                ctx.lineWidth = 1.7;
                ctx.beginPath();
                ctx.ellipse(-side * (4 + t * 22), 1, 17 + t * 16, 4 + t * 4, 0, side > 0 ? Math.PI - 1.1 : -1.1, side > 0 ? Math.PI + 1.1 : 1.1);
                ctx.stroke();
              }
              ctx.translate(0, bob);
              ctx.scale(side, 1);
              kit.kiln.draw(ctx, inks);
              ctx.restore();
            },
          };
        }),
    };
  };

/** 꽃밭 위를 나는 나비들 */
export const butterflies =
  (at: { x: number; y: number }, colors: readonly string[]): TPropMaker =>
  kit => {
    const swarm = colors.map((color, index) => ({ piece: flat(<Butterfly color={color} />, 0, 0), phase: index * 2.1 }));
    return {
      front(ctx, view) {
        const time = kit.now();
        for (const [index, { piece, phase }] of swarm.entries()) {
          const x = at.x + Math.sin(time * 0.5 + phase) * 150 + Math.sin(time * 1.3 + phase) * 30;
          const y = at.y + Math.cos(time * 0.7 + phase * 1.7) * 44 - index * 12;
          if (x > view.left - 30 && x < view.right + 30) drawPiece(ctx, kit.kiln, { ...piece, x, y }, time + phase);
        }
      },
    };
  };

/** from과 to 사이를 오가는 것. 게와 병아리다. isTurning이면 돌아올 때 몸을 돌린다 */
export const pacer =
  (node: ReactNode, from: number, to: number, ground: number, pace = 26, isTurning = false): TPropMaker =>
  kit => {
    const piece = stand(node, 0, 0);
    return {
      drawables: () => {
        const lap = (kit.now() * pace) % ((to - from) * 2);
        const isBack = lap > to - from;
        const x = from + (isBack ? (to - from) * 2 - lap : lap);
        return [
          {
            ground,
            draw(ctx) {
              ctx.save();
              ctx.translate(x, ground);
              if (isTurning && isBack) ctx.scale(-1, 1);
              drawPiece(ctx, kit.kiln, { ...piece, x: 0, y: 0, ground: 0 }, kit.now() + from);
              ctx.restore();
            },
          },
        ];
      },
    };
  };

export const crab = (from: number, to: number, ground: number) => pacer(<Crab />, from, to, ground);

/** 쓰다듬으면 움찔하고 좋아하는 동물. 그림은 놀 것과 같은 id로 세워 둔다 */
export const pet =
  (id: string): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const squash: ISpring = { p: 0, v: 0 };
    const piece = kit.piece(id);
    if (piece) piece.squash = squash;
    return {
      toys: {
        [id]: {
          apply(_, world) {
            squash.v -= 2.6;
            world.emit("heart", toy.x - 8, toy.ground - 70);
            world.emit("note", toy.x + 16, toy.ground - 60, { size: 0.8 });
          },
        },
      },
      update: dt => springTo(squash, 0, 3.4, 0.22, dt),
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
              ctx.translate(seat.x + offset, foot - 248);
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

const leafSpriteOf = (shape: string, tint: string, isNight: boolean, isNear: boolean) => {
  const canvas = canvasOf(LEAF_SPRITE, LEAF_SPRITE);
  const pen = canvas.getContext("2d")!;
  const path = new Path2D(shape);
  pen.translate(LEAF_SPRITE / 2, LEAF_SPRITE / 2);
  pen.scale(2, 2);
  pen.fillStyle = tint;
  pen.fill(path);
  const shine = pen.createLinearGradient(-6, -10, 6, 12);
  shine.addColorStop(0, "rgba(255, 255, 255, 0.5)");
  shine.addColorStop(0.5, "rgba(255, 255, 255, 0)");
  shine.addColorStop(1, "rgba(120, 40, 80, 0.2)");
  pen.fillStyle = shine;
  pen.fill(path);
  pen.strokeStyle = "rgba(110, 50, 70, 0.32)";
  pen.lineWidth = 0.8;
  pen.stroke(path);
  if (isNight) {
    pen.globalCompositeOperation = "source-atop";
    pen.fillStyle = "rgba(52, 60, 150, 0.42)";
    pen.fillRect(-LEAF_SPRITE, -LEAF_SPRITE, LEAF_SPRITE * 2, LEAF_SPRITE * 2);
  }
  if (!isNear) return canvas;
  const soft = canvasOf(LEAF_SPRITE, LEAF_SPRITE);
  const ctx = soft.getContext("2d")!;
  drawSoftly(ctx, 4.4, (x, y) => ctx.drawImage(canvas, x, y));
  return soft;
};

/** 화면 가득 떨어지는 꽃잎과 단풍. 폭 1300짜리 한 장을 옆으로 이어 붙여서 화면이 넓어도 수가 같다 */
export const falling =
  ({ shape, count, colors, size, fall, drift = 30, wind = 0 }: IFalling): TPropMaker =>
  kit => {
    const random = seeded(97);
    let sprites: HTMLCanvasElement[][] | undefined;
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
        row: isNear ? 1 : 0,
        tint: Math.floor(random() * colors.length),
      };
    });
    return {
      air(ctx, view) {
        const time = kit.now();
        sprites ??= [false, true].map(isNear => colors.map(tint => leafSpriteOf(shape, tint, kit.isNight, isNear)));
        ctx.save();
        for (const { x: from, y: high, phase, speed, size: reach, slip, row, tint } of bits) {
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
            ctx.globalAlpha = slip ? 0.72 : 1;
            ctx.drawImage(sprites[row]![tint]!, -span, -span, span * 2, span * 2);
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
