import type { IPet, TPetMood, TPetMoodReply } from "./api";
import { GAUGES, PET_STAT_LOW } from "./gauges";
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
  { mood: "cheer", label: "응원할게", face: { eyes: "squeeze", mouth: "cat", effect: "drink" }, line: "할 수 있어, 화이팅!" },
  { mood: "anxious", label: "걱정", face: { eyes: "anxious", mouth: "wavy", effect: "shake" }, line: "괜히 걱정돼…" },
  { mood: "sad", label: "슬픔", face: { eyes: "teary", mouth: "frown" }, line: "조금 슬퍼…" },
  { mood: "gloomy", label: "우울", face: { eyes: "gloomy", mouth: "frown", effect: "cloud" }, line: "기분이 축 처져…" },
  { mood: "sick", label: "아픔", face: { eyes: "sick", mouth: "wavy" }, line: "끙끙… 열나고 아파…" },
  { mood: "tired", label: "피곤", face: { eyes: "tired", mouth: "frown" }, line: "너무 피곤해…" },
  { mood: "angry", label: "짜증", face: { eyes: "angry", mouth: "grit", effect: "vein" }, line: "으, 짜증 나!" },
  { mood: "rage", label: "분노", face: { eyes: "angry", mouth: "shout", effect: "fire" }, line: "부글부글… 진짜 화났어!" },
  { mood: "miss", label: "보고 싶음", face: { eyes: "miss", mouth: "pout", effect: "thought" }, line: "보고 싶어…" },
  { mood: "wistful", label: "아련", face: { eyes: "wistful", mouth: "smile" }, line: "그때 생각나서 괜히 아련해" },
  { mood: "sob", label: "뿌엥", face: { eyes: "sob", mouth: "yawn" }, line: "뿌엥… 눈물 나…" },
  { mood: "busy", label: "바쁨", face: { eyes: "swirl", mouth: "shout", effect: "sweat" }, line: "지금 정신없이 바빠!" },
];

/** 상대가 고른 상태에 하는 답. text는 한 일을 말할 때 상대 이름 뒤에 붙인다. 키와 text는 서버 petMoodReplies와 같다 */
export const MOOD_REPLIES: { reply: TPetMoodReply; label: string; text: string }[] = [
  { reply: "hug", label: "안아 주기", text: "꼭 안아 줬어요" },
  { reply: "ask", label: "무슨 일이야?", text: "'무슨 일이야?'라고 물었어요" },
  { reply: "same", label: "나도!", text: "'나도!'라고 했어요" },
];

/** 기분 표정을 작은 칸에 보여 줄 때 얼굴 둘레만 자르는 범위. 모자 윗부분은 잘린다 */
export const MOOD_CROP = "20 6 160 150";

/** 예전 화면이 모르는 새 기분이 오면 undefined라서 고르지 않은 것처럼 그린다 */
export const moodInfoOf = (mood: TPetMood | undefined) => MOODS.find(info => info.mood === mood);

/** 10 이하로 떨어진 게이지. 여럿이면 GAUGES 순서로 먼저인 것 */
export const bottomedGaugeOf = (stats: IPet["stats"]) => GAUGES.find(gauge => stats[gauge.key] <= PET_STAT_LOW);

/** 세 게이지가 모두 0이면 눈물 웅덩이에 엎어진다. 내가 돌보는 상대 캐릭터의 방에서만 쓰고, 돌보기 반응 동안에는 일어나서 반응한다 */
export const isCollapsed = (stats: IPet["stats"]) => stats.fullness <= 0 && stats.energy <= 0 && stats.happiness <= 0;

/** 가장 모자란 게이지가 60 밑이면 그 상태의 표정을 짓는다. 평소 말(petLines)과 같은 기준이다 */
export const moodFaceOf = (stats: IPet["stats"], mood?: IMoodInfo): Partial<ICharacterSpec> => {
  // 주인이 직접 고른 기분이라 바닥난 게이지 표정보다 먼저 보여 준다. 바닥난 게이지는 게이지 칸의 배고픔, 삐짐 표시로 알 수 있다.
  if (mood) return mood.face;
  const bottomed = bottomedGaugeOf(stats);
  if (bottomed) return bottomed.face;
  const lowest = Math.min(stats.fullness, stats.energy, stats.happiness);
  if (lowest >= 60) return {};
  if (lowest === stats.fullness) return { eyes: "big", mouth: "drool" };
  if (lowest === stats.energy) return { eyes: "sleepy", mouth: "yawn" };
  return { eyes: "sad", mouth: "frown" };
};
