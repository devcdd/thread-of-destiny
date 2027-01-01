import type { ISpring } from "@/features/pet/actor";
import { springTo } from "@/features/pet/timing";
import { daylightOf } from "@/features/pet/meet/skyPainter";
import { castOn, contactShadow, type ISceneView } from "@/features/pet/meet/venuePieces";
import type { IPropKit, TPropMaker } from "@/features/pet/meet/venueProps";
import type { ISpotAt } from "@/features/pet/meet/venues";
import { CRITTERS, duckOf, type TCritterId } from "./index";
import { drawBird, drawButterfly, flapOf } from "./flyers";
import { createMind, PET_SECONDS, type TMind } from "./mind";
import { carriedBy, createPen } from "./puppet";
import type { ICritter, IGait } from "./types";

/** 장소에 동물을 놓는 prop. 그림은 부위마다 kiln으로 구워 찍어서 나무나 집처럼 조명과 어둠을 받는다 */

type TSide = -1 | 1;

const isNear = (view: ISceneView, x: number, reach = 60) => x > view.left - reach && x < view.right + reach;

/** 몸이 물에 잠긴 자리를 감싸는 잔물결. 앞쪽 물이 몸의 아랫단을 조금 덮는다 */
const drawWaterline = (ctx: CanvasRenderingContext2D, x: number, reach: number, { time, breath }: TMind) => {
  ctx.lineCap = "round";
  for (const [wide, alpha, dy] of [[1, 0.8, 0], [1.16, 0.4, 2]] as const) {
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(x, -0.5 + dy, reach * (wide + breath * 0.02), 5.4 * wide, 0, 0.1 + Math.sin(time * 0.9) * 0.08, Math.PI - 0.12 + Math.sin(time * 0.7) * 0.08);
    ctx.stroke();
  }
};

const createBody = (kit: IPropKit, critter: ICritter) => {
  const hasSun = daylightOf(kit.look.sky) !== "cloudy";
  const [middle, reach] = critter.shadow ?? [0, 0];
  const touchesAt = middle * critter.k;
  const rx = reach * critter.k;
  return {
    draw(ctx: CanvasRenderingContext2D, { x, ground }: ISpotAt, turn: number, mind: TMind, gait?: IGait) {
      if (rx) contactShadow(ctx, x + touchesAt * turn, ground + 1, rx * 1.2, Math.max(3, rx * 0.26), 0.34);
      ctx.save();
      ctx.translate(x, ground);
      if (turn !== 1) ctx.scale(turn, 1);
      critter.draw(createPen(ctx, critter.k, inks => kit.kiln.draw(ctx, inks)), mind, gait);
      if (critter.ripple) drawWaterline(ctx, critter.ripple[0] * critter.k, critter.ripple[1] * critter.k, mind);
      ctx.restore();
    },
    /** 바닥에 드리운 그림자. 움직이는 부위를 따로 눕히면 겹친 데가 짙어져서 멈춰 선 모습 한 장을 쓴다 */
    cast(ctx: CanvasRenderingContext2D, { x, ground }: ISpotAt, turn: number) {
      if (!hasSun || !rx) return;
      const inks = critter.still();
      if (kit.kiln.warm(inks, false, false)) castOn(ctx, x, ground, () => {
        ctx.scale(turn, 1);
        kit.kiln.drawShadow(ctx, inks);
      });
    },
  };
};

/**
 * 쓰다듬으면 좋아하는 동물. 놀 것과 같은 자리에 선다.
 * 놀 것의 값이 1보다 크면 그만큼의 시간(초) 동안 쓰다듬는 것으로 본다. 안무가 손을 대고 있는 시간을 넘길 때 쓴다
 */
