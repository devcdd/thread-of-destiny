import type { IPet } from "@/features/pet/api";
import { GAUGES, PET_STAT_LOW, type TGaugeKey } from "@/features/pet/gauges";
import { cx } from "@/shared/ui/ui";

/** 이름, 얇은 막대, 숫자를 한 줄에 둬서 방 아래 세로 자리를 적게 쓴다. onDrain은 개발 서버에서만 준다 */
export const Gauges = ({ stats, onDrain }: { stats: IPet["stats"]; onDrain?: (gauge: TGaugeKey) => void }) => (
  <section className="grid h-9 shrink-0 grid-cols-3 items-center gap-3 px-4 text-[0.75rem]">
    {GAUGES.map(({ key, label, color, bottom }) => {
      const isLow = stats[key] <= PET_STAT_LOW;
      return (
        <div key={key} className="flex min-w-0 items-center gap-1.5">
          <span className={cx("shrink-0 font-bold whitespace-nowrap", isLow && "text-thread")}>{isLow ? bottom : label}</span>
          <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-ink/10" role="meter" aria-label={label} aria-valuenow={stats[key]} aria-valuemin={0} aria-valuemax={100}>
            {/* 0이어도 색이 조금 보여야 어느 게이지인지 알아서 최소 폭을 둔다. */}
            <div className={cx("h-full min-w-1.5 rounded-full transition-[width] duration-700", isLow && "bg-thread")} style={{ width: `${stats[key]}%`, background: isLow ? undefined : color }} />
          </div>
          {onDrain ? (
            <button type="button" onClick={() => onDrain(key)} disabled={stats[key] <= 0} aria-label={`${label} 0으로`} className="shrink-0 rounded border border-dashed border-line px-1 text-[0.68rem] tabular-nums disabled:opacity-40">
              {stats[key]}
            </button>
          ) : (
            <span className={cx("shrink-0 tabular-nums", isLow ? "font-bold text-thread" : "text-muted")}>{stats[key]}</span>
          )}
        </div>
      );
    })}
  </section>
);
