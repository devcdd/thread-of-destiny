import { useState } from "react";
import { MonthPickerDialog } from "@/features/calendar/components/MonthPickerDialog";
import { calendarMarksOf, dayMarksLabel, type TDayMark } from "@/features/diary/answerMarks";
import { useCalendar } from "@/features/diary/queries";
import { addMonths, formatMonthLabel, monthGrid, monthOf, WEEKDAY_LABELS, weekdayOf, weekdaysFrom } from "@/shared/lib/dates";
import { haptic } from "@/shared/lib/haptics";
import { IS_FINE_POINTER } from "@/shared/lib/shell";
import { useWeekStart } from "@/shared/lib/weekStart";
import { LoadState } from "@/shared/ui/LoadState";
import { ChevronIcon, cx, Modal, TAP_AREA, TAP_AREA_Y } from "@/shared/ui/ui";
import { DayMarkDot } from "./DayMarkDot";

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
const dayButtonLabel = (day: string, marks: { mine?: TDayMark; partner?: TDayMark }) => {
  const [year, month, date] = day.split("-").map(Number);
  return `${year}년 ${month}월 ${date}일 ${WEEKDAY_LABELS[weekdayOf(day)]}요일${dayMarksLabel(marks)}`;
};

/** 날짜마다 내가 썼으면 내 색 점, 상대가 썼으면 상대 색 점을 찍는다. 글 없이 오늘의 질문에만 답한 사람은 테두리만 있는 점이다 */
export const CalendarPopup = ({ selected, today, startedOn, myColor, partnerColor, onSelect, onClose }: ICalendarPopupProps) => {
  const [month, setMonth] = useState(monthOf(selected));
  const [isPickingMonth, setIsPickingMonth] = useState(false);
  const weekStart = useWeekStart();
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
        <h2 className="@container min-w-0 flex-1">
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={`${formatMonthLabel(month)}, 달 고르기`}
            onClick={() => setIsPickingMonth(true)}
            className={cx(
              "mx-auto flex h-10 items-center justify-center gap-0.5 rounded-full px-3 text-[1.1rem] font-bold whitespace-nowrap hover:bg-paper active:opacity-60 @max-[9rem]:px-1",
              TAP_AREA_Y,
            )}
          >
            {formatMonthLabel(month)}
            {/* 좁은 화면에서 글자를 키우면 꺾쇠까지 넣을 자리가 없다. */}
            <span aria-hidden className="rotate-90 text-muted @max-[9rem]:hidden [&_svg]:size-4">
              <ChevronIcon direction="right" />
            </span>
          </button>
        </h2>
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
        {weekdaysFrom(weekStart).map(weekday => (
          <span key={weekday} className="py-1">
            {WEEKDAY_LABELS[weekday]}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {monthGrid(month, weekStart)
          .flat()
          .map((day, index) => {
            if (!day) return <span key={`blank-${index}`} />;
            const isOut = day > today || day < startedOn;
            const marks = calendarMarksOf(days[day]);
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
                <span className="flex h-1.5 gap-0.5">
                  {marks.mine && <DayMarkDot mark={marks.mine} color={myColor} />}
                  {marks.partner && <DayMarkDot mark={marks.partner} color={partnerColor} />}
                </span>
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
        <span className="flex items-center gap-1">
          <span className="size-2 rounded-full border border-muted" />
          질문에만 답함
        </span>
      </div>
      {IS_FINE_POINTER && <p className="mt-3 text-center text-[0.8rem] break-keep text-muted">창을 닫고 좌우 방향키를 누르면 날짜를 하루씩 넘겨요</p>}
      {/* 점을 못 받아도 날짜는 고를 수 있어서 달력은 그대로 두고 아래에 다시 시도를 둔다. */}
      {calendar.isError && <LoadState query={calendar} className="pt-3" />}
      {isPickingMonth && (
        <MonthPickerDialog
          month={month}
          thisMonth={monthOf(today)}
          min={monthOf(startedOn)}
          max={monthOf(today)}
          onPick={next => {
            haptic("selection");
            setMonth(next);
            setIsPickingMonth(false);
          }}
          onClose={() => setIsPickingMonth(false)}
        />
      )}
    </Modal>
  );
};
