import { useEffect } from "react";
import { usePress } from "@/features/pet/meet/usePress";
import { taskLabelOf } from "@/features/pet/tasks";
import type { IShownTask } from "@/features/pet/useTaskCards";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import { cx } from "@/shared/ui/ui";
import { YarnReward } from "./FindCard";
import { TaskIcon } from "./PetIcons";
import { Confetti } from "./Splash";

const SHOW_MS = 3000;
/** 마지막 것은 덤까지 읽을 것이 많아 조금 더 오래 보여 준다 */
const SHOW_LAST_MS = 4200;
const FADE_MS = 220;

/** 방금 해낸 오늘의 할 일을 잠깐 보여 주는 카드. 줍도감의 FindCard와 같은 모양이고, 누르면 바로 닫힌다. className은 놓일 자리다 */
export const TaskCard = ({ card: { done, earned, bonus, isLast }, partnerName, className, onClose }: { card: IShownTask; partnerName: string; className: string; onClose: () => void }) => {
  const showMs = isLast ? SHOW_LAST_MS : SHOW_MS;
  const closeRef = useLatestRef(onClose);
  useEffect(() => {
    const timer = setTimeout(() => closeRef.current(), showMs);
    return () => clearTimeout(timer);
  }, [closeRef, showMs]);
  const press = usePress(onClose);
  return (
    <div role="status" className={cx("pointer-events-none absolute inset-x-3 z-20 flex justify-center", className)}>
      <div className="relative animate-[fade-out_220ms_ease-in_forwards]" style={{ animationDelay: `${showMs - FADE_MS}ms` }}>
        {isLast && <Confetti />}
        <button
          type="button"
          className={cx("game-float game-tile game-lift pointer-events-auto motion-safe:animate-[gift-open_260ms_ease-out] relative flex items-center gap-3 rounded-3xl py-2.5 pr-5 pl-3 text-left", isLast && "[--tile:#ffe9a8]")}
          {...press}
        >
          <TaskIcon className={cx("shrink-0", isLast ? "size-18" : "size-14")} />
          <span className="min-w-0">
            <span className="block text-[0.82rem] leading-tight font-bold text-[#b2481c]">{isLast ? "오늘의 할 일을 다 했어요!" : "오늘의 할 일 완료"}</span>
            {done && <span className="block text-[1.05rem] leading-snug font-bold break-keep">{taskLabelOf(done, partnerName)}</span>}
            <YarnReward amount={earned} />
            {isLast && <span className="block text-[0.82rem] leading-snug break-keep">셋을 다 해서 {bonus}개를 더 받았어요</span>}
          </span>
        </button>
      </div>
    </div>
  );
};
