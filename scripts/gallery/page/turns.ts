import type { IPose } from "@/features/pet/rig";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { cellWidth, type IBoard } from "./board";
import { reseed, rest } from "./clock";
import { DRESSED, PLAIN, WHO_LABELS, type TWho } from "./looks";
import { roomOf, type ICrop, type TStudio } from "./studio";
import { WORLD } from "./world";

/** 몸을 돌린 모습(IPose.turn)을 늘어놓는 판. 돌아선 정도마다, 그리고 옷과 머리마다 한 걸음 내디딘 모습을 본다 */

const COLUMNS = 14;
const CROP: ICrop = { left: 190, top: 104, width: 120, height: 204 };
const ANGLES = [-1, -0.6, -0.3, 0, 0.3, 0.6, 1];
/** 오른쪽으로 걷다가 두 발이 가장 벌어진 때. 왼쪽은 좌우를 뒤집는다 */
const strideOf = (turn: number): Partial<IPose> => {
  const [side, size] = [Math.sign(turn), Math.abs(turn)];
  const [ahead, behind] = [{ x: 20 * turn, y: -3 }, { x: -20 * turn, y: -3 }];
  const swing = 0.45 * turn;
  return { turn, yaw: 0.25 * turn, legL: ahead, legR: behind, rollL: -0.3 * size, rollR: 0.45 * size, kneeL: side, kneeR: side, armL: swing, armR: swing, foldL: -0.3 * turn, foldR: 0.3 * turn };
};

type TPet = TStudio["pet"];
interface IRow {
  id: string;
  label: string;
  cells: (pet: TPet, who: TWho) => (readonly [id: string, label: string, spec: ICharacterSpec, pose: Partial<IPose>])[];
  whos?: TWho[];
}

const wearing = (slot: string, labels: (pet: TPet) => Record<string, string>, turn: number): IRow["cells"] => (pet, who) =>
  Object.entries(labels(pet)).map(([part, label]) => [`${slot}:${part}`, label, pet.applyItem(PLAIN[who], `${slot}:${part}` as Parameters<TPet["applyItem"]>[1]), strideOf(turn)]);

const ROWS: IRow[] = [
  { id: "angles", label: "서서 돌아선 정도", cells: (_, who) => ANGLES.map(turn => [`${turn}`, `turn ${turn}`, DRESSED[who], { turn }]) },
  { id: "stride", label: "내디딘 채 돌아선 정도", cells: (_, who) => ANGLES.map(turn => [`${turn}`, `turn ${turn}`, PLAIN[who], strideOf(turn)]) },
  {
    id: "seated",
    label: "앉고 꿇은 채 돌아선 정도",
    cells: (_, who) =>
      (["sit", "kneel"] as const).flatMap(down =>
        [PLAIN[who], { ...PLAIN[who], bottom: who === "male" ? ["jeans", "#8fa3c4"] : PLAIN.male.bottom }].flatMap((spec, i) => [-1, 0, 0.5, 1].map((turn): ReturnType<IRow["cells"]>[number] => [`${down}${i}:${turn}`, `${down} / turn ${turn}`, spec as typeof PLAIN.male, { turn, [down]: 1 }])),
      ),
  },
  { id: "hair", label: "앞머리", cells: (pet, who) => Object.entries(who === "male" ? pet.HAIR_FRONT_LABELS_MALE : pet.HAIR_FRONT_LABELS).map(([part, label]) => [`hair:${part}`, label, { ...PLAIN[who], hair: [part, PLAIN[who].hair[1]] }, strideOf(1)]) },
  { id: "back", label: "뒷머리", whos: ["female"], cells: (pet, who) => Object.entries(pet.HAIR_BACK_LABELS).map(([part, label]) => [`back:${part}`, label, { ...PLAIN[who], back: [part, "#e8695a"] }, strideOf(1)]) },
  { id: "hat", label: "모자", cells: wearing("hat", pet => pet.HAT_LABELS, -1) },
  { id: "glasses", label: "안경", cells: wearing("glasses", pet => pet.GLASSES_LABELS, 1) },
  { id: "top", label: "상의", cells: wearing("top", pet => pet.TOP_LABELS, 1) },
  { id: "bottom", label: "하의", cells: wearing("bottom", pet => pet.BOTTOM_LABELS, 1) },
  {
    id: "held",
    label: "소품",
    // 물건을 든 팔은 걸어도 흔들지 않는다.
    cells: (pet, who) =>
      wearing("held", () => ({ ...pet.HELD_LABELS, ...pet.FRONT_LABELS }), -1)(pet, who).flatMap(([id, label, spec, pose]) => [
        [id, label, spec, { ...pose, armR: 0, foldR: 0 }],
        [`${id}/far`, `${label} 반대쪽`, spec, { ...strideOf(1), armR: 0, foldR: 0 }],
      ]),
  },
  { id: "eyes", label: "눈", cells: (pet, who) => Object.entries(pet.EYES_LABELS).map(([eyes, label]) => [`eyes:${eyes}`, label, { ...PLAIN[who], eyes }, strideOf(1)]) },
  { id: "mouth", label: "입", cells: (pet, who) => Object.entries(pet.MOUTH_LABELS).map(([mouth, label]) => [`mouth:${mouth}`, label, { ...PLAIN[who], mouth }, strideOf(-1)]) },
];

