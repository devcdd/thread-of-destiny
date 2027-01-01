import type { Ref } from "react";
import { useEffect } from "react";
import type { TMeetTasks } from "@/features/pet/meet/useMeetTasks";
import { usePress } from "@/features/pet/meet/usePress";
import { taskLabelOf } from "@/features/pet/tasks";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import { TaskIcon } from "./PetIcons";
import { TaskCard } from "./TaskCard";

/** 읽고 나서 누를 시간까지 둔다 */
const NOTICE_MS = 9000;

interface IMeetTaskOverlayProps {
  tasks: TMeetTasks;
  noticeRef: Ref<HTMLButtonElement>;
  partnerName: string;
  /** 미니게임의 초대나 접어 둔 판이 위쪽에 떠 있다 */
  isLow: boolean;
  /** 미니게임의 판이 올라와 위쪽 버튼 줄이 사라지고 장면이 낮아졌다 */
  isHigh: boolean;
  /** 알림 자리에 다른 것이 떠 있다. 걷힌 뒤에 할 일을 알려 준다 */
  isBusy: boolean;
}

/** 만나기 장면 위에 뜨는 오늘의 할 일. 해낸 것은 카드로, 들어선 장소에서 할 수 있는 것은 누르면 걸어가는 버튼으로 띄운다 */
export const MeetTaskOverlay = ({ tasks: { card, notice, noticeHint, goToNotice, dropNotice, dismiss }, noticeRef, partnerName, isLow, isHigh, isBusy }: IMeetTaskOverlayProps) => {
  const go = usePress(goToNotice);
  const isNoticeShown = !card && !!notice && !isBusy;
  const dropRef = useLatestRef(dropNotice);
  useEffect(() => {
    if (!isNoticeShown) return;
    const timer = setTimeout(() => dropRef.current(), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [isNoticeShown, notice, dropRef]);
  if (card) {
    const top = isLow ? "top-[calc(max(0.75rem,env(safe-area-inset-top))+8rem)] lying:top-[calc(max(0.75rem,env(safe-area-inset-top))+4.25rem)]" : isHigh ? "top-[max(0.75rem,env(safe-area-inset-top))]" : "top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)]";
    return <TaskCard key={card.key} card={card} partnerName={partnerName} className={top} onClose={dismiss} />;
  }
  if (!notice || isBusy) return null;
  return (
    <div role="status" className="pointer-events-none absolute inset-x-3 top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)] z-10 flex justify-center lying:top-[max(0.75rem,env(safe-area-inset-top))]">
      <button
        ref={noticeRef}
        type="button"
        {...go}
        className="game-key pointer-events-auto flex min-h-11 min-w-0 items-center gap-2 rounded-3xl py-1.5 pr-1.5 pl-3 text-left text-[0.9rem] leading-snug break-keep wrap-break-word motion-safe:animate-[fade-in_180ms_ease-out]"
      >
        <TaskIcon className="size-8 shrink-0" />
        <span className="min-w-0">
          <span className="block text-[0.74rem]">오늘의 할 일</span>
          <span className="block font-bold">{taskLabelOf(notice, partnerName, true)}</span>
          {noticeHint && <span className="block text-[0.78rem]">{noticeHint}</span>}
        </span>
        <span className="ml-1 shrink-0 rounded-full bg-(--game-accent) px-3 text-[0.82rem] leading-8 font-bold">가기</span>
      </button>
    </div>
  );
};
