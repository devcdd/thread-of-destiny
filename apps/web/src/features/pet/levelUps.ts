import { useState, useSyncExternalStore } from "react";
import type { IPetAffection } from "./api";

let waiting: number | undefined;
let isGainHeld = false;
const listeners = new Set<() => void>();
const change = (next: number | undefined) => {
  waiting = next;
  for (const listener of listeners) listener();
};

/** 오른 레벨을 적어 둔다. 화면을 떠난 뒤에 답이 와도 다음에 들어왔을 때 축하하게 컴포넌트 밖에 둔다 */
export const holdLevelUp = (level: number) => change(Math.max(level, waiting ?? 0));

/** 적어 둔 레벨을 꺼내서 비운다 */
export const takeLevelUp = () => {
  const level = waiting;
  if (level !== undefined) change(undefined);
  return level;
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** 아직 축하하지 않은 레벨 */
export const useWaitingLevelUp = () => useSyncExternalStore(subscribe, () => waiting);

/** 돌보는 동작에서 효과가 나는 때까지 위쪽 줄의 레벨과 경험치를 돌보기 전으로 붙들거나 놓는다 */
export const holdGain = (isHeld: boolean) => {
  isGainHeld = isHeld;
  for (const listener of listeners) listener();
};

const useGainHeld = () => useSyncExternalStore(subscribe, () => isGainHeld);

/** 화면에 그릴 애정. 서버 답이 먼저 와도 오른 경험치는 수치가 떠오를 때, 오른 레벨은 축하가 뜰 때 바뀐다 */
export const useShownAffection = (affection: IPetAffection | undefined) => {
  const isHeld = useGainHeld();
  const isLevelWaiting = useWaitingLevelUp() !== undefined;
  const [shown, setShown] = useState(affection);
  const isKept = !!shown && (isHeld || isLevelWaiting);
  if (!isKept && shown !== affection) setShown(affection);
  return isKept ? shown : affection;
};
