import type { IStageFrame } from "@/features/pet/painter";
import { cellWidth, type IBoard } from "./board";
import { reseed, rest } from "./clock";
import { PLAIN } from "./looks";
import { roomOf, type ICrop } from "./studio";

/** 돌보기에서 방을 나가 있는 산책길과 노래 무대를 화면째로 보는 판 */

const CROP: ICrop = { left: 0, top: -60, width: 360, height: 470 };
const COLUMNS = 4;

const PLACES: { id: string; label: string; scene: IStageFrame["scene"]; strolled: number; isNight?: boolean }[] = [
  { id: "park-day", label: "산책길", scene: "park", strolled: 0 },
  { id: "park-far", label: "산책길을 더 걸은 자리", scene: "park", strolled: 560 },
  { id: "park-night", label: "밤의 산책길", scene: "park", strolled: 220, isNight: true },
  { id: "stage", label: "노래 무대", scene: "stage", strolled: 0 },
];

export const paintOutings = async (board: IBoard) => {
  board.title("산책길과 노래 무대");
  board.section("돌보기에서 나가는 곳");
  const ratio = (cellWidth(COLUMNS) * devicePixelRatio) / CROP.width;
  for (const { id, label, scene, strolled, isNight = false } of PLACES) {
    for (const studio of board.studios) {
      reseed();
      const { pet } = studio;
      const actor = pet.createActor({ x: 180, ground: 296 });
      actor.setStill(true);
      const room = roomOf(studio, CROP, ratio);
      room.set({ box: { left: CROP.left, right: CROP.left + CROP.width, top: CROP.top, bottom: CROP.top + CROP.height }, ratio }, pet.DEFAULT_HOME, { kind: "clear", night: isNight }, false);
      board.add(studio, id, label, studio.shoot(CROP, ratio, { actor, spec: PLAIN.female, room, marks: pet.createMarks(), scene, strolled, time: 1.3, darkness: isNight ? 0.46 : 0 }));
      await rest();
    }
  }
};
