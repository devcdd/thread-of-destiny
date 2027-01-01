import { useEffect, useState } from "react";
import { useIsScreenActive } from "@/app/screenStack";
import { onMeetBeat } from "@/features/pet/meet/meetBus";
import { useApplyTask } from "@/features/pet/mutations";
import { petSound } from "@/features/pet/sound/player";
import { haptic } from "@/shared/lib/haptics";
import { onTaskDone } from "./taskBus";
import { tasksLeft, type ITaskNews } from "./tasks";

/** 낚시를 쉬지 않고 하면 줍도감 카드가 끊이지 않아서, 이만큼 기다렸으면 먼저 띄운다 */
const MAX_WAIT_MS = 6000;

/** 잠깐 떠 있는 완료 카드에 보일 것 */
export interface IShownTask extends ITaskNews {
  key: number;
  /** 이것으로 오늘의 할 일을 다 했다 */
  isLast: boolean;
}

/**
 * 오늘의 할 일을 해낼 때마다 카드를 하나씩 차례로 띄운다.
 * isCovered면 화면을 다 덮는 것이 떠 있어서 걷힐 때까지 기다리고, isBusy면 같은 자리에 다른 카드가 떠 있어서 잠깐만 기다린다
 */
export const useTaskCards = ({ isCovered, isBusy = false }: { isCovered: boolean; isBusy?: boolean }) => {
  const [queue, setQueue] = useState<IShownTask[]>([]);
  const [isUp, setIsUp] = useState(false);
  const isActive = useIsScreenActive();
  useEffect(() => {
    // 만나기 밑에 깔린 돌보기 화면까지 같은 카드를 띄우지 않게 한다.
    if (!isActive) return;
    return onTaskDone(news => setQueue(prev => [...prev, { ...news, key: (prev.at(-1)?.key ?? Date.now()) + 1, isLast: tasksLeft(news.tasks) === 0 }]));
  }, [isActive]);

  const applyTask = useApplyTask();
  useEffect(() => {
    if (!isActive) return;
    // 상대가 둔 수로 미니게임이 끝나면 내 할 일은 내 요청의 답이 아니라 만나기 소식에 실려 온다.
    return onMeetBeat(raw => {
      const task = (raw as { task?: ITaskNews } | null)?.task;
      if (task) void applyTask(task);
    });
  }, [isActive, applyTask]);

  const next = queue[0];
  const isWaiting = !!next && !isUp;
  if (isWaiting && !isBusy) setIsUp(true);
  useEffect(() => {
    if (!isWaiting) return;
    const timer = setTimeout(() => setIsUp(true), MAX_WAIT_MS);
    return () => clearTimeout(timer);
  }, [isWaiting]);

  const card = isUp && !isCovered ? next : undefined;
  const isLast = card?.isLast;
  useEffect(() => {
    if (isLast === undefined) return;
    haptic("success");
    petSound.play(isLast ? "levelUp" : "acquire");
  }, [card?.key, isLast]);

  return {
    card,
    dismiss: () => {
      setIsUp(false);
      setQueue(prev => prev.slice(1));
    },
  };
};
