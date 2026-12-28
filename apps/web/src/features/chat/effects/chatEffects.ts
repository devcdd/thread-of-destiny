export type TChatEffect = "fireworks" | "moon" | "sun" | "hearts";

export const CHAT_EFFECTS: { id: TChatEffect; label: string; /** 입력칸 위에 무엇이 뜨는지 알리는 말 */ hint: string; /** 쓴 말이 없을 때 채워 줄 말 */ phrase: string }[] = [
  { id: "fireworks", label: "폭죽", hint: "폭죽이 터져요", phrase: "축하해!" },
  { id: "moon", label: "달", hint: "달이 떠요", phrase: "잘 자" },
  { id: "sun", label: "해", hint: "해가 떠요", phrase: "좋은 아침!" },
  { id: "hearts", label: "하트", hint: "하트가 떠올라요", phrase: "사랑해" },
];

export const chatEffectOf = (id: TChatEffect) => CHAT_EFFECTS.find(effect => effect.id === id)!;

// "잘 자란 나무"처럼 다른 말의 앞부분인 것은 빼려고 말이 끝나는 자리까지 본다.
const PATTERNS: [TChatEffect, RegExp][] = [
  ["fireworks", /축하(해|한다|드려|합니다|축하)|추카/],
  ["moon", /(^|\s)(잘\s?자(요|렴|라|용|자)?|굿\s?나잇|굿\s?밤|좋은\s?밤|good\s?night)(?=$|[^가-힣a-z])/i],
  ["sun", /좋은\s?아침|굿\s?모닝|good\s?morning/i],
  ["hearts", /사랑(해(?!서|야|도)|한다|합니다|행)|i love you/i],
];

/** 글에 어울리는 효과. 보내기 전에 입력칸 위에 보여 주고, 원하지 않으면 뺄 수 있다 */
export const autoEffectOf = (text: string) => PATTERNS.find(([, pattern]) => pattern.test(text))?.[0];
