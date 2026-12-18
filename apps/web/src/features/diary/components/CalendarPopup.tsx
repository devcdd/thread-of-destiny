import { useState } from "react";
import { useCalendar } from "@/features/diary/queries";
import { addMonths, formatMonthLabel, monthGrid, monthOf, WEEKDAY_LABELS, weekdayOf } from "@/shared/lib/dates";
import { haptic } from "@/shared/lib/haptics";
import { LoadState } from "@/shared/ui/LoadState";
import { ChevronIcon, cx, Modal, PersonDots, TAP_AREA } from "@/shared/ui/ui";

interface ICalendarPopupProps {
  selected: string;
  today: string;
  startedOn: string;
  myColor: string;
  partnerColor: string;
  onSelect: (day: string) => void;
  onClose: () => void;
}

/** 날짜 버튼에 숫자만 있어서 스크린 리더가 읽을 이름. 2026년 12월 19일 토요일, 둘 다 썼어요 */
const dayButtonLabel = (day: string, marks: { mine?: boolean; partner?: boolean } | undefined) => {
  const [year, month, date] = day.split("-").map(Number);
  const written = marks?.mine && marks.partner ? ", 둘 다 썼어요" : marks?.mine ? ", 내가 썼어요" : marks?.partner ? ", 상대가 썼어요" : "";
  return `${year}년 ${month}월 ${date}일 ${WEEKDAY_LABELS[weekdayOf(day)]}요일${written}`;
};

/** 날짜마다 내가 썼으면 내 색 점, 상대가 썼으면 상대 색 점을 찍는다 */
export const CalendarPopup = ({ selected, today, startedOn, myColor, partnerColor, onSelect, onClose }: ICalendarPopupProps) => {
  const [month, setMonth] = useState(monthOf(selected));
  const calendar = useCalendar(month);
  const days = calendar.data ?? {};

  const canGoBack = month > monthOf(startedOn);
  const canGoForward = month < monthOf(today);

  return (
    <Modal label="날짜 고르기" title="날짜 고르기" onClose={onClose}>
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          aria-label="이전 달"
          disabled={!canGoBack}
          onClick={() => {
            haptic("selection");
            setMonth(addMonths(month, -1));
          }}
          className={cx("rounded-full p-2.5 text-muted hover:bg-paper hover:text-ink enabled:active:opacity-60 disabled:opacity-30", TAP_AREA)}
        >
          <ChevronIcon direction="left" />
        </button>
        <h2 className="text-[1.1rem] font-bold">{formatMonthLabel(month)}</h2>
        <button
          type="button"
          aria-label="다음 달"
          disabled={!canGoForward}
          onClick={() => {
            haptic("selection");
            setMonth(addMonths(month, 1));
          }}
          className={cx("rounded-full p-2.5 text-muted hover:bg-paper hover:text-ink enabled:active:opacity-60 disabled:opacity-30", TAP_AREA)}
        >
          <ChevronIcon direction="right" />
        </button>
      </div>
      <div className="grid grid-cols-7 text-center text-[0.8rem] text-muted">
        {WEEKDAY_LABELS.map(label => (
          <span key={label} className="py-1">
            {label}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {monthGrid(month)
          .flat()
          .map((day, index) => {
            if (!day) return <span key={`blank-${index}`} />;
            const isOut = day > today || day < startedOn;
            const marks = days[day];
            return (
              <button
                key={day}
                type="button"
                aria-label={dayButtonLabel(day, marks)}
                aria-pressed={day === selected}
                aria-current={day === today ? "date" : undefined}
                disabled={isOut}
                onClick={() => {
                  haptic("selection");
                  onSelect(day);
                  onClose();
                }}
                className={cx(
                  "mx-auto flex size-10 flex-col items-center justify-center rounded-full text-[0.95rem]",
                  day === selected ? "bg-ink text-paper" : "hover:bg-paper",
                  day === today && day !== selected && "font-bold text-thread",
                  isOut && "text-muted/40",
                )}
              >
                {Number(day.slice(8))}
                <PersonDots mine={marks?.mine ? myColor : undefined} partner={marks?.partner ? partnerColor : undefined} />
              </button>
            );
          })}
      </div>
      <div className="mt-4 flex items-center justify-center gap-4 text-[0.8rem] text-muted">
        <span className="flex items-center gap-1">
          <span className="size-2 rounded-full" style={{ background: myColor }} />나
        </span>
        <span className="flex items-center gap-1">
          <span className="size-2 rounded-full" style={{ background: partnerColor }} />
          상대
        </span>
      </div>
      {/* 점을 못 받아도 날짜는 고를 수 있어서 달력은 그대로 두고 아래에 다시 시도를 둔다. */}
      {calendar.isError && <LoadState query={calendar} className="pt-3" />}
    </Modal>
  );
};
