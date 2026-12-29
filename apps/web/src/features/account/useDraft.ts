import { useState } from "react";

/** 저장을 눌러야 바뀌는 칸에서 고치던 값. 손대지 않은 동안은 저장된 값을 따라가서, 그새 상대가 바꾼 날짜를 예전 날짜로 되돌리지 않는다 */
export const useDraft = (saved: string) => {
  const [draft, setDraft] = useState<string>();
  if (draft === saved) setDraft(undefined);
  const value = draft ?? saved;
  const trimmed = value.trim();
  return { value, trimmed, isDirty: trimmed !== "" && trimmed !== saved, set: setDraft, reset: () => setDraft(undefined) };
};
