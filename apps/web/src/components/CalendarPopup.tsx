import { useEffect, useState } from "react";
import { getCalendar, type ICalendarDay } from "../api";
import { addMonths, formatMonthLabel, monthGrid, monthOf, WEEKDAY_LABELS } from "../dates";
import { haptic } from "../haptics";
import { ChevronIcon, cx, Modal } from "./ui";

interface ICalendarPopupProps {
  selected: string;
  today: string;
  startedOn: string;
  myColor: string;
  partnerColor: string;
  onSelect: (day: string) => void;
  onClose: () => void;
}

/** 날짜마다 내가 썼으면 내 색 점, 상대가 썼으면 상대 색 점을 찍는다 */
export const CalendarPopup = ({ selected, today, startedOn, myColor, partnerColor, onSelect, onClose }: ICalendarPopupProps) => {
  const [month, setMonth] = useState(monthOf(selected));
  const [days, setDays] = useState<Record<string, ICalendarDay>>({});
  const [error, setError] = useState<string>();

  useEffect(() => {
    let isActive = true;
    setError(undefined);
    getCalendar(month)
      .then(list => isActive && setDays(Object.fromEntries(list.map(each => [each.day, each]))))
      .catch(reason => isActive && setError(String(reason.message ?? reason)));
    return () => {
      isActive = false;
    };
  }, [month]);

  const canGoBack = month > monthOf(startedOn);
  const canGoForward = month < monthOf(today);

  return (
    <Modal label="날짜 고르기" onClose={onClose}>
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          aria-label="이전 달"
          disabled={!canGoBack}
          onClick={() => {
            haptic("selection");
            setMonth(addMonths(month, -1));
          }}
          className="rounded-full p-1.5 text-muted hover:bg-paper hover:text-ink disabled:opacity-30"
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
          className="rounded-full p-1.5 text-muted hover:bg-paper hover:text-ink disabled:opacity-30"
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
                  {marks?.mine && <span className="size-1.5 rounded-full" style={{ background: myColor }} />}
                  {marks?.partner && <span className="size-1.5 rounded-full" style={{ background: partnerColor }} />}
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
      </div>
      {error && <p className="mt-3 text-center text-[0.85rem] text-thread">{error}</p>}
    </Modal>
  );
};
