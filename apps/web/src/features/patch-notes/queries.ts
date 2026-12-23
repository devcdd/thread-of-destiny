import { useEffect, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { getPatchNotes } from "./api";
import { hasUnseenPatch, markPatchNotesSeen, readPatchNotesSeen, subscribePatchNotesSeen } from "./patchNotes";

// 패치노트는 어드민이 고칠 때만 바뀌어서 오래 둔다.
export const usePatchNotes = () => useQuery({ queryKey: queryKeys.patchNotes, queryFn: getPatchNotes, staleTime: 5 * 60_000 });

/** 보지 않은 패치노트가 있는지. 화면을 쌓아 두고 옮겨서, 패치노트를 열면 아래에 남은 화면의 점도 같이 꺼지게 본 날짜를 구독한다 */
export const useHasUnseenPatch = () => {
  const notes = usePatchNotes().data;
  const seenDay = useSyncExternalStore(subscribePatchNotesSeen, readPatchNotesSeen);
  useEffect(() => {
    // 여기서 남겨 두지 않으면 다음에 나온 패치노트도 새 소식으로 알리지 못한다.
    if (notes && seenDay === null) markPatchNotesSeen(notes);
  }, [notes, seenDay]);
  return hasUnseenPatch(seenDay, notes ?? []);
};
