import { useSyncExternalStore } from "react";

let waiting: number | undefined;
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
