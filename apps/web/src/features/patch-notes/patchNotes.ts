import type { IPatchNote } from "./api";
import { storage } from "@/shared/lib/storage";

const SEEN_KEY = "tod.patchNotesSeen";

/** 날짜가 YYYY-MM-DD라 문자열 비교로 새 패치노트인지 가린다 */
export const hasUnseenPatch = (seenDay: string | null, notes: IPatchNote[]) => {
  const latest = notes[0]?.day;
  return latest !== undefined && (seenDay === null || seenDay < latest);
};

export const readPatchNotesSeen = () => storage.get(SEEN_KEY);

export const markPatchNotesSeen = (notes: IPatchNote[]) => {
  const latest = notes[0]?.day;
  if (latest === undefined) return;
  storage.set(SEEN_KEY, latest);
};
