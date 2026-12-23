import { useState } from "react";
import { addEatenDayRow, type IEatenDayRow } from "@/features/foods/eatenDayRows";
import { checkedLabel, formatEatenDay } from "@/features/foods/foods";
import type { IMe } from "@/shared/api/types";
import { haptic } from "@/shared/lib/haptics";
import { FormRow, TimeInput, TimeRow } from "@/shared/ui/form";
import { Button, CloseIcon, DateInput } from "@/shared/ui/ui";

const LABEL = "같이 먹은 날";

// 단골 음식은 날이 계속 늘어서, 창이 길어지지 않게 위쪽 줄만 먼저 보인다.
const FOLDED_ROWS = 3;

/** FormCard 안에 놓는 같이 먹은 날. 날짜를 고치는 동안에는 줄이 자리를 옮기지 않고, 저장하면 최근 날부터 다시 놓인다 */
export const EatenDayRows = ({
  rows,
  me,
  canAdd,
  onChange,
}: {
  rows: IEatenDayRow[];
  me: IMe;
  /** 이미 먹은 음식이라 또 먹은 날을 더할 수 있는지. 아니면 날짜 한 줄만 둔다 */
  canAdd: boolean;
  onChange: (rows: IEatenDayRow[]) => void;
}) => {
  const [isUnfolded, setIsUnfolded] = useState(false);
  // 한 줄만 접으면 더 보기 버튼이 그 자리를 그대로 차지해서 접지 않는다.
  const shown = isUnfolded || rows.length <= FOLDED_ROWS + 1 ? rows : rows.slice(0, FOLDED_ROWS);
  const change = (row: IEatenDayRow, next: Partial<IEatenDayRow>) => onChange(rows.map(each => (each === row ? { ...each, ...next } : each)));
  const dayInput = (row: IEatenDayRow, label: string) => (
    <DateInput
      isPill
      value={row.day}
      max={me.today}
      aria-label={label}
      onChange={event => change(row, { day: event.target.value })}
    />
  );

  const [first] = rows;
  if (!canAdd && first && rows.length === 1) {
    return (
      <>
        <FormRow label={LABEL}>{dayInput(first, LABEL)}</FormRow>
        <TimeRow inputLabel="같이 먹은 시각" value={first.time} onChange={time => change(first, { time })} />
      </>
    );
  }

  return (
    <div role="group" aria-label={LABEL} className="px-4 py-1">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-2">
        <span aria-hidden>{LABEL}</span>
        <Button
          size="sm"
          variant="ghost"
          className="-mr-3"
          aria-label="또 먹은 날 적기"
          onClick={() => {
            haptic("selection");
            onChange(addEatenDayRow(rows, me.today));
          }}
        >
          <span aria-hidden className="text-[1.05rem] leading-none">
            +
          </span>
          또 먹은 날
        </Button>
      </div>
      {shown.map((row, index) => (
        <div key={row.key} className="flex min-h-12 flex-wrap items-center justify-end">
          <span className="flex-1 basis-12 py-0.5 pr-1 text-[0.8rem] leading-snug break-keep text-muted">
            {row.day !== "" && rows.slice(0, index).some(each => each.day === row.day) ? "같은 날은 하루로 쳐요" : checkedLabel(row.mark, me, row.day)}
          </span>
          <span className="flex items-center gap-1.5">
            {dayInput(row, `${LABEL} ${index + 1}`)}
            <TimeInput value={row.time} aria-label={`같이 먹은 시각 ${index + 1}`} onChange={event => change(row, { time: event.target.value })} />
            {rows.length > 1 && (
              <button
                type="button"
                aria-label={`${row.day === "" ? "안 고른 날" : formatEatenDay(row.day, me.today)} 빼기`}
                onClick={() => {
                  haptic("selection");
                  onChange(rows.filter(each => each !== row));
                }}
                className="-mr-3 flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink active:opacity-60"
              >
                <CloseIcon />
              </button>
            )}
          </span>
        </div>
      ))}
      {rows.length > shown.length && (
        <button type="button" onClick={() => setIsUnfolded(true)} className="flex min-h-11 w-full items-center text-left text-[0.85rem] text-muted hover:text-ink active:opacity-60">
          먹은 날 {rows.length - shown.length}개 더 보기
        </button>
      )}
    </div>
  );
};
