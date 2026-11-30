import { useId } from "react";
import { cx } from "./ui";

interface IThreadMarkProps {
  className?: string;
  leftColor?: string;
  rightColor?: string;
  /** 넘기면 그날 쓴 사람에 따라 실을 칠한다. 넘기지 않으면 붉은 실 그대로다 */
  written?: { left: boolean; right: boolean };
}

const EMPTY = "var(--color-line)";

/** 실 양 끝의 색. 한 사람만 썼으면 실 전체를 그 사람 색으로, 둘 다 썼으면 두 색을 잇는다 */
export const threadStops = (left: string, right: string, written: { left: boolean; right: boolean }) => {
  if (written.left && written.right) return [left, right] as const;
  if (written.left) return [left, left] as const;
  if (written.right) return [right, right] as const;
  return [EMPTY, EMPTY] as const;
};

/** 두 점을 잇는 실. 로그인 화면과 일상 기록 머리에 쓴다 */
export const ThreadMark = ({ className, leftColor, rightColor, written }: IThreadMarkProps) => {
  const gradientId = useId();
  if (!written || !leftColor || !rightColor) {
    return (
      <svg viewBox="0 0 160 40" className={cx("text-thread", className)} aria-hidden>
        <path d="M12 20 C 40 4, 60 36, 80 20 S 120 4, 148 20" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" />
        <circle cx="12" cy="20" r="5" fill={leftColor ?? "currentColor"} />
        <circle cx="148" cy="20" r="5" fill={rightColor ?? "currentColor"} />
      </svg>
    );
  }
  const [from, to] = threadStops(leftColor, rightColor, written);
  const isEmpty = !written.left && !written.right;
  return (
    <svg viewBox="0 0 160 40" className={className} aria-hidden>
      <defs>
        <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="12" y1="20" x2="148" y2="20">
          <stop offset="0" stopColor={from} className="transition-[stop-color] duration-500" />
          <stop offset="1" stopColor={to} className="transition-[stop-color] duration-500" />
        </linearGradient>
      </defs>
      <path
        d="M12 20 C 40 4, 60 36, 80 20 S 120 4, 148 20"
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth={isEmpty ? 1.4 : 2}
        strokeDasharray={isEmpty ? "3 4" : undefined}
        strokeLinecap="round"
      />
      {/* 쓴 사람의 점은 채우고, 아직 안 쓴 사람의 점은 테두리만 그린다. */}
      <circle cx="12" cy="20" r="5" fill={written.left ? leftColor : "var(--color-paper)"} stroke={leftColor} strokeWidth={1.5} />
      <circle cx="148" cy="20" r="5" fill={written.right ? rightColor : "var(--color-paper)"} stroke={rightColor} strokeWidth={1.5} />
    </svg>
  );
};