export const pet =
  (id: string, critterId: TCritterId, side: TSide = 1): TPropMaker =>
  kit => {
    const toy = kit.toy(id);
    const critter: ICritter = CRITTERS[critterId];
    const body = createBody(kit, critter);
    // 거꾸로 세운 동물은 그림을 뒤집어 그려서 보는 쪽도 뒤집어 알려 준다.
    const mirrored = ({ x, ground }: ISpotAt): ISpotAt => ({ x: toy.x + (x - toy.x) * side, ground });
    const mind = createMind({ ...critter.mind, seed: toy.x + toy.ground, isStill: kit.isStill });
    let people: readonly ISpotAt[] = [];
    /** 쓰다듬는 동안 하나씩 떠오를 표시와 남은 시간 */
    const marks: { kind: "heart" | "note"; dx: number; after: number }[] = [];
    return {
      toys: {
        [id]: {
          tell: () => mind.greet(),
          touch(part) {
            if (part === "reel") return undefined;
            const [x, y] = carriedBy(critter.limbs?.(mind)[part] ?? [], critter.touch?.[part] ?? [0, 0]);
            return { x: toy.x + x * critter.k * side, y: toy.ground + y * critter.k };
          },
          apply(value) {
            const seconds = value > 1 ? value : PET_SECONDS;
            const from = mind.sideOf(toy, people);
            mind.stroke(seconds, from);
            // 허리를 숙인 사람의 얼굴을 가리지 않게 반대쪽으로 띄운다.
            const away = -from * side;
            marks.length = 0;
            marks.push({ kind: "heart", dx: away * 16, after: 0.35 }, { kind: "note", dx: away * 28, after: 0.35 + seconds * 0.4 }, { kind: "heart", dx: away * 20, after: seconds });
          },
        },
      },
      update(dt, world, next = []) {
        people = next.map(mirrored);
        mind.update(dt, toy, people);
        for (const mark of marks) {
          mark.after -= dt;
          if (mark.after <= 0) world.emit(mark.kind, toy.x + mark.dx, toy.ground - critter.tall * critter.k - 8, { size: 0.6, vx: Math.sign(mark.dx) * 8, vy: -46 });
        }
        for (let index = marks.length - 1; index >= 0; index--) if (marks[index]!.after <= 0) marks.splice(index, 1);
      },
      back(ctx, view) {
        if (isNear(view, toy.x, 120)) body.cast(ctx, toy, side);
      },
      drawables: view => (isNear(view, toy.x) ? [{ ground: toy.ground, draw: ctx => body.draw(ctx, toy, side, mind) }] : []),
    };
  };

interface IPace {
  critter: TCritterId;
  from: number;
  to: number;
  ground: number;
  /** 1초에 가는 거리 */
  pace: number;
  /** 한 걸음에 가는 거리 */
  stride: number;
  /** 가는 쪽으로 몸을 돌린다. 게는 옆으로 걸어서 돌리지 않는다 */
  isTurning: boolean;
}

/** from과 to 사이를 오가는 동물. 가끔 멈춰 서서 딴짓을 하고, 사람이 바짝 다가오면 걸음을 재촉한다 */
const pacer =
  ({ critter: critterId, from, to, ground, pace, stride, isTurning }: IPace): TPropMaker =>
  kit => {
    const critter: ICritter = CRITTERS[critterId];
    const body = createBody(kit, critter);
    const mind = createMind({ ...critter.mind, seed: from + ground, isStill: kit.isStill });
    const at = { x: from + (to - from) * (((from + ground) * 0.37) % 1), ground };
    let heading: TSide = 1;
    const turn: ISpring = { p: 1, v: 0 };
    const gait = { phase: 0, pace: 0 };
    return {
      update(dt, _, people = []) {
        const isCrowded = people.some(each => Math.abs(each.x - at.x) < 44 && Math.abs(each.ground - ground) < 40);
        mind.update(dt, at, people);
        if (at.x >= to) heading = -1;
        if (at.x <= from) heading = 1;
        const want = kit.isStill || (mind.isIdling && !isCrowded) ? 0 : isCrowded ? 1.9 : 1;
        gait.pace += (want - gait.pace) * Math.min(1, dt * 7);
        at.x += heading * pace * gait.pace * dt;
        gait.phase += ((pace * gait.pace * dt) / stride) * Math.PI;
        springTo(turn, isTurning ? heading : 1, 3, 1, dt);
      },
      back(ctx, view) {
        if (isNear(view, at.x)) body.cast(ctx, at, turn.p < 0 ? -1 : 1);
      },
      // 돌아설 때 몸이 종잇장처럼 얇아지지 않게 한다.
      drawables: view => (isNear(view, at.x) ? [{ ground, draw: ctx => body.draw(ctx, at, Math.sign(turn.p || 1) * Math.max(0.45, Math.abs(turn.p)), mind, gait) }] : []),
    };
  };

export const chick = (from: number, to: number, ground: number, pace: number) => pacer({ critter: "chick", from, to, ground, pace, stride: 3.4, isTurning: true });
export const crab = (from: number, to: number, ground: number) => pacer({ critter: "crab", from, to, ground, pace: 20, stride: 4.4, isTurning: false });

/** 오리가 1초에 맴도는 각도(라디안) */
const TURNING = 0.22;

