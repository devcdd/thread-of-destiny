import { statureOf } from "@/features/pet/stature";
import { cellWidth, type IBoard } from "./board";
import { reseed, rest } from "./clock";
import { PLAIN } from "./looks";
import type { ICrop, TStudio } from "./studio";
import { WORLD } from "./world";

/** 만나기에 사는 동물을 크게 보는 판. 첫 칸은 사람 옆에 세워 크기를 견주고, 나머지 칸은 쳐다보기와 딴짓, 쓰다듬는 동안을 차례로 늘어놓는다 */

const COLUMNS = 8;
const HEIGHT = 190;
/** 장소의 바닥 가운데쯤에 선 사람의 배율(venuePlans의 SCALE) */
const PERSON = 0.56;

const loadCritters = (draft: string | undefined) => import(/* @vite-ignore */ `/src/features/pet/meet/critters/index.ts${draft ? `?draft=${draft}` : ""}`) as Promise<typeof import("@/features/pet/meet/critters")>;

/** 조명 없이 구운 그림만 보는 판이라 painter를 거치지 않는다 */
const sketch = ({ left, top, width, height }: ICrop, ratio: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(width * ratio), height: Math.round(height * ratio) });
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#c8dcb0";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(ratio, 0, 0, ratio, -left * ratio, -top * ratio);
  draw(ctx);
  return canvas;
};

const shootBeside = (studio: TStudio, ratio: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
  const { pet } = studio;
  const width = cellWidth(COLUMNS);
  const zoom = 1.36;
  return sketch({ left: -width / zoom / 2 - 14, top: -HEIGHT / zoom + 9, width: width / zoom, height: HEIGHT / zoom }, zoom * ratio, ctx => {
    const actor = pet.createActor({ x: -44, ground: -3 });
    actor.setStature(statureOf(PLAIN.male.height));
    actor.setStill(true);
    actor.update(0.1, { ...WORLD, left: -99, right: 99, back: -99, front: 99, scaleAt: () => PERSON });
    pet.drawFigure(ctx, pet.figureOf(PLAIN.male), actor.pose, actor.place);
    draw(ctx);
  });
};

/** 걷거나 헤엄쳐 다니는 동물 */
const WALKERS: ReadonlySet<string> = new Set(["chick", "crab", "duck"]);

/** 나는 새와 나비, 튀어 오른 물고기를 한 줄에 늘어놓는 줄의 이름 */
const FLYERS = "flyers";

const shootFlyers = (board: IBoard, studio: TStudio, { createStamp, drawBird, drawButterfly, drawFish }: Awaited<ReturnType<typeof loadCritters>>) => {
  const ratio = devicePixelRatio;
  const width = cellWidth(COLUMNS);
  const shoot = (id: string, zoom: number, draw: (ctx: CanvasRenderingContext2D, stamp: ReturnType<ReturnType<typeof createStamp>>) => void) => {
    const stampOf = createStamp(zoom * ratio);
    board.add(studio, `flyers-${id}`, id, sketch({ left: -width / zoom / 2, top: -HEIGHT / zoom / 2, width: width / zoom, height: HEIGHT / zoom }, zoom * ratio, ctx => draw(ctx, stampOf(ctx))));
  };
  for (const flap of [1, 0.4, -0.1, -0.8]) shoot(`gull${flap}`, 2.9, (ctx, stamp) => drawBird(ctx, stamp, "gull", 0, 0, 1, flap));
  for (const flap of [0.8, -0.6]) shoot(`bluebird${flap}`, 2.9, (ctx, stamp) => drawBird(ctx, stamp, "bluebird", 0, 0, 1, flap));
  for (const fold of [0, 0.5, 1]) shoot(`butterfly${fold}`, 6, (ctx, stamp) => drawButterfly(ctx, stamp, "#f6cf5f", 0, 0, fold, 0.3));
  for (const index of [0, 1, 2]) shoot(`fish${index}`, 4, (ctx, stamp) => drawFish(ctx, stamp, index, index - 1));
};

