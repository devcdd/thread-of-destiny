import { cx } from "./ui";

/** 두 점을 잇는 붉은 실. 로그인 화면과 일상 기록 머리에 쓴다 */
export const ThreadMark = ({ className, leftColor, rightColor }: { className?: string; leftColor?: string; rightColor?: string }) => (
  <svg viewBox="0 0 160 40" className={cx("text-thread", className)} aria-hidden>
    <path
      d="M12 20 C 40 4, 60 36, 80 20 S 120 4, 148 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
    />
    <circle cx="12" cy="20" r="5" fill={leftColor ?? "currentColor"} />
    <circle cx="148" cy="20" r="5" fill={rightColor ?? "currentColor"} />
  </svg>
);
