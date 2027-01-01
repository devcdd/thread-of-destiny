import type { ReactNode } from "react";
import { agoOf } from "@/features/pet/ago";
import { cx, TAP_AREA_Y } from "@/shared/ui/ui";

/** 방 왼쪽 아래에 띄우는 지금 기분 표시. 게이지 "기분"과 헷갈리지 않게 "지금 설렘"처럼 쓴다. onClick을 주면 누를 수 있고, action은 누르면 할 일이다 */
export const MoodBadge = ({ at, action, onClick, children }: { at?: string; action?: string; onClick?: () => void; children: ReactNode }) => {
  const className = "game-key flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[0.85rem]";
  const content = (
    <>
      {/* 좁은 화면에서는 배지가 캐릭터 발을 가려서 상태 이름만 남긴다. 시각은 누르면 열리는 창에도 있다. */}
      <span className={cx("text-(--game-ink-day)/70", action && onClick && "max-[359px]:sr-only")}>지금</span>
      <span className="font-bold">{children}</span>
      {at && <span className={cx("text-[0.75rem] text-(--game-ink-day)/70", action && onClick && "max-[359px]:sr-only")}>{agoOf(at)}</span>}
      {action && onClick && <span className="ml-0.5 border-l border-(--game-ink-day)/20 pl-2 font-bold">{action}</span>}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className={cx(className, TAP_AREA_Y)}>
      {content}
    </button>
  ) : (
    <p className={className}>{content}</p>
  );
};
