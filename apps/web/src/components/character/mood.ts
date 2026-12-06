import type { TPetMood } from "../../api";
import type { ICharacterSpec } from "./parts.js";

export interface IMoodInfo {
  mood: TPetMood;
  label: string;
  face: Partial<ICharacterSpec>;
  /** 기분을 고른 캐릭터가 평소에 하는 말 */
  line: string;
}

/** 고르는 팝업에 나오는 순서. 서버 petMoods와 키가 같다. 게이지 "기분"과 겹쳐서 화면 문구에서는 "상태"라고 부른다 */
export const MOODS: IMoodInfo[] = [
  { mood: "calm", label: "무난", face: { eyes: "dot", mouth: "flat" }, line: "오늘은 그냥 무난해" },
  { mood: "happy", label: "행복", face: { eyes: "smile", mouth: "open" }, line: "오늘 너무 행복해!" },
  { mood: "flutter", label: "설렘", face: { eyes: "flutter", mouth: "cat", effect: "hearts" }, line: "괜히 두근두근해~" },
  { mood: "excited", label: "신남", face: { eyes: "squeeze", mouth: "open" }, line: "신난다, 신나!" },
  { mood: "anxious", label: "불안", face: { eyes: "anxious", mouth: "wavy", effect: "shake" }, line: "왠지 마음이 불안해…" },
  { mood: "sad", label: "슬픔", face: { eyes: "teary", mouth: "frown" }, line: "조금 슬퍼…" },
  { mood: "gloomy", label: "우울", face: { eyes: "gloomy", mouth: "frown", effect: "cloud" }, line: "기분이 축 처져…" },
  { mood: "sick", label: "아픔", face: { eyes: "sick", mouth: "wavy" }, line: "끙끙… 열나고 아파…" },
  { mood: "tired", label: "피곤", face: { eyes: "tired", mouth: "frown" }, line: "너무 피곤해…" },
  { mood: "angry", label: "짜증", face: { eyes: "angry", mouth: "grit", effect: "vein" }, line: "으, 짜증 나!" },
  { mood: "miss", label: "보고 싶음", face: { eyes: "miss", mouth: "pout", effect: "thought" }, line: "보고 싶어…" },
  { mood: "busy", label: "바쁨", face: { eyes: "swirl", mouth: "shout", effect: "sweat" }, line: "지금 정신없이 바빠!" },
];

/** 예전 화면이 모르는 새 기분이 오면 undefined라서 고르지 않은 것처럼 그린다 */
export const moodInfoOf = (mood: TPetMood | undefined) => MOODS.find(info => info.mood === mood);