/** 물 위를 맴도는 오리들. at은 맴도는 가운데, reach는 좌우와 앞뒤로 벗어나는 거리다 */
export const ducks =
  (at: ISpotAt, bodies: readonly string[], reach: readonly [side: number, depth: number] = [130, 26]): TPropMaker =>
  kit => {
    const flock = bodies.map((color, index) => {
      const critter = duckOf(color);
      return { critter, mind: createMind({ ...critter.mind, seed: at.x + index * 7, isStill: kit.isStill }), time: (index * 2.6) / TURNING, gait: { phase: index * 2, pace: 1 }, x: at.x, ground: at.ground, side: 1 as TSide };
    });
    const swim = (duck: (typeof flock)[number], index: number) => {
      // 박자가 같으면 함께 도는 것처럼 보여서 앞뒤로 오가는 때를 조금씩 어긋나게 한다.
      duck.x = at.x + Math.cos(duck.time * TURNING) * reach[0];
      duck.ground = at.ground - 2 + Math.sin(duck.time * TURNING * 2 + index * 0.9) * reach[1];
      duck.side = Math.sin(duck.time * TURNING) < 0 ? 1 : -1;
    };
    flock.forEach(swim);
    return {
      update(dt, _, people = []) {
        flock.forEach((duck, index) => {
          duck.mind.update(dt, duck, people);
          duck.gait.pace += ((kit.isStill ? 0 : duck.mind.isIdling ? 0.12 : 1) - duck.gait.pace) * Math.min(1, dt * 2);
          duck.time += dt * duck.gait.pace;
          duck.gait.phase += dt * duck.gait.pace * 5.4;
          swim(duck, index);
        });
      },
      drawables: view =>
        flock
          .filter(({ x }) => isNear(view, x))
          .map(({ critter, mind, gait, x, ground, side }) => ({
            ground,
            draw: ctx => {
              const time = mind.time;
              const bob = mind.breath * 0.9;
              ctx.save();
              ctx.translate(x, ground);
              ctx.save();
              ctx.globalAlpha *= 0.26 * (1 - mind.doing("dip") * 0.7);
              ctx.transform(side, 0, Math.sin(time * 2.2) * 0.05, -0.72, 0, -bob);
              kit.kiln.draw(ctx, critter.still());
              ctx.restore();
              // 헤엄치는 뒤로 벌어지는 물살
              ctx.lineCap = "round";
              for (let i = 0; i < 3; i++) {
                const t = (time * 0.5 + i / 3) % 1;
                ctx.strokeStyle = `rgba(255, 255, 255, ${Math.sin(t * Math.PI) * 0.5 * (0.35 + 0.65 * gait.pace)})`;
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.ellipse(-side * (3 + t * 16), 1, 13 + t * 12, 3 + t * 3, 0, side > 0 ? Math.PI - 1.1 : -1.1, side > 0 ? Math.PI + 1.1 : 1.1);
                ctx.stroke();
              }
              ctx.translate(0, bob);
              ctx.scale(side, 1);
              critter.draw(createPen(ctx, critter.k, inks => kit.kiln.draw(ctx, inks)), mind, gait);
              ctx.restore();
            },
          })),
    };
  };

/** 꽃밭 위를 나는 나비들. 몇 번 치고는 날개를 펴고 미끄러져서 길이 오르락내리락한다 */
export const butterflies =
  (at: { x: number; y: number }, colors: readonly string[]): TPropMaker =>
  kit => ({
    front(ctx, view) {
      const time = kit.now();
      for (const [index, color] of colors.entries()) {
        const phase = index * 2.1;
        const beat = (time * 1.1 + phase) % 1.9;
        const isGliding = beat > 1.35;
        const along = time * 0.5 + phase;
        const x = at.x + Math.sin(along) * 150 + Math.sin(time * 1.3 + phase) * 24;
        const y = at.y + Math.cos(time * 0.7 + phase * 1.7) * 40 - index * 12 + Math.sin((beat / 1.9) * Math.PI * 2) * 7;
        if (!isNear(view, x, 20)) continue;
        const fold = isGliding ? 0.12 : 0.5 - 0.5 * Math.cos(beat * 21);
        drawButterfly(ctx, inks => kit.kiln.draw(ctx, inks), color, x, y, fold, Math.cos(along) * 0.45 + Math.sin(time * 2 + phase) * 0.1);
      }
    },
  });

/** 하늘을 나는 새 한 마리. 구름보다 먼저 그려서, GPU가 비추면 가려진 새까지 구름 위로 비쳐 보인다. 그래서 비추지 않는다 */
export const paintBird = (kit: IPropKit, ctx: CanvasRenderingContext2D, ...bird: Parameters<typeof drawBird> extends [unknown, unknown, ...infer R] ? R : never) => drawBird(ctx, inks => kit.kiln.drawUnlit(ctx, inks), ...bird);
export { flapOf };
