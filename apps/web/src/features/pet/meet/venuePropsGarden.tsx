import { springTo, type ISpring, type IWorld } from "@/features/pet/actor";
import { GARDEN, goalOf, isGrown, isPlantId, PLANT_IDS, plantScaleOf, stageOf, type IGarden, type TGardenNews, type TPlantId, type TPlantStage } from "./garden";
import { CAN_AT, CAN_SCALE } from "./routines/farm";
import { WateringCan } from "./venueArtField";
import { GardenBed, GardenPlants, Produce, SeedSign, SOIL_Y } from "./venueArtGarden";
import { drawPiece, runsOf, stand, type IDrawable, type IPiece } from "./venuePieces";
import type { TPropMaker } from "./venueProps";

/**
 * 목장의 텃밭. 두 화면이 서버에 남은 모습을 저마다 받아 그려서, 다른 놀 것처럼 누른 결과를 주고받지 않는다
 */

/** 물을 주거나 거두는 모습을 보여 줄 때 함께 넘기는 것 */
export interface IGardenPlay {
  world: IWorld;
  news: TGardenNews;
  /** 밭 옆의 캐릭터가 물을 주는 안무를 해서, 물을 뿌릴 때까지 기다렸다가 자란다 */
  isAwaited?: boolean;
  /** 누가 물뿌리개를 들고 있는지 */
  isCanHeld?: () => boolean;
}

/** 안무가 물을 뿌리기를 기다리는 상한(초). 걸어가거나 물을 주다가 다른 데로 가면 이때 저절로 자란다 */
const PATIENCE = 6;

/** 팻말은 밭의 뒤에 세워서, 어느 쪽에 서도 화면에 들어오고 자란 식물에는 가린다 */
const SIGN = { x: -58, y: -26 };
/** 물뿌리개는 밭의 오른쪽 앞에 두고, 물이 나오는 쪽이 밭을 본다 */
const Can = () => (
  <g transform={`scale(${-CAN_SCALE} ${CAN_SCALE})`}>
    <WateringCan />
  </g>
);

/** 거둔 것이 튀어 올랐다가 사라지는 시간(초) */
const TOSS_SECONDS = 1.25;
/** 다 자란 것이 반짝이는 간격(초) */
const GLIMMER = 1.9;

const ease = (t: number) => t * t * (3 - 2 * t);
const within = (t: number, from: number, to: number) => ease(Math.min(1, Math.max(0, (t - from) / (to - from))));

interface IBedLook {
  plant: TPlantId;
  stage: TPlantStage;
  scale: number;
  isWet: boolean;
}

const lookOf = (garden: IGarden): IBedLook => {
  const goal = goalOf(garden);
  return {
    plant: isPlantId(garden.plant) ? garden.plant : PLANT_IDS[0]!,
    stage: stageOf(garden.growth, goal),
    scale: plantScaleOf(garden.growth, goal),
    isWet: garden.watered.mine || garden.watered.partner,
  };
};

