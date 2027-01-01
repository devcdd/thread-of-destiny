import { useEffect, useRef, useState } from "react";
import { TALLY_MS, tallyAt } from "@/features/pet/tally";
import { cx } from "@/shared/ui/ui";
import { YarnBallIcon } from "./PetIcons";
import { formatNumber } from "./shop/YarnCount";

const reducesMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * 내 실타래 수. 받으면 올라가며 세고 쓰면 빠지면서, 바뀐 양을 숫자 아래에 잠깐 띄운다.
 * isHeld 동안에는 앞의 수에 멈춰 있다가 풀리면 센다. 팝업이 가린 동안 세고 끝나지 않게 한다. isKnown이 아니면 아직 정확한 수가 아니라서 세지 않고 바꾼다
 */
export const YarnTally = ({ value, isHeld, isKnown }: { value: number; isHeld: boolean; isKnown: boolean }) => {
  const textRef = useRef<HTMLSpanElement>(null);
  // 세는 동안 1초에 60번 다시 그리지 않게 글자를 직접 바꾼다. React가 덮지 않게 처음 값만 넘긴다.
  const [first] = useState(() => formatNumber(value));
  const shownRef = useRef(value);
  const goalRef = useRef(value);
  const [change, setChange] = useState<{ amount: number; key: number }>();

  useEffect(() => {
    const write = (next: number) => {
      shownRef.current = next;
      textRef.current!.textContent = formatNumber(next);
    };
    if (!isKnown) {
      goalRef.current = value;
      return write(value);
    }
    if (isHeld || shownRef.current === value) return;
    if (goalRef.current !== value) setChange({ amount: value - goalRef.current, key: Date.now() });
    goalRef.current = value;
    if (reducesMotion()) return write(value);
    const from = shownRef.current;
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const progress = (now - start) / TALLY_MS;
      write(tallyAt(from, value, progress));
      if (progress < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value, isHeld, isKnown]);

  useEffect(() => {
    if (!change) return;
    const timer = setTimeout(() => setChange(undefined), 1500);
    return () => clearTimeout(timer);
  }, [change]);

  const isSpent = !!change && change.amount < 0;
  return (
    <span className="relative flex items-center gap-1">
      <YarnBallIcon key={`yarn-${change?.key}`} className={cx("size-5.5 shrink-0", change && (isSpent ? "motion-safe:animate-[yarn-unwind_700ms_ease-out]" : "motion-safe:animate-[yarn-wind_700ms_ease-out]"))} />
      <span ref={textRef} className="tabular-nums">
        {first}
      </span>
      {change && (
        <span
          key={`change-${change.key}`}
          aria-hidden
          className={cx(
            "pointer-events-none absolute top-full right-0 z-10 mt-2 rounded-full px-2 py-0.5 text-[0.85rem] leading-tight font-bold tabular-nums",
            isSpent ? "bg-(--game-ink-day) text-white motion-safe:animate-[yarn-spent_1500ms_ease-out_both]" : "bg-[#f5d582] text-(--game-ink-day) motion-safe:animate-[yarn-got_1500ms_ease-out_both]",
          )}
        >
          {isSpent ? "−" : "+"}
          {formatNumber(Math.abs(change.amount))}
        </span>
      )}
    </span>
  );
};