/** 뒷모습은 뒤통수와 등이 곧게 보이는 때와, 뒤통수 옆으로 귀와 볼이 보이게 돌아선 때를 나란히 놓는다 */
const REAR_ANGLES = [0, 0.85] as const;
const REAR_ROWS: IRow[] = ROWS.filter(({ id }) => id !== "eyes" && id !== "mouth").map(row =>
  row.id === "angles" || row.id === "stride"
    ? row
    : { ...row, cells: (pet, who) => row.cells(pet, who).filter(([id]) => !id.endsWith("/far")).flatMap(([id, label, spec, pose]) => REAR_ANGLES.map(turn => [`${id}@${turn}`, label, spec, { ...strideOf(turn), ...(row.id === "held" ? { armR: pose.armR, foldR: pose.foldR } : {}) }] as const)) },
);
REAR_ROWS.push({ id: "bath", label: "목욕 차림", cells: (_, who) => REAR_ANGLES.map(turn => [`${turn}`, `turn ${turn}`, { ...PLAIN[who], barefoot: true, hat: ["towel", "#fff7ea", "#e8695a"], ...(who === "male" ? { top: ["bare"], bottom: ["towel", "#fff7ea", "#8fb4e3"] } : { top: ["towelwrap", "#fff7ea", "#e8695a"], bottom: ["none"] }) }, strideOf(turn)]) });

export const paintTurns = (board: IBoard) => paintRows(board, "돌아선 몸", ROWS, (_, spec) => spec);
export const paintRears = (board: IBoard) => paintRows(board, "뒷모습", REAR_ROWS, (pet, spec) => pet.rearOf(spec));

const paintRows = async (board: IBoard, title: string, all: IRow[], lookOf: (pet: TPet, spec: ICharacterSpec) => ICharacterSpec) => {
  board.title(title);
  const ratio = (cellWidth(COLUMNS) * devicePixelRatio) / CROP.width;
  const rooms = new Map(board.studios.map(studio => [studio, roomOf(studio, CROP, ratio)] as const));
  for (const { id, label, cells, whos = ["female", "male"] as TWho[] } of all) {
    if (board.rows && !board.rows.includes(id)) continue;
    for (const who of whos) {
      board.section(`${label} ${WHO_LABELS[who]}`);
      for (const [cell, caption, spec, pose] of cells(board.studios[0]!.pet, who))
        for (const studio of board.studios) {
          reseed();
          const actor = studio.pet.createActor({ x: 250, ground: 296 });
          actor.setStill(true);
          actor.setHolding(studio.pet.holdingOf(spec));
          actor.update(0.1, WORLD);
          Object.assign(actor.pose, pose);
          board.add(studio, `${id}/${who}/${cell}`, caption, studio.shoot(CROP, ratio, { actor, spec: { ...lookOf(studio.pet, spec), name: "" }, room: rooms.get(studio)!, marks: studio.pet.createMarks() }));
          await rest();
        }
    }
  }
};