export const gardenBed = (): TPropMaker => kit => {
  const toy = kit.toy(GARDEN.toy);
  const can = stand(<Can />, toy.x + CAN_AT.x, toy.ground + CAN_AT.front, 18);
  let garden: IGarden | undefined;
  /** 지금 그리는 모습. 물을 주는 안무가 물을 뿌리기 전까지는 garden보다 늦다 */
  let look: IBedLook | undefined;
  const size: ISpring = { p: 1, v: 0 };
  /** 물을 줬지만 아직 물을 뿌리기 전이라 자라지 않은 것을 기다린 시간(초) */
  let waited: number | undefined;
  /** 물을 줬다는 답보다 상대가 물을 뿌리는 안무가 먼저 왔을 때, 그 답을 더 기다리는 시간(초) */
  let early = 0;
  let isCanHeld: IGardenPlay["isCanHeld"];
  let toss: { t: number; plant: TPlantId } | undefined;
  let glimmer = 0;

  let bed = stand(<GardenBed isWet={false} />, toy.x, toy.ground);
  let sign: IPiece | undefined;

  const show = (next: IGarden) => {
    look = lookOf(next);
    bed = stand(<GardenBed isWet={look.isWet} />, toy.x, toy.ground);
    sign = stand(<SeedSign plant={look.plant} />, toy.x + SIGN.x, toy.ground + SIGN.y, 12);
    return look;
  };

  const settle = (next: IGarden) => void Object.assign(size, { p: show(next).scale, v: 0 });

  const grow = (next: IGarden, world: IWorld) => {
    waited = undefined;
    const before = look?.stage;
    const { stage, scale } = show(next);
    if (stage !== before) Object.assign(size, { p: scale * 0.45, v: 0 });
    for (const side of [-1, 1]) world.emit("sparkle", toy.x + side * 46, toy.ground - 44, { vx: side * 24, vy: -40 });
    if (stage === 3) for (const side of [-1, 0, 1]) world.emit("star", toy.x + side * 50, toy.ground - 70, { vx: side * 50, vy: -120 });
  };

  const drawToss = (ctx: CanvasRenderingContext2D) => {
    if (!toss) return;
    const t = toss.t / TOSS_SECONDS;
    const { inks } = runsOf(<Produce plant={toss.plant} />);
    for (const side of [-1, 0, 1]) {
      ctx.save();
      ctx.globalAlpha *= 1 - within(t, 0.72, 1);
      ctx.translate(toy.x + side * (50 + 26 * t), toy.ground - 30 - (side ? 96 : 128) * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.62));
      ctx.rotate(side * 0.3 * t);
      const k = 0.5 + 0.62 * within(t, 0, 0.3);
      ctx.scale(k, k);
      kit.kiln.draw(ctx, inks);
      ctx.restore();
    }
  };

  return {
    toys: {
      [toy.id]: {
        verb: () => (!garden ? toy.verb : isGrown(garden) ? "거두기" : garden.watered.mine ? "텃밭 보기" : toy.verb),
        // 물 주는 안무가 물을 뿌린 때다. 얼마나 자랐는지는 서버의 답만 따르고, 넘어온 값은 버린다.
        apply(_, world) {
          if (garden && waited !== undefined) grow(garden, world);
          else early = PATIENCE;
        },
      },
    },
    setGarden(next, play) {
      garden = next;
      if (!play) {
        if (waited === undefined) settle(next);
        return;
      }
      const { news, world } = play;
      const isLate = early > 0;
      early = 0;
      isCanHeld = play.isCanHeld;
      if (news.did === "harvest") {
        waited = undefined;
        toss = { t: 0, plant: isPlantId(news.plant) ? news.plant : PLANT_IDS[0]! };
        settle(next);
        Object.assign(size, { p: 0.3, v: 0 });
        for (const dx of [-60, -20, 20, 60]) world.emit("star", toy.x + dx, toy.ground - 50, { vx: dx * 1.4, vy: -150 });
      } else if (!play.isAwaited || isLate) grow(next, world);
      else waited = 0;
    },
    update(dt, world) {
      if (!garden || !look) return;
      early -= dt;
      if (waited !== undefined && (waited += dt) >= PATIENCE) grow(garden, world);
      if (toss && (toss.t += dt) >= TOSS_SECONDS) toss = undefined;
      springTo(size, look.scale, 2.1, 0.42, dt);
      if (look.stage !== 3) return;
      glimmer += dt;
      if (glimmer < GLIMMER) return;
      glimmer = 0;
      world.emit("sparkle", toy.x + (world.random() - 0.5) * 130, toy.ground - 30 - world.random() * 50, { size: 0.9 });
    },
    drawables() {
      const list: IDrawable[] = [
        { ground: toy.ground - 12, draw: ctx => drawPiece(ctx, kit.kiln, bed, kit.now()) },
        { ground: toy.ground + CAN_AT.front, draw: ctx => !isCanHeld?.() && drawPiece(ctx, kit.kiln, can, kit.now()) },
      ];
      // 서버의 답을 받기 전에는 무엇이 심겨 있는지 몰라서 빈 밭만 둔다.
      if (!look) return list;
      const { plant, stage } = look;
      return [
        ...list,
        { ground: toy.ground + SIGN.y, draw: ctx => sign && drawPiece(ctx, kit.kiln, sign, kit.now()) },
        {
          ground: toy.ground,
          draw(ctx) {
            ctx.save();
            ctx.translate(toy.x, toy.ground + SOIL_Y);
            // 밭의 폭은 그대로 두고 식물만 키가 자라게, 옆으로는 덜 늘인다.
            ctx.scale(0.5 + size.p * 0.5, size.p);
            ctx.translate(0, -SOIL_Y);
            kit.kiln.draw(ctx, runsOf(<GardenPlants plant={plant} stage={stage} />).inks);
            ctx.restore();
          },
        },
        { ground: toy.ground + 20, draw: drawToss },
      ];
    },
  };
};
