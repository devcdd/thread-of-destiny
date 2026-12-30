import type { ICharacterSpec } from "@/features/pet/parts.js";
import { cellWidth, type IBoard } from "./board";
import { reseed, rest } from "./clock";
import { DRESSED, FIRST, PLAIN, WHO_LABELS, type TWho } from "./looks";
import { roomOf, type ICrop, type TStudio } from "./studio";
import { WORLD } from "./world";

/** 서 있는 캐릭터를 같은 크기로 늘어놓는 판 */

const STAND = { x: 250, ground: 296 };
const CROP: ICrop = { left: 160, top: 88, width: 180, height: 222 };
const COLUMNS = 10;
const WHOS: TWho[] = ["male", "female"];

const createPortraits = (studio: TStudio) => {
  const ratio = (cellWidth(COLUMNS) * devicePixelRatio) / CROP.width;
  const { pet } = studio;
  const room = roomOf(studio, CROP, ratio);
  const marks = pet.createMarks();
  return (spec: ICharacterSpec) => {
    reseed();
    const actor = pet.createActor(STAND);
    actor.setStill(true);
    actor.setHolding(pet.holdingOf(spec));
    actor.setMind({ fullness: 80, energy: 80, happiness: 80, staysPut: true, isDown: !!spec.collapsed });
    actor.update(0.1, WORLD);
    return studio.shoot(CROP, ratio, { actor, room, marks, spec: { ...spec, name: "" } });
  };
};

type TPet = TStudio["pet"];
type TLooks = (pet: TPet, who: TWho) => (readonly [id: string, label: string, spec: ICharacterSpec])[];

const paint = async (board: IBoard, sections: { label: string; looks: TLooks; whos?: TWho[] }[]) => {
  const portraits = board.studios.map(createPortraits);
  // 칸의 이름은 지금 코드의 목록에서 뽑는다. 시안에만 있는 파츠는 나오지 않는다.
  const { pet } = board.studios[0]!;
  for (const { label, looks, whos = WHOS } of sections)
    for (const who of whos) {
      board.section(`${label} ${WHO_LABELS[who]}`);
      for (const [id, name, spec] of looks(pet, who))
        for (const [i, studio] of board.studios.entries()) {
          board.add(studio, `${who}/${id}`, name, portraits[i]!(spec));
          await rest();
        }
    }
};

const wearing =
  (slot: "hat" | "glasses" | "top" | "bottom" | "held", labels: (pet: TPet) => Record<string, string>): TLooks =>
  (pet, who) =>
    Object.entries(labels(pet)).map(([part, label]) => [`${slot}:${part}`, label, pet.applyItem(PLAIN[who], `${slot}:${part}`)]);

export const paintBasics = async (board: IBoard) => {
  board.title("캐릭터 기본 모습과 얼굴");
  await paint(board, [
    {
      label: "기본 모습",
      looks: (_, who) => [
        ["first", "처음 고른 모습", FIRST[who]],
        ["dressed", "시드 차림", DRESSED[who]],
        ["plain", "입혀 보는 바탕", PLAIN[who]],
        ["collapsed", "엎어짐", { ...PLAIN[who], collapsed: true }],
      ],
    },
    { label: "눈", looks: (pet, who) => Object.entries(pet.EYES_LABELS).map(([eyes, label]) => [`eyes:${eyes}`, label, { ...PLAIN[who], eyes }]) },
    { label: "입", looks: (pet, who) => Object.entries(pet.MOUTH_LABELS).map(([mouth, label]) => [`mouth:${mouth}`, label, { ...PLAIN[who], mouth }]) },
    { label: "동작할 때 짓는 얼굴", looks: (pet, who) => Object.entries(pet.FACES).map(([face, look]) => [`face:${face}`, face, { ...PLAIN[who], ...look }]) },
  ]);
};

export const paintMoods = async (board: IBoard) => {
  board.title("상태와 게이지의 표정");
  await paint(board, [
    { label: "고른 상태", looks: (pet, who) => pet.MOODS.map(({ mood, label, face }) => [`mood:${mood}`, label, { ...PLAIN[who], ...face }]) },
    { label: "바닥난 게이지", looks: (pet, who) => pet.GAUGES.map(({ key, bottom, face }) => [`gauge:${key}`, bottom, { ...PLAIN[who], ...face }]) },
  ]);
};

export const paintHair = async (board: IBoard) => {
  board.title("머리");
  await paint(board, [
    { label: "앞머리", looks: (pet, who) => Object.entries(who === "male" ? pet.HAIR_FRONT_LABELS_MALE : pet.HAIR_FRONT_LABELS).map(([part, label]) => [`hair:${part}`, label, { ...PLAIN[who], hair: [part, PLAIN[who].hair[1]] }]) },
    // 남자 캐릭터는 뒷머리 없이 그린다(Character.tsx의 withGender).
    { label: "뒷머리", whos: ["female"], looks: (pet, who) => Object.entries(pet.HAIR_BACK_LABELS).map(([part, label]) => [`back:${part}`, label, { ...PLAIN[who], back: [part, "#e8695a"] }]) },
  ]);
};

export const paintHats = async (board: IBoard) => {
  board.title("모자");
  await paint(board, [{ label: "모자", looks: wearing("hat", pet => pet.HAT_LABELS) }]);
};

export const paintGlasses = async (board: IBoard) => {
  board.title("안경");
  await paint(board, [{ label: "안경", looks: wearing("glasses", pet => pet.GLASSES_LABELS) }]);
};

export const paintTops = async (board: IBoard) => {
  board.title("상의");
  await paint(board, [{ label: "상의", looks: wearing("top", pet => pet.TOP_LABELS) }]);
};

export const paintBottoms = async (board: IBoard) => {
  board.title("하의");
  await paint(board, [{ label: "하의", looks: wearing("bottom", pet => pet.BOTTOM_LABELS) }]);
};

export const paintHeld = async (board: IBoard) => {
  board.title("소품");
  await paint(board, [{ label: "소품", looks: wearing("held", pet => ({ ...pet.HELD_LABELS, ...pet.FRONT_LABELS })) }]);
};
