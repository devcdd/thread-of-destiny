import { lookViewOf, type TLookTab } from "@/features/pet/lookTabs";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { bakePoke, POKED_VIEW } from "@/features/poke/pokePictures";
import { cellWidth, type IBoard } from "./board";
import { rest } from "./clock";
import { DRESSED, FIRST, PLAIN, WHO_LABELS, type TWho } from "./looks";
import { withFrames } from "./studio";

/** 캐릭터의 멈춘 그림을 잘라 쓰는 칸을 모은 판. 부위가 칸 밖으로 나가거나 너무 작게 들어가지 않는지 본다 */

const COLUMNS = 20;
const TABS: TLookTab[] = ["머리", "얼굴", "모자", "안경", "상의", "하의", "신발", "소품"];

/** 칸의 바탕. 상점 칸과 같은 색이라 잘린 가장자리가 보인다 */
const framed = (width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
  const cell = document.createElement("canvas");
  Object.assign(cell, { width: Math.round(width * devicePixelRatio), height: Math.round(height * devicePixelRatio) });
  const ctx = cell.getContext("2d")!;
  ctx.scale(devicePixelRatio, devicePixelRatio);
  ctx.fillStyle = "#fdf3e6";
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = "high";
  draw(ctx);
  return cell;
};

export const paintCrops = async (board: IBoard) => {
  board.title("캐릭터를 잘라 쓰는 칸");
  const width = cellWidth(COLUMNS);
  const add = async (id: string, caption: string, spec: ICharacterSpec, view: readonly number[]) => {
    const height = Math.round((width * view[3]!) / view[2]!);
    for (const studio of board.studios) {
      const baked = await withFrames(studio.pet.bakePortrait({ ...spec, name: "" }, view, width * 3));
      board.add(studio, id, caption, framed(width, height, ctx => ctx.drawImage(baked, 0, 0, width, height)));
      await rest();
    }
  };
  const { pet } = board.studios[0]!;
  const { female } = PLAIN;
  for (const tab of TABS)
    for (const group of lookViewOf(tab, female, { hasBackHair: true }).groups) {
      board.section(`꾸미기 ${group.label}`);
      for (const [name, label] of Object.entries(group.items)) await add(`${tab}/${group.label}/${name}`, label, group.previewOf(name), group.cropOf(name).split(" ").map(Number));
    }
  board.section("기분");
  for (const { mood, label, face } of pet.MOODS) await add(`mood/${mood}`, label, { ...female, ...face }, pet.MOOD_VIEW);
  board.section("동그란 얼굴");
  for (const who of ["male", "female"] as TWho[]) for (const [look, spec] of Object.entries({ first: FIRST[who], dressed: DRESSED[who] })) await add(`face/${who}-${look}`, WHO_LABELS[who], spec, pet.FACE_VIEW);
  board.section("콕 찌르기");
  for (const who of ["male", "female"] as TWho[]) {
    const { idle, pressed } = await withFrames(bakePoke({ style: "cheek", face: DRESSED[who], color: "#e8695a", ratio: 2.6 }));
    for (const [id, image] of Object.entries({ idle, pressed }))
      board.add(board.studios[0]!, `poke/${who}-${id}`, WHO_LABELS[who], framed(200, 200, ctx => ctx.drawImage(image, ...POKED_VIEW)));
  }
};
