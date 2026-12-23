import { useState } from "react";
import { haptic } from "@/shared/lib/haptics";
import { ChevronIcon, cx, Modal, TAP_AREA } from "@/shared/ui/ui";

const MONTHS = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, "0"));

const YEAR_BUTTON = cx("rounded-full p-2.5 text-muted hover:bg-paper hover:text-ink enabled:active:opacity-60 disabled:opacity-30", TAP_AREA);

/** 해를 넘기며 달을 고른다. month와 thisMonth, min, max는 YYYY-MM이다. min과 max를 넘기면 그 사이의 달만 고를 수 있다 */
export const MonthPickerDialog = ({
  month,
  thisMonth,
  min,
  max,
  onPick,
  onClose,
}: {
  month: string;
  thisMonth: string;
  min?: string;
  max?: string;
  onPick: (month: string) => void;
  onClose: () => void;
}) => {
  const [year, setYear] = useState(Number(month.slice(0, 4)));
  const moveYear = (delta: number) => {
    haptic("selection");
    setYear(current => current + delta);
  };
  return (
    <Modal label="달 고르기" title="달 고르기" onClose={onClose}>
      <div className="flex items-center justify-between">
        <button type="button" aria-label="이전 해" disabled={min !== undefined && year <= Number(min.slice(0, 4))} onClick={() => moveYear(-1)} className={YEAR_BUTTON}>
          <ChevronIcon direction="left" />
        </button>
        <span className="text-[1.05rem] font-bold tabular-nums">{year}년</span>
        <button type="button" aria-label="다음 해" disabled={max !== undefined && year >= Number(max.slice(0, 4))} onClick={() => moveYear(1)} className={YEAR_BUTTON}>
          <ChevronIcon direction="right" />
        </button>
      </div>
      <div className="mt-3 grid grid-cols-4 gap-2">
        {MONTHS.map(each => {
          const value = `${year}-${each}`;
          const isShown = value === month;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={isShown}
              aria-current={value === thisMonth ? "date" : undefined}
              disabled={(min !== undefined && value < min) || (max !== undefined && value > max)}
              onClick={() => onPick(value)}
              className={cx(
                "h-11 rounded-full text-[0.95rem] tabular-nums transition-colors enabled:active:opacity-60 disabled:text-muted/40",
                isShown ? "bg-ink text-paper" : "border border-line bg-card enabled:hover:border-ink/40",
                !isShown && value === thisMonth && "font-bold text-thread",
              )}
            >
              {Number(each)}월
            </button>
          );
        })}
      </div>
    </Modal>
  );
};
