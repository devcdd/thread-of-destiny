import { formatDayLabel } from "@/shared/lib/dates";
import { CalendarIcon, cx } from "@/shared/ui/ui";

/**
 * 머리의 날짜 버튼. 누르면 달력을 연다.
 * 글자를 키우거나 실타래가 많아져 자리가 모자라면 아이콘, 요일 순서로 빼고, 그래도 넘치면 숫자로만 보여 준다
 */
export const DayButton = ({ day, today, onClick }: { day: string; today: string; onClick: () => void }) => {
  const isOtherYear = day.slice(0, 4) !== today.slice(0, 4);
  const label = formatDayLabel(day, today);
  const [date, weekday] = label.split(/(?= \()/);
  return (
    <div className="@container flex min-w-0 flex-1">
      <button
        type="button"
        onClick={onClick}
        className={cx(
          "flex h-10 min-w-0 items-center gap-2 rounded-full border border-line bg-card px-3.5 whitespace-nowrap hover:border-ink/40 active:opacity-60",
          isOtherYear ? "max-[460px]:px-2.5 @max-[13.8rem]:px-2.5" : "max-[400px]:px-2.5 @max-[10.1rem]:px-2.5",
          "@max-[6rem]:px-1.5",
        )}
      >
        <span className={cx("flex", isOtherYear ? "max-[460px]:hidden @max-[13.8rem]:hidden" : "max-[400px]:hidden @max-[10.1rem]:hidden")}>
          <CalendarIcon />
        </span>
        <span className="relative min-w-0 font-bold tabular-nums">
          {/* 날짜마다 글자 폭이 달라 버튼 폭이 바뀌지 않게 가장 긴 날짜 폭을 잡아 둔다. */}
          <span aria-hidden className="invisible grid overflow-hidden pr-px">
            <span className="col-start-1 row-start-1">{isOtherYear ? "2026년 12월 28일 (월)" : "12월 28일 (월)"}</span>
            <span className="col-start-1 row-start-1">{label}</span>
          </span>
          {/* 한 줄만 보이는 칸이다. 자리가 모자라면 요일부터 아랫줄로 밀려 가려지고, 날짜까지 밀리면 뒤에 깔아 둔 숫자가 드러난다. */}
          <span className="absolute inset-0 flex flex-wrap justify-center overflow-hidden">
            {/* 4.5와 2.8은 가장 넓은 글꼴에서 잰 숫자 날짜의 폭(em)이다. */}
            <span
              aria-hidden
              className={cx(
                "absolute inset-0 flex items-center justify-center",
                isOtherYear ? "text-[length:min(1em,(100cqi-0.9rem)/4.5)]" : "text-[length:min(1em,(100cqi-0.9rem)/2.8)]",
              )}
            >
              {day.slice(isOtherYear ? 2 : 5).replaceAll("-", ".")}
            </span>
            {/* 줄의 첫 칸은 넘쳐도 밀리지 않아서 빈 칸을 먼저 둔다. */}
            <span className="h-full" />
            <span className="relative bg-card whitespace-pre">{date}</span>
            <span className="relative bg-card whitespace-pre">{weekday}</span>
          </span>
        </span>
      </button>
    </div>
  );
};
