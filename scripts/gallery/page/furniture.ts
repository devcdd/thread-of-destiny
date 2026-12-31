import type { TFurnitureZone } from "@/features/pet/home";
import type { IBox } from "@/features/pet/ink";
import type { IBoard } from "./board";
import { reseed, rest } from "./clock";
import { PLAIN } from "./looks";
import { roomOf, type ICrop, type TStudio } from "./studio";
import { WORLD } from "./world";

/** 가구를 하나씩 캐릭터 옆에 세우는 판. 모든 칸의 배율이 같고, 한 줄은 바닥 높이도 같다 */

/** 그림 한 칸의 CSS px. 두 판이 같아야 판끼리도 크기를 견줄 수 있다 */
const SCALE = 0.72;
/** 캐릭터의 가운데에서 가구까지의 거리. 머리의 반 폭보다 조금 넓다 */
const BESIDE = 66;
const MARGIN = 8;
/** 천장에 매단 끈은 이보다 위를 자른다 */
const HIGHEST = -36;

/** 가구 옆에 선 캐릭터와 둘이 다 들어오는 자리 */
export const frameBeside = (box: IBox, top: number, bottom: number) => {
  // 방을 가로지르는 줄은 밑에 세워야 폭이 두 배로 늘지 않는다.
  const isAcross = box.right - box.left > 230 && box.bottom < 150;
  const x = isAcross ? (box.left + box.right) / 2 : box.right + BESIDE;
  const left = Math.min(box.left, x - BESIDE) - MARGIN;
  const right = Math.max(box.right, x + BESIDE) + MARGIN;
  return { x, crop: { left, top, width: right - left, height: bottom - top } satisfies ICrop };
};

export const standAt = ({ pet }: TStudio, x: number, ground: number, scale?: number) => {
  const actor = pet.createActor({ x, ground });
  actor.setStill(true);
  actor.update(0.1, scale === undefined ? WORLD : { ...WORLD, front: 480, scaleAt: () => scale });
  return actor;
};

const SPEC = PLAIN.female;

/** 각자의 집. 자리마다 정해진 데에 정해진 크기로 놓인다 */
const paintHome = async (board: IBoard, zones: readonly TFurnitureZone[]) => {
  const ratio = SCALE * devicePixelRatio;
  const { pet } = board.studios[0]!;
  for (const zone of zones) {
    board.section(pet.ZONE_LABELS[zone]);
    const names = Object.keys(pet.FURNITURE_ZONES).filter(name => pet.FURNITURE_ZONES[name] === zone);
    const boxesOf = (studio: TStudio) => names.map(name => studio.pet.buildItem(name)!.box);
    const top = Math.max(HIGHEST, Math.min(112, ...board.studios.flatMap(boxesOf).map(box => box.top - MARGIN)));
    for (const name of names)
      for (const studio of board.studios) {
        reseed();
        const { x, crop } = frameBeside(studio.pet.buildItem(name)!.box, top, 326);
        const room = roomOf(studio, crop, ratio, [name]);
        // canvas 2D는 한 번 움직일 때마다 가구를 하나씩 입체로 굽는다.
        room.update(1 / 60, WORLD);
        const home = { ...studio.pet.DEFAULT_HOME, furniture: [name] };
        board.add(studio, name, pet.FURNITURE_LABELS[name]!, studio.shoot(crop, ratio, { actor: standAt(studio, x, 296), room, marks: studio.pet.createMarks(), spec: SPEC, home }));
        await rest();
      }
  }
};

/** 우리 방에 놓는 자리. y의 뜻은 roomPlan이 정한다 */
const SPOTS = { floor: 330, small: 330, rug: 360, wall: 96, ceiling: 60 } as const;
const OUR_X = 280;
const OUR_GROUND = 332;
/** 만나기의 우리 방에서 OUR_GROUND에 섰을 때의 배율(venues.ts의 ourRoomOf) */
const OUR_SCALE = 0.75 + (0.25 * (OUR_GROUND - 240)) / (458 - 240);

/** 우리 방. 뒤쪽 자리의 가구를 roomPlan의 배율대로 키워서 놓는다 */
const paintOurs = async (board: IBoard, zones: readonly TFurnitureZone[]) => {
  const ratio = SCALE * devicePixelRatio;
  const { pet } = board.studios[0]!;
  for (const zone of zones) {
    board.section(pet.ZONE_LABELS[zone]);
    const names = Object.keys(pet.FURNITURE_ZONES).filter(name => pet.FURNITURE_ZONES[name] === zone);
    const setups = names.flatMap(name =>
      board.studios.map(studio => {
        const ours = studio.pet.createOurRoom();
        ours.shell.setBaked(studio.kind === "2d");
        const place = studio.pet.placeOf(name);
        ours.set({ ...studio.pet.EMPTY_ROOM, items: [{ id: name, name, x: OUR_X, y: SPOTS[place], flip: false }] }, { kind: "clear", night: false }, false);
        return { name, studio, ours, box: studio.pet.frameOf(ours.placed[0]!) };
      }),
    );
    const top = Math.max(HIGHEST, Math.min(112, ...setups.map(({ box }) => box.top - MARGIN)));
    for (const { name, studio, ours, box } of setups) {
      reseed();
      const { x, crop } = frameBeside(box, top, 374);
      const actor = standAt(studio, x, OUR_GROUND, OUR_SCALE);
      if (studio.kind === "2d") {
        ours.resize(ratio);
        ours.update(1 / 60, WORLD);
      }
      const canvas =
        studio.kind === "gpu"
          ? studio.shoot(crop, ratio, { actor, room: ours.shell, marks: studio.pet.createMarks(), spec: SPEC, placed: ours.placedOnGpu() })
          : studio.sketch(crop, ratio, ctx => {
              ours.drawBack(ctx);
              ours.drawFloor(ctx);
              studio.pet.drawFigure(ctx, studio.pet.figureOf(SPEC), actor.pose, actor.place);
              ours.drawCeiling(ctx);
            });
      board.add(studio, name, pet.FURNITURE_LABELS[name]!, canvas);
      await rest();
    }
  }
};

export const paintFurniture = async (board: IBoard) => {
  board.title("가구, 각자의 집에 놓이는 크기");
  await paintHome(board, board.studios[0]!.pet.FURNITURE_TAB_ZONES);
};
export const paintObjets = async (board: IBoard) => {
  board.title("오브제, 각자의 집에 놓이는 크기");
  await paintHome(board, board.studios[0]!.pet.OBJET_TAB_ZONES);
};
export const paintOurFurniture = async (board: IBoard) => {
  board.title("가구, 우리 방에 놓이는 크기");
  await paintOurs(board, board.studios[0]!.pet.FURNITURE_TAB_ZONES);
};
export const paintOurObjets = async (board: IBoard) => {
  board.title("오브제, 우리 방에 놓이는 크기");
  await paintOurs(board, board.studios[0]!.pet.OBJET_TAB_ZONES);
};