export const paintCritters = async (board: IBoard) => {
  board.title("만나기의 동물");
  const ratio = devicePixelRatio;
  const width = cellWidth(COLUMNS);
  const loaded = new Map(await Promise.all(board.studios.map(async studio => [studio, await loadCritters(studio.draft)] as const)));
  for (const name of board.rows ?? [...Object.keys(loaded.get(board.studios[0]!)!.CRITTERS), FLYERS]) {
    board.section(name);
    if (name === FLYERS) {
      for (const studio of board.studios) shootFlyers(board, studio, loaded.get(studio)!);
      continue;
    }
    for (const studio of board.studios) {
      const { CRITTERS, createMind, createCritterPose } = loaded.get(studio)!;
      const critter = CRITTERS[name as keyof typeof CRITTERS];
      if (!critter) throw new Error(`없는 동물이에요: ${name}`);
      reseed();
      const middle = ((critter.span[0] + critter.span[1]) / 2) * critter.k;
      const zoom = Math.min(6, 150 / (critter.tall * critter.k), (width * 0.9) / ((critter.span[1] - critter.span[0]) * critter.k));
      const pose = createCritterPose(critter, zoom * ratio);
      const beside = createCritterPose(critter, 1.36 * ratio);
      board.add(studio, `${name}-size`, "사람 옆", shootBeside(studio, ratio, ctx => beside(ctx, createMind({ ...critter.mind, seed: 1, isStill: true }))));
      const shoot = (id: string, caption: string, mind: ReturnType<typeof createMind>, gait?: Parameters<typeof pose>[2]) =>
        board.add(
          studio,
          `${name}-${id}`,
          caption,
          sketch({ left: middle - width / zoom / 2, top: -(HEIGHT - 18) / zoom, width: width / zoom, height: HEIGHT / zoom }, zoom * ratio, ctx => pose(ctx, mind, gait)),
        );
      const AT = { x: 0, ground: 700 };
      const run = (mind: ReturnType<typeof createMind>, seconds: number, x?: number) => {
        for (let t = 0; t < seconds; t += 1 / 60) mind.update(1 / 60, AT, x === undefined ? [] : [{ x, ground: 700 }]);
        return mind;
      };
      const quiet = (isStill = true) => createMind({ ...critter.mind, seed: 3, isStill });
      shoot("left", "왼쪽을 본다", run(quiet(), 1.2, -60));
      shoot("right", "오른쪽을 본다", run(quiet(), 1.2, 60));
      if (WALKERS.has(name)) for (const step of [0, 1, 2, 3]) shoot(`walk${step}`, `가는 걸음 ${step + 1}`, run(quiet(), 1), { phase: (step / 4) * Math.PI * 2, pace: 1 });
      // 딴짓마다 가운데쯤을 두 장 찍는다. 자주 하게 하려고 같은 딴짓을 여러 번 적은 동물도 있다.
      for (const idle of critter.mind.idles.filter((each, index, all) => all.findIndex(({ name }) => name === each.name) === index)) {
        const mind = createMind({ ...critter.mind, idles: [idle], rest: [99, 99], seed: 5 });
        for (let waited = 0; waited < 100 && !mind.isIdling; waited += 1 / 60) run(mind, 1 / 60);
        for (const share of [0.36, 0.62]) {
          run(mind, idle.seconds * share - mind.since(idle.name));
          shoot(`${idle.name}-${share}`, `${idle.name} ${Math.round(share * 100)}%`, mind);
        }
      }
      if (critter.touch) {
        const mind = run(quiet(), 1, -46);
        mind.stroke(1.5, -1);
        let time = 0;
        for (const at of [0.15, 0.4, 0.8, 1.2, 1.9, 3.2]) {
          run(mind, at - time, -46);
          time = at;
          shoot(`pet-${at}`, `쓰다듬은 지 ${at}초`, mind);
        }
      }
      await rest();
    }
  }
};
