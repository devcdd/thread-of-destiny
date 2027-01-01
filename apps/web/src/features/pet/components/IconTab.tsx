import type { ReactNode } from "react";
import { cx, TAP_AREA_Y } from "@/shared/ui/ui";

/**
 * 손그림 아이콘 아래에 짧은 이름을 단 탭 버튼. 꾸미기와 상점의 분류 탭 줄에 쓴다. text는 보이는 이름이 읽어 줄 이름과 다를 때만 준다
 */
export const IconTab = ({ label, text = label, isOn, onClick, children }: { label: string; text?: string; isOn: boolean; onClick: () => void; children: ReactNode }) => (
  <button
    type="button"
    role="tab"
    aria-selected={isOn}
    aria-label={label}
    onClick={onClick}
    className={cx(
      "flex min-w-0 flex-1 flex-col items-center game-corner pt-1 pb-0.5 active:scale-95",
      TAP_AREA_Y,
      isOn ? "game-key font-bold [--key:#ffb65c]" : "text-muted",
    )}
  >
    {/* 버튼째 흐리게 하면 작은 이름이 잘 안 읽혀서 그림만 흐리게 한다. */}
    <span className={cx("flex", !isOn && "opacity-70")}>{children}</span>
    <span aria-hidden className="text-[0.72rem] leading-4 whitespace-nowrap">
      {text}
    </span>
  </button>
);
