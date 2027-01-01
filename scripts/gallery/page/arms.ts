import type { IPose } from "@/features/pet/rig";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { cellWidth, type IBoard } from "./board";
import { reseed, rest } from "./clock";
import { PLAIN } from "./looks";
import { roomOf, type ICrop, type TStudio } from "./studio";
import { WORLD } from "./world";

/** 팔의 이음매를 크게 보는 판. 얼굴 아래 상반신만 잘라서 어깨, 겨드랑이, 팔꿈치의 선이 한 줄기로 이어지는지 본다 */

const STAND = { x: 250, ground: 296 };
const CROP: ICrop = { left: 186, top: 148, width: 128, height: 96 };
const COLUMNS = 5;
/** 팔을 든 각과 팔꿈치를 굽힌 각(rad). 굽힌 각이 양수면 아래팔을 바깥으로 올리고 음수면 몸 쪽으로 접는다 */
const ANGLES = [-0.6, -0.2, 0, 0.4, 0.8, 1.2, 1.6, 2, 2.45, 2.9];
const FOLDS = [-2.7, -1.9, -1.1, -0.5, 0, 0.5, 1.1, 1.9, 2.5, 2.8];
/** 옷마다 보는 자세. [든 각, 굽힌 각, 몸이 돌아선 정도]다 */
const POSES: readonly (readonly [number, number, number?])[] = [
  [0, 0],
  [0.45, 0],
  [1.1, 0],
  [1.7, 0],
  [2.6, 0],
  [0.9, 1.5],
  [0.35, -1.9],
  [0.7, -2.5],
  [0.45, 0.3, 1],
];

const armsOf = (angle: number, fold: number, turn = 0): Partial<IPose> => ({ armL: angle, armR: turn ? -angle : angle, foldL: fold, foldR: turn ? -fold : fold, turn });

const createShooter = (studio: TStudio) => {
  const ratio = (cellWidth(COLUMNS) * devicePixelRatio) / CROP.width;
  const { pet } = studio;
  const room = roomOf(studio, CROP, ratio);
  const marks = pet.createMarks();
  return (spec: ICharacterSpec, pose: Partial<IPose>) => {
    reseed();
    const actor = pet.createActor(STAND);
    actor.setStill(true);
    actor.setHolding(pet.holdingOf(spec));
    actor.setMind({ fullness: 80, energy: 80, happiness: 80, staysPut: true, isDown: false });
    actor.update(0.1, WORLD);
    Object.assign(actor.pose, pose);
    return studio.shoot(CROP, ratio, { actor, room, marks, spec: { ...spec, name: "" } });
  };
};

/** 머리카락이 어깨를 가리지 않게 뒷머리 없이 세운다 */
const lookOf = ({ who, looks }: IBoard): ICharacterSpec => ({ ...looks[who], back: undefined, left: undefined, right: undefined });

/** 물건을 든 팔꿈치가 다 접혔다가 반대로 넘어가는 사이를 촘촘하게 본다 */
const HELD_TURNS = [0.6, 0.3, 0, -0.1, -0.2, -0.3, -0.35, -0.4, -0.5, -0.7, -1];

export const paintArmJoints = async (board: IBoard) => {
  board.title("팔 관절");
  const shooters = board.studios.map(createShooter);
  const look = lookOf(board);
  for (const angle of ANGLES) {
    if (board.rows && !board.rows.includes(String(angle))) continue;
    board.section(`든 각 ${angle}`);
    for (const fold of FOLDS)
      for (const [i, studio] of board.studios.entries()) {
        board.add(studio, `${angle}/${fold}`, `굽힘 ${fold}`, shooters[i]!(look, armsOf(angle, fold)));
        await rest();
      }
  }
  if (board.rows && !board.rows.includes("held")) return;
  const held = board.studios[0]!.pet.applyItem({ ...look, back: undefined, left: undefined, right: ["icecream", "#e8695a"] }, "top:sweater");
  board.section("물건을 들고 돌아서는 팔");
  for (const turn of HELD_TURNS)
    for (const [i, studio] of board.studios.entries()) {
      board.add(studio, `held/${turn}`, `${turn}`, shooters[i]!(held, { turn }));
      await rest();
    }
};

export const paintArmTops = async (board: IBoard) => {
  board.title("옷마다 팔 관절");
  const shooters = board.studios.map(createShooter);
  const { pet } = board.studios[0]!;
  const base = { ...PLAIN[board.who], back: undefined };
  for (const [name, label] of Object.entries(pet.TOP_LABELS)) {
    if (board.rows && !board.rows.includes(name)) continue;
    board.section(`${label} (${name})`);
    const look = pet.applyItem(base, `top:${name}`);
    for (const [angle, fold, turn] of POSES)
      for (const [i, studio] of board.studios.entries()) {
        board.add(studio, `${name}/${angle}/${fold}/${turn ?? 0}`, `${angle} / ${fold}${turn ? " 돌아섬" : ""}`, shooters[i]!(look, armsOf(angle, fold, turn)));
        await rest();
      }
  }
};
