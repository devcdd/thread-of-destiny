import type { TActor } from "@/features/pet/actor";
import type { TFace } from "@/features/pet/expression";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { cellWidth, type IBoard } from "./board";
import { reseed, rest } from "./clock";
import type { TWho } from "./looks";
import { roomOf, type TStudio } from "./studio";
import { WORLD } from "./world";

/** 얼굴만 크게 잘라 시간 순서로 늘어놓은 판. 표정이 바뀌는 사이, 깜빡임, 눈길, 말하는 입을 본다 */

const COLUMNS = 12;
const STAND = { x: 250, ground: 296 };
const CROP = { width: 46, height: 46 };
const TICK = 1 / 120;

interface IFaceRow {
  id: string;
  label: string;
  /** 때마다 짓는 얼굴. 비어 있으면 차림 그대로다 */
  faces?: readonly (readonly [from: number, face: TFace | undefined])[];
  /** 처음부터 짓는 기분 얼굴 */
  base?: Partial<ICharacterSpec>;
  start?: (actor: TActor) => void;
  energy?: number;
  /** 처음 깜빡이기 시작하는 때부터 잰다 */
  isFromBlink?: boolean;
  /** 찍기 시작하는 때와 찍는 사이(초) */
  from: number;
  gap: number;
}

const swap = (id: string, label: string, before: TFace | undefined, after: TFace | undefined): IFaceRow => ({ id, label, faces: [[0, before], [1, after]], from: 0.967, gap: 1 / 45 });
/** 화면의 점을 본다. 얼굴에서 잰 거리다 */
const look = (x: number, y: number) => (actor: TActor) => actor.lookAt(actor.place.x + x, actor.place.y - 130 + y, 1.2);

const ROWS: IFaceRow[] = [
  swap("smile", "활짝 웃기", undefined, "happy"),
  swap("unsmile", "웃다가 돌아오기", "happy", undefined),
  swap("surprise", "놀라기", undefined, "surprised"),
  swap("bite", "먹다가 베어 물기", "munch", "bite"),
  swap("drowsy", "졸려지기", undefined, "drowsy"),
  swap("wince", "질끈 감기", "focus", "wince"),
  { id: "blink", label: "깜빡임", from: 0, gap: 0.5 },
  { id: "blink-close", label: "깜빡임을 촘촘히", isFromBlink: true, from: 0, gap: 1 / 50 },
  { id: "blink-sleepy", label: "졸린 깜빡임", base: { eyes: "sleepy", mouth: "flat" }, energy: 20, isFromBlink: true, from: 0, gap: 1 / 20 },
  { id: "look-side", label: "옆에 있는 것 보기", start: look(120, 0), from: 0, gap: 1 / 30 },
  { id: "look-up", label: "위에 있는 것 보기", start: look(-60, -110), from: 0, gap: 1 / 30 },
  { id: "look-down", label: "발치의 것 보기", start: look(60, 130), from: 0, gap: 1 / 30 },
  {
    id: "say",
    label: "말하기: 오늘 뭐 먹을까?",
    start: actor => {
      actor.talk(0, 8);
      actor.speak("오늘 뭐 먹을까?");
    },
    from: 0.02,
    gap: 0.12,
  },
  ...(["smile", "tender", "shy", "proud", "sulky"] as const).map(face => swap(face === "smile" ? "soft" : face, `${face}로 바뀌기`, undefined, face)),
];

const paintRow = async (board: IBoard, studio: TStudio, who: TWho, row: IFaceRow) => {
  reseed();
  const { pet } = studio;
  const ratio = (cellWidth(COLUMNS) * devicePixelRatio) / CROP.width;
  const wide = { left: STAND.x - 100, top: 90, width: 200, height: 120 };
  const room = roomOf(studio, wide, ratio);
  const marks = pet.createMarks();
  const spec: ICharacterSpec = { ...board.looks[who], ...row.base, name: "" };
  const actor = pet.createActor(STAND);
  actor.setMind({ fullness: 80, energy: row.energy ?? 80, happiness: 80, staysPut: true, isDown: false });
  actor.setStature(1);
  // 혼자 걸어가 버리면 얼굴이 칸을 벗어난다.
  actor.setDriven(true);
  const at = (t: number) => row.faces?.findLast(([from]) => t >= from)?.[1];
  const look = (t: number) => {
    const face = at(t);
    return actor.wear({ ...spec, ...(face ? pet.FACES[face] : {}) }, face);
  };
  let t = 0;
  look(0);
  actor.update(TICK, WORLD);
  row.start?.(actor);
  for (let waited = 0; row.isFromBlink && actor.pose.blink > 0.8 && waited < 5; waited += TICK) {
    look(0);
    actor.update(TICK, WORLD);
  }
  for (let i = 0; i < COLUMNS; i++) {
    const until = row.from + row.gap * i;
    while (t < until - TICK / 2) {
      look(t);
      actor.update(TICK, WORLD);
      t += TICK;
    }
    const head = { left: STAND.x - CROP.width / 2, top: actor.place.y - 167 * actor.place.scale - CROP.height / 2 + 2, ...CROP };
    board.add(studio, `${row.id}/${who}/${i}`, `${until.toFixed(2)}초`, studio.shoot(head, ratio, { actor, room, marks, spec: look(t) }));
    await rest();
  }
};

export const paintFaces = async (board: IBoard) => {
  board.title("얼굴");
  for (const row of ROWS) {
    if (board.rows && !board.rows.includes(row.id)) continue;
    board.section(`${row.label} (${row.id})`);
    for (const who of ["female", "male"] as const) for (const studio of board.studios) await paintRow(board, studio, who, row);
  }
};
