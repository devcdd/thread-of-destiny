import type { ReactNode } from "react";
import { cx } from "../ui";

/** 손그림 아이콘 아래에 짧은 이름을 단 탭 버튼. 꾸미기와 상점, 게임 화면 모드 탭이 같이 쓴다 */
export const IconTab = ({ label, isOn, onClick, children }: { label: string; isOn: boolean; onClick: () => void; children: ReactNode }) => (
  <button
    type="button"
    role="tab"
    aria-selected={isOn}
    onClick={onClick}
    className={cx(
      "flex min-w-0 flex-1 flex-col items-center rounded-xl pt-1 pb-0.5 active:scale-95",
      isOn ? "bg-card font-bold shadow-sm" : "text-muted opacity-70",
    )}
  >
    {children}
    <span className="text-[0.72rem] leading-4 whitespace-nowrap">{label}</span>
  </button>
);
