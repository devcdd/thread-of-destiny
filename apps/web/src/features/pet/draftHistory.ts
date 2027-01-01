import { useRef, useState } from "react";

/** 한 번에 되돌릴 수 있는 단계 수. 오래 만져도 앞 모습이 끝없이 쌓이지 않게 가장 오래된 것부터 버린다 */
export const UNDO_LIMIT = 50;

type TIsSame<T> = (a: T, b: T) => boolean;

export interface IDraftHistory<T> {
  /** 고치기 시작한 저장된 모습 */
  saved: T;
  /** 지금 고치고 있는 모습 */
  draft: T;
  /** 바꾸기 전 모습들. 맨 뒤가 바로 앞 모습이다 */
  past: T[];
}

export const startHistory = <T>(saved: T): IDraftHistory<T> => ({ saved, draft: saved, past: [] });

/** 모습을 바꾸고 앞 모습을 쌓는다. 같은 모습이면 쌓지 않는다. isSliding이면 슬라이더를 미는 중이라, 지나간 값을 쌓지 않고 밀기 전으로 한 번에 되돌린다 */
export const changeDraft = <T>(history: IDraftHistory<T>, draft: T, isSame: TIsSame<T>, isSliding = false): IDraftHistory<T> =>
  isSame(history.draft, draft) ? history : isSliding && history.past.length > 0 ? { ...history, draft } : { ...history, draft, past: [...history.past, history.draft].slice(-UNDO_LIMIT) };

export const undoDraft = <T>(history: IDraftHistory<T>): IDraftHistory<T> =>
  history.past.length === 0 ? history : { ...history, draft: history.past.at(-1)!, past: history.past.slice(0, -1) };

/** 다른 기기에서 저장한 모습이 왔을 때 맞춘다. 고치던 것이 있으면 그대로 두고, 없으면 새로 온 모습에서 다시 시작한다 */
export const syncSaved = <T>(history: IDraftHistory<T>, saved: T, isSame: TIsSame<T>): IDraftHistory<T> => {
  if (isSame(history.saved, saved)) return history;
  const isUntouched = history.past.length === 0 && isSame(history.draft, history.saved);
  return isUntouched ? startHistory(saved) : { ...history, saved };
};

/** 보낸 모습(sent)이 saved로 저장됐을 때 맞춘다. 저장하는 동안 더 고쳤으면 고친 것을 그대로 둔다 */
export const settleDraft = <T>(history: IDraftHistory<T>, sent: T, saved: T, isSame: TIsSame<T>): IDraftHistory<T> =>
  isSame(history.draft, sent) ? startHistory(saved) : { ...history, saved };

/** 저장된 모습(saved)에서 시작해 고치는 모습을 들고, 바꾼 것을 한 단계씩 되돌린다. 외형과 집 꾸미기가 같이 쓴다 */
export const useDraftHistory = <T>(saved: T, isSame: TIsSame<T>) => {
  const [stored, setHistory] = useState(() => startHistory(saved));
  const history = syncSaved(stored, saved, isSame);
  if (history !== stored) setHistory(history);
  const draftRef = useRef(history.draft);
  draftRef.current = history.draft;
  const change = (draft: T, isSliding = false) => setHistory(prev => changeDraft(prev, draft, isSame, isSliding));
  return {
    draft: history.draft,
    /** 저장된 모습과 다른지 */
    isDirty: !isSame(history.draft, saved),
    canUndo: history.past.length > 0,
    change,
    undo: () => setHistory(undoDraft),
    /** 저장된 모습으로 돌린다. 이것도 되돌릴 수 있다 */
    revert: () => change(saved),
    /** 보낸 모습이 저장되면 부른다. 저장하는 동안 더 고친 것이 있으면 남겨 두고 false를 돌려준다 */
    settle: (sent: T, stored: T = sent) => {
      setHistory(prev => settleDraft(prev, sent, stored, isSame));
      return isSame(draftRef.current, sent);
    },
    /** 쌓은 것을 모두 비우고 value에서 다시 시작한다 */
    reset: (value: T) => setHistory(startHistory(value)),
  };
};
