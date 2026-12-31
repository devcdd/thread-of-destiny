import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { IPet } from "@/features/pet/api";
import { GAUGES, PET_STAT_LOW, type TGaugeKey } from "@/features/pet/gauges";
import { cx } from "@/shared/ui/ui";

const GAIN_MS = 1400;

/**
 * 방 위쪽에 띄우는 게이지 줄. 이름, 얇은 막대, 숫자를 한 줄에 둔다. 방은 테마를 타지 않아서 어두운 화면에서도 밝은 색으로 둔다. onDrain은 개발 서버에서만 준다.
 * showsGain이면 오른 만큼을 막대 아래에 잠깐 띄운다. warnsLow가 아니면 낮은 게이지도 배고픔, 삐짐으로 바꿔 부르지 않고 양만 보여 준다
 */
export const Gauges = ({ stats, warnsLow = true, showsGain = true, onDrain }: { stats: IPet["stats"]; warnsLow?: boolean; showsGain?: boolean; onDrain?: (gauge: TGaugeKey) => void }) => (
  <section className="game-float game-key grid h-9 grid-cols-3 items-center gap-3 rounded-full px-4 text-[0.78rem]">
    {GAUGES.map(({ key, label, color, bottom }) => {
      const isLow = warnsLow && stats[key] <= PET_STAT_LOW;
      return (
        <div key={key} className="relative flex min-w-0 items-center gap-1.5">
          <span className={cx("shrink-0 font-bold whitespace-nowrap", isLow && "text-thread")}>{isLow ? bottom : label}</span>
          <div className="game-track h-3.5 min-w-0 flex-1 overflow-hidden p-0.5" role="meter" aria-label={label} aria-valuenow={stats[key]} aria-valuemin={0} aria-valuemax={100}>
            {/* 0이어도 색이 조금 보여야 어느 게이지인지 알아서 최소 폭을 둔다. */}
            <div className="game-fill h-full min-w-2.5 transition-[width] duration-700" style={{ width: `${stats[key]}%`, "--fill": isLow ? "var(--color-thread)" : color } as CSSProperties} />
          </div>
          {onDrain ? (
            <button type="button" onClick={() => onDrain(key)} disabled={stats[key] <= 0} aria-label={`${label} 0으로`} className="shrink-0 rounded border border-dashed border-line px-1 text-[0.7rem] tabular-nums disabled:opacity-40">
              {stats[key]}
            </button>
          ) : (
            <span className={cx("shrink-0 font-bold tabular-nums", isLow && "text-thread")}>{stats[key]}</span>
          )}
          {showsGain && <Gain value={stats[key]} color={color} />}
        </div>
      );
    })}
  </section>
);

/** 게이지가 오르면 오른 만큼을 숫자 아래에 잠깐 띄운다. 위에는 버튼 줄이 있다 */
const Gain = ({ value, color }: { value: number; color: string }) => {
  const [gain, setGain] = useState<{ amount: number; key: number }>();
  const before = useRef(value);
  useEffect(() => {
    const amount = value - before.current;
    before.current = value;
    if (amount <= 0) return setGain(undefined);
    setGain({ amount, key: Date.now() });
    const timer = setTimeout(() => setGain(undefined), GAIN_MS);
    return () => clearTimeout(timer);
  }, [value]);
  if (!gain) return null;
  return (
    <span
      key={gain.key}
      className="pointer-events-none absolute top-full right-0 z-10 mt-3 rounded-full px-1.5 py-0.5 text-[0.8rem] leading-tight font-bold text-[#2d2b28] tabular-nums shadow-sm motion-safe:animate-[gain-rise_1400ms_ease-out_both]"
      style={{ background: color }}
      aria-hidden
    >
      +{gain.amount}
    </span>
  );
};
