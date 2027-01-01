import type { TMeetTasks } from "@/features/pet/meet/useMeetTasks";
import { taskLabelOf } from "@/features/pet/tasks";
import { TaskCard } from "./TaskCard";

interface IMeetTaskOverlayProps {
  tasks: TMeetTasks;
  partnerName: string;
  /** 미니게임의 초대나 접어 둔 판이 위쪽에 떠 있다 */
  isLow: boolean;
  /** 미니게임의 판이나 키보드가 올라와 위쪽 버튼 줄이 사라지고 장면이 낮아졌다 */
  isHigh: boolean;
  /** 알림 자리에 다른 것이 떠 있다 */
  isBusy: boolean;
}

/** 만나기 장면 위에 뜨는 오늘의 할 일. 해낸 것은 카드로, 들어선 장소에서 할 수 있는 것은 한 줄 알림으로 띄운다 */
export const MeetTaskOverlay = ({ tasks: { card, notice, noticeHint, dismiss }, partnerName, isLow, isHigh, isBusy }: IMeetTaskOverlayProps) => {
  if (card) {
    const top = isLow ? "top-[calc(max(0.75rem,env(safe-area-inset-top))+8rem)]" : isHigh ? "top-[max(0.75rem,env(safe-area-inset-top))]" : "top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)]";
    return <TaskCard key={card.key} card={card} partnerName={partnerName} className={top} onClose={dismiss} />;
  }
  if (!notice || isBusy) return null;
  return (
    <p role="status" className="pointer-events-none absolute inset-x-0 top-[calc(max(0.75rem,env(safe-area-inset-top))+4rem)] z-10 mx-auto w-fit max-w-[calc(100%-1.5rem)] rounded-[1.3rem] bg-(--game-ink-day)/85 px-4 py-2 text-center text-[0.85rem] font-bold break-keep text-white motion-safe:animate-[fade-in_180ms_ease-out]">
      오늘의 할 일: {taskLabelOf(notice, partnerName, true)}
      {noticeHint && <span className="block text-[0.8rem] font-normal">{noticeHint}</span>}
    </p>
  );
};
