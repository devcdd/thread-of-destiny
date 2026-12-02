import type { IPatchNote } from "./api";

const SEEN_KEY = "tod.patchNotesSeen";

/** 날짜가 YYYY-MM-DD라 문자열 비교로 새 패치노트인지 가린다 */
export const hasUnseenPatch = (seenDay: string | null, notes: IPatchNote[]) => {
  const latest = notes[0]?.day;
  return latest !== undefined && (seenDay === null || seenDay < latest);
};

export const readPatchNotesSeen = () => {
  try {
    return localStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
};

export const markPatchNotesSeen = (notes: IPatchNote[]) => {
  const latest = notes[0]?.day;
  if (latest === undefined) return;
  try {
    localStorage.setItem(SEEN_KEY, latest);
  } catch {
    // 저장하지 못하면 다음에 점이 한 번 더 보일 뿐이다.
  }
};
