import type { ITaskNews } from "./tasks";

/** 해낸 오늘의 할 일을 카드를 띄우는 화면에 넘긴다. 돌보기, 줍도감, 대화, 미니게임의 답이 저마다 다른 곳으로 와서 한 길로 모은다 */
type TListener = (news: ITaskNews) => void;

const listeners = new Set<TListener>();

export const onTaskDone = (listener: TListener) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const emitTaskDone = (news: ITaskNews) => {
  for (const listener of listeners) listener(news);
};
