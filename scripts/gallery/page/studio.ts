import type { TActor } from "@/features/pet/actor";
import type { IPainter, IStageFrame } from "@/features/pet/painter";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import type { IFurnishedHome } from "@/features/pet/room/homePlan";
import { passTime, rest } from "./clock";
import { WORLD } from "./world";

export type TPainterKind = "gpu" | "2d";

/** 방 그림(360 x 330)의 좌표로 잰, 한 칸에 보일 자리 */
export interface ICrop {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** features/pet의 모듈을 한 벌 불러온다. draft가 있으면 server.mjs의 draftOverlay가 시안 파일을 끼운 다른 한 벌이 온다 */
const loadPet = async (draft: string | undefined) => {
  const from = <T>(file: string) => import(/* @vite-ignore */ `/src/features/pet/${file}${draft ? `?draft=${draft}` : ""}`) as Promise<T>;
  const [actor, expression, canvasPainter, gpuPainter, petStage, stageRoom, stageMarks, rig, home, options, wardrobe, care, ourRoom, roomPlan, homePlan, roomArt, mood, gauges, portrait, crops, homeLife, furnitureUses] = await Promise.all([
    from<typeof import("@/features/pet/actor")>("actor.ts"),
    from<typeof import("@/features/pet/expression")>("expression.ts"),
    from<typeof import("@/features/pet/canvasPainter")>("canvasPainter.ts"),
    from<typeof import("@/features/pet/gpu/gpuPainter")>("gpu/gpuPainter.ts"),
    from<typeof import("@/features/pet/petStage")>("petStage.ts"),
    from<typeof import("@/features/pet/stageRoom")>("stageRoom.ts"),
    from<typeof import("@/features/pet/stageMarks")>("stageMarks.ts"),
    from<typeof import("@/features/pet/rig")>("rig.ts"),
    from<typeof import("@/features/pet/home")>("home.ts"),
    from<typeof import("@/features/pet/options")>("options.ts"),
    from<typeof import("@/features/pet/wardrobe")>("wardrobe.ts"),
    from<typeof import("@/features/pet/careActions")>("careActions.tsx"),
    from<typeof import("@/features/pet/room/roomPainter")>("room/roomPainter.ts"),
    from<typeof import("@/features/pet/room/roomPlan")>("room/roomPlan.ts"),
    from<typeof import("@/features/pet/room/homePlan")>("room/homePlan.ts"),
    from<typeof import("@/features/pet/room/roomArt")>("room/roomArt.ts"),
    from<typeof import("@/features/pet/mood")>("mood.ts"),
    from<typeof import("@/features/pet/gauges")>("gauges.ts"),
    from<typeof import("@/features/pet/portraitMount")>("portraitMount.ts"),
    from<typeof import("@/features/pet/crops")>("crops.ts"),
    from<typeof import("@/features/pet/homeLife/homeLife")>("homeLife/homeLife.ts"),
    from<typeof import("@/features/pet/homeLife/furniture")>("homeLife/furniture.ts"),
  ]);
  return { ...actor, ...expression, ...canvasPainter, ...gpuPainter, ...petStage, ...stageRoom, ...stageMarks, ...rig, ...home, ...options, ...wardrobe, ...care, ...ourRoom, ...roomPlan, ...homePlan, ...roomArt, ...mood, ...gauges, ...portrait, ...crops, ...homeLife, ...furnitureUses };
};

/** 셰이더가 다 됐는지는 프레임마다 확인한다. 멈춰 둔 프레임을 기다리는 동안만 돌린다 */
export const withFrames = async <T>(work: Promise<T>) => {
  let isDone = false;
  const finish = () => {
    isDone = true;
  };
  work.then(finish, finish);
  while (!isDone) {
    passTime(16);
    await rest();
  }
  return work;
};

type TFrameParts = Pick<IStageFrame, "actor" | "room" | "marks"> & Partial<Omit<IStageFrame, "view">>;

/** 그림 한 벌과 그것을 그리는 painter 하나. 앱과 같은 painter로 그려서 앱의 화면과 같은 그림이 나온다 */
export const createStudio = async (kind: TPainterKind, draft?: string) => {
  const pet = await loadPet(draft);
  const canvas = document.createElement("canvas");
  const painter: IPainter =
    kind === "gpu"
      ? await withFrames(pet.createGpuPainter(canvas, () => {
          throw new Error("그리다가 GPU를 잃었어요");
        }))
      : pet.createCanvasPainter(canvas);

  /** 지금 canvas에 그려진 것을 칸에 넣을 canvas로 떠 온다. GPU의 그림은 그린 작업이 끝나면 사라져서 바로 떠야 한다. into를 주면 새로 만들지 않고 거기에 뜬다 */
  const snap = (from: HTMLCanvasElement = canvas, into = document.createElement("canvas")) => {
    if (into.width !== from.width || into.height !== from.height) Object.assign(into, { width: from.width, height: from.height });
    const ctx = into.getContext("2d")!;
    ctx.clearRect(0, 0, into.width, into.height);
    ctx.drawImage(from, 0, 0);
    return into;
  };

  const drawSecond = ({ actor, spec }: { actor: TActor; spec: ICharacterSpec }, back: { actor: TActor; spec: ICharacterSpec }) => {
    const ctx = canvas.getContext("2d")!;
    const { place } = actor;
    ctx.fillStyle = "rgba(48, 38, 60, 0.17)";
    ctx.beginPath();
    ctx.ellipse(place.x, actor.ground + 1, 46 * place.scale, 7 * place.scale, 0, 0, Math.PI * 2);
    ctx.fill();
    // 감싸 안은 먼 팔은 뒤에 선 사람의 몸 뒤로 지나가서, 그 팔을 그린 위에 뒤에 선 사람을 다시 그린다.
    const draw = (each: { actor: TActor; spec: ICharacterSpec }, layer?: "far" | "near" | "body") => pet.drawFigure(ctx, pet.figureOf(each.spec), each.actor.pose, each.actor.place, layer);
    draw({ actor, spec }, "far");
    draw(back);
    draw({ actor, spec }, "body");
    draw(back, "near");
  };

  return {
    pet,
    kind,
    draft,
    painter,
    snap,
    canvas,
    /** ratio는 그림 한 칸을 그릴 화소 수다 */
    shoot(crop: ICrop, ratio: number, parts: TFrameParts, into?: HTMLCanvasElement) {
      painter.resize(Math.round(crop.width * ratio), Math.round(crop.height * ratio));
      const frame: IStageFrame = {
        view: { width: crop.width, height: crop.height, ratio, originX: -crop.left, originY: -crop.top },
        scene: "room",
        home: pet.DEFAULT_HOME,
        mate: parts.actor,
        // 창문은 방 왼쪽에만 있어서, 놓인 자리에 따라 칸마다 창이 보였다 말았다 한다.
        windows: [],
        time: 0,
        strolled: 0,
        bed: 0,
        darkness: 0,
        snore: 0,
        isGliding: false,
        isStill: true,
        ...parts,
      };
      // canvas 2D는 방에 한 명만 그린다. 앱에서도 둘이 있는 집은 만나기가 따로 그린다.
      const pair = kind === "2d" && frame.isShared && frame.spec && frame.mateSpec ? [{ actor: frame.actor, spec: frame.spec }, { actor: frame.mate, spec: frame.mateSpec }].sort((a, b) => a.actor.front - b.actor.front) : undefined;
      let isDone = painter.draw(pair ? { ...frame, ...pair[0]! } : frame);
      for (let i = 0; !isDone && i < 5; i++) isDone = painter.draw(frame);
      if (!isDone) throw new Error("그림을 다 굽지 못했어요");
      if (pair) drawSecond(pair[1]!, pair[0]!);
      return snap(canvas, into);
    },
    /** canvas 2D로만 그리는 것을 그린다 */
    sketch(crop: ICrop, ratio: number, draw: (ctx: CanvasRenderingContext2D) => void) {
      painter.resize(Math.round(crop.width * ratio), Math.round(crop.height * ratio));
      const ctx = canvas.getContext("2d")!;
      ctx.setTransform(ratio, 0, 0, ratio, -crop.left * ratio, -crop.top * ratio);
      draw(ctx);
      return snap();
    },
  };
};

export type TStudio = Awaited<ReturnType<typeof createStudio>>;

const boxOfCrop = ({ left, top, width, height }: ICrop) => ({ left, right: left + width, top, bottom: top + height });

/** 빈 방 배경을 그려 둔다. GPU로 그릴 때는 셰이더가 벽을 그려서 굽지 않는다 */
export const roomOf = ({ pet, kind }: TStudio, crop: ICrop, ratio: number) => {
  const room = pet.createRoom();
  room.setBaked(kind === "2d");
  room.set({ box: boxOfCrop(crop), ratio }, pet.DEFAULT_HOME, { kind: "clear", night: false }, false);
  return room;
};

/** 각자의 집에 가구를 놓는다. shoot에 parts를 그대로 넘기면 앱의 돌보기 화면과 같은 순서로 그린다 */
export const houseOf = ({ pet, kind }: TStudio, crop: ICrop, ratio: number, home: IFurnishedHome, night = false) => {
  const house = pet.createRoomPainter(pet.HOME_ROOM);
  house.setBaked(kind === "2d");
  house.resize(ratio, boxOfCrop(crop));
  house.set({ look: pet.lookOf(home), items: pet.itemsIn(home) }, { kind: "clear", night }, false);
  // canvas 2D는 한 번 움직일 때마다 가구를 한 가지씩 입체로 굽는다.
  if (kind === "2d") for (const _ of house.placed) house.update(1 / 60, WORLD);
  const { drawBack, drawables, drawCeiling, drawLights } = house;
  return { house, parts: { room: house.shell, home, placed: house.placedOnGpu(true), interior: { drawBack, drawables, drawCeiling, drawLights } } };
};
