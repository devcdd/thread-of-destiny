import { useEffect, useId, useRef, useSyncExternalStore, type ReactNode } from "react";
import { threadStops } from "@/features/diary/threadColors";
import { SWAY_PERIOD_S, SWAY_VALUES, THREAD_PATH } from "@/features/diary/threadSway";
import { cx } from "@/shared/ui/ui";

interface IThreadMarkProps {
  className?: string;
  leftColor?: string;
  rightColor?: string;
  /** 넘기면 그날 쓴 사람에 따라 실을 칠한다. 넘기지 않으면 붉은 실 그대로다 */
  written?: { left: boolean; right: boolean };
  /** 넘기면 양 끝 점 대신 이 요소를 점 자리에 가운데 맞춰 올린다 */
  ends?: { left: ReactNode; right: ReactNode };
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const subscribeReducedMotion = (onChange: () => void) => {
  const media = window.matchMedia(REDUCED_MOTION);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
};
const isReducedMotion = () => window.matchMedia(REDUCED_MOTION).matches;

/** 가만히 두면 바람에 날리듯 살랑거린다. 움직임 줄이기를 켠 사람에게는 멈춘 실을 보여 준다 */
const Sway = () => {
  const isReduced = useSyncExternalStore(subscribeReducedMotion, isReducedMotion);
  const ref = useRef<SVGAnimateElement>(null);
  // 문서를 읽을 때 있던 animate가 아니라 나중에 끼워 넣은 것이라 Chrome은 첫 프레임에 멈춰 둔다. svg 시계가 돌기 시작한 다음 프레임에 시작시킨다.
  useEffect(() => {
    if (isReduced) return;
    const frame = requestAnimationFrame(() => ref.current?.beginElement());
    return () => cancelAnimationFrame(frame);
  }, [isReduced]);
  if (isReduced) return null;
  return <animate ref={ref} attributeName="d" dur={`${SWAY_PERIOD_S}s`} repeatCount="indefinite" values={SWAY_VALUES} />;
};

/** 두 점을 잇는 실. 끄적끄적 머리에 쓴다 */
export const ThreadMark = ({ ends, className, ...rest }: IThreadMarkProps) => {
  if (!ends) return <ThreadLine className={className} {...rest} />;
  // 점의 x(12, 148)를 viewBox 너비 160에 대한 비율로 옮긴다.
  const end = "absolute top-1/2 flex -translate-x-1/2 -translate-y-1/2";
  return (
    <div className={cx("relative", className)}>
      <ThreadLine className="block w-full" {...rest} hasDots={false} />
      <span className={end} style={{ left: `${(12 / 160) * 100}%` }}>
        {ends.left}
      </span>
      <span className={end} style={{ left: `${(148 / 160) * 100}%` }}>
        {ends.right}
      </span>
    </div>
  );
};

const ThreadLine = ({ className, leftColor, rightColor, written, hasDots = true }: Omit<IThreadMarkProps, "ends"> & { hasDots?: boolean }) => {
  const gradientId = useId();
  if (!written || !leftColor || !rightColor) {
    return (
      <svg viewBox="0 0 160 40" className={cx("text-thread", className)} aria-hidden>
        <path d={THREAD_PATH} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round">
          <Sway />
        </path>
        {hasDots && (
          <>
            <circle cx="12" cy="20" r="5" fill={leftColor ?? "currentColor"} />
            <circle cx="148" cy="20" r="5" fill={rightColor ?? "currentColor"} />
          </>
        )}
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
        d={THREAD_PATH}
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth={isEmpty ? 1.4 : 2}
        strokeDasharray={isEmpty ? "3 4" : undefined}
        strokeLinecap="round"
      >
        <Sway />
      </path>
      {/* 쓴 사람의 점은 채우고, 아직 안 쓴 사람의 점은 테두리만 그린다. */}
      {hasDots && (
        <>
          <circle cx="12" cy="20" r="5" fill={written.left ? leftColor : "var(--color-paper)"} stroke={leftColor} strokeWidth={1.5} />
          <circle cx="148" cy="20" r="5" fill={written.right ? rightColor : "var(--color-paper)"} stroke={rightColor} strokeWidth={1.5} />
        </>
      )}
    </svg>
  );
};
