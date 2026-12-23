import type { ReactNode } from "react";
import { cx, TAP_AREA_Y } from "@/shared/ui/ui";

/**
 * 손그림 아이콘 아래에 짧은 이름을 단 탭 버튼. 꾸미기와 상점, 게임 화면 모드 탭이 같이 쓴다.
 * isCompact면 이름을 접어 탭 높이를 줄인다. 이름은 화면에서만 감추고 읽어 주는 이름으로는 남긴다. text는 보이는 이름이 읽어 줄 이름과 다를 때만 준다
 */
export const IconTab = ({ label, text = label, isOn, isCompact = false, onClick, children }: { label: string; text?: string; isOn: boolean; isCompact?: boolean; onClick: () => void; children: ReactNode }) => (
  <button
    type="button"
    role="tab"
    aria-selected={isOn}
    aria-label={label}
    onClick={onClick}
    className={cx(
      "flex min-w-0 flex-1 flex-col items-center rounded-xl pt-1 pb-0.5 active:scale-95",
      // 모드 탭은 패널을 내리면 아이콘만 남아 낮아진다.
      TAP_AREA_Y,
      isOn ? "bg-card font-bold shadow-sm" : "text-muted",
    )}
  >
    {/* 버튼째 흐리게 하면 작은 이름이 잘 안 읽혀서 그림만 흐리게 한다. */}
    <span className={cx("flex", !isOn && "opacity-70")}>{children}</span>
    <span aria-hidden className={cx("grid transition-[grid-template-rows,opacity] duration-200", isCompact ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr]")}>
      <span className="overflow-hidden text-[0.72rem] leading-4 whitespace-nowrap">{text}</span>
    </span>
  </button>
);
