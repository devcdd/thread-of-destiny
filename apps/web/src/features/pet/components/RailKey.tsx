import type { ReactNode } from "react";
import { cx } from "@/shared/ui/ui";

/** 방 위에 세로로 띄우는 동그란 버튼 한 칸. 이름은 풍경 위에 바로 얹고, 낮은 화면에서는 버튼만 남긴다. 화면 낭독기가 읽을 이름은 children의 버튼이 aria-label로 갖는다 */
export const RailKey = ({ label, className, children }: { label: string; className?: string; children: ReactNode }) => (
  <div className={cx("flex w-14 flex-col items-center", className)}>
    {children}
    <span aria-hidden className="game-label pointer-events-none relative -mt-1.5 text-[0.68rem] leading-tight font-bold whitespace-nowrap [@media(max-height:700px)]:hidden">
      {label}
    </span>
  </div>
);
