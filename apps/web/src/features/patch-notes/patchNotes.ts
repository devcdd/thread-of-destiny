import type { IPatchNote } from "./api";
import { storage } from "@/shared/lib/storage";

const SEEN_KEY = "tod.patchNotesSeen";

/** 날짜가 YYYY-MM-DD라 문자열 비교로 새 패치노트인지 가린다. 본 기록이 없으면 처음 쓰는 사람이라, 지금까지 나온 것은 새 소식으로 보지 않는다 */
export const hasUnseenPatch = (seenDay: string | null, notes: IPatchNote[]) => {
  const latest = notes[0]?.day;
  return latest !== undefined && seenDay !== null && seenDay < latest;
};

export const readPatchNotesSeen = () => storage.get(SEEN_KEY);

const listeners = new Set<() => void>();

export const subscribePatchNotesSeen = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const markPatchNotesSeen = (notes: IPatchNote[]) => {
  const latest = notes[0]?.day;
  if (latest === undefined) return;
  storage.set(SEEN_KEY, latest);
  for (const listener of listeners) listener();
};
