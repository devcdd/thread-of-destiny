import type { ReactNode } from "react";
import { cx } from "@/shared/ui/ui";

/** 반짝이가 뜨는 자리(%)와 크기(rem), 시작하는 때(초) */
const SPARKLES = [
  { x: 14, y: 24, size: 1.1, delay: 0 },
  { x: 84, y: 16, size: 0.9, delay: -0.7 },
  { x: 90, y: 62, size: 1.2, delay: -1.5 },
  { x: 8, y: 70, size: 0.8, delay: -1.1 },
];

/** 선물을 크게 보여 주는 무대. 뒤에서 빛줄기가 천천히 돌고 둘레에 반짝이가 뜬다. 빛이 퍼지는 높이는 --rays로 바꾼다 */
export const GiftStage = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cx("relative isolate mx-auto flex w-fit justify-center", className)}>
    <span aria-hidden className="gift-rays" />
    {children}
    {SPARKLES.map(({ x, y, size, delay }) => (
      <span key={`${x},${y}`} aria-hidden className="gift-sparkle absolute" style={{ left: `${x}%`, top: `${y}%`, width: `${size}rem`, animationDelay: `${delay}s` }} />
    ))}
  </div>
);
