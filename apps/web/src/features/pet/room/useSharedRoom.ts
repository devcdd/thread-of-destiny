import { useMutationState, useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getSharedRoom } from "@/features/pet/api";
import { EDIT_ROOM_KEY, useEditRoomMutation } from "@/features/pet/mutations";
import { queryKeys } from "@/shared/api/queryClient";
import { applyEdit, EMPTY_ROOM, isEmptyEdit, lastUndoOf, sanitizeRoom, undoOf, type IRoomEdit, type IRoomUndo } from "./roomPlan";

/** 이만큼까지 되돌린다 */
const MAX_UNDO = 50;

/** 우리 방과, 바꾸는 대로 바로 저장하는 손잡이. 저장이 끝나기 전에도 바꾼 모습을 보여 주고, 실패하면 저장된 모습으로 돌아간다 */
export const useSharedRoom = ({ onFailed }: { onFailed: (error: Error) => void }) => {
  const query = useQuery({ queryKey: queryKeys.sharedRoom, queryFn: async () => sanitizeRoom(await getSharedRoom()) });
  const saved = query.data ?? EMPTY_ROOM;
  const [undos, setUndos] = useState<IRoomUndo[]>([]);
  const { mutate } = useEditRoomMutation({
    onFailed: error => {
      // 저장하지 못한 뒤로는 되돌릴 자리가 실제 방과 어긋난다.
      setUndos([]);
      onFailed(error);
    },
  });
  const sending = useMutationState({ filters: { mutationKey: EDIT_ROOM_KEY, status: "pending" }, select: mutation => mutation.state.variables as IRoomEdit });
  const room = useMemo(() => sending.reduce(applyEdit, saved), [saved, sending]);

  const roomRef = useRef(room);
  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  const edit = useCallback(
    (change: IRoomEdit) => {
      if (isEmptyEdit(change)) return;
      const back = undoOf(roomRef.current, change);
      roomRef.current = applyEdit(roomRef.current, change);
      setUndos(prev => [...prev, { edit: change, back }].slice(-MAX_UNDO));
      mutate(change);
    },
    [mutate],
  );

  const undo = () => {
    const last = lastUndoOf(roomRef.current, undos);
    if (!last) return;
    setUndos(last.rest);
    roomRef.current = applyEdit(roomRef.current, last.back);
    mutate(last.back);
  };

  return {
    query,
    room,
    edit,
    undo,
    canUndo: useMemo(() => !!lastUndoOf(room, undos), [room, undos]),
    /** 꾸미기를 새로 열 때 앞서 되돌리던 것을 잊는다 */
    forget: useCallback(() => setUndos([]), []),
  };
};

export type TSharedRoom = ReturnType<typeof useSharedRoom>;
