import { useState, type ReactNode } from "react";
import { quotedJosa } from "@/shared/lib/josa";
import { DayTimeFields, KoreanTimeNote } from "./form";
import { Button, DateInput, Modal } from "./ui";

/** 먹도감과 놀도감, 버킷리스트에서 체크하면 며칠에 했는지 묻는 창. 처음 값은 오늘이다. 같이 받을 칸이 있으면 children으로 날짜 아래에 둔다 */
export const DayPrompt = ({
  title,
  name,
  dayLabel,
  confirmLabel,
  today,
  defaultDay = today,
  defaultTime,
  taken = [],
  other,
  isDirty = false,
  workingLabel,
  error,
  children,
  onClose,
  onPick,
}: {
  title: string;
  /** 체크한 음식이나 작품, 버킷리스트의 이름 */
  name: string;
  /** "같이 먹은 날"처럼 고를 날의 이름. 받침이 있는 말이어야 한다 */
  dayLabel: string;
  confirmLabel: string;
  today: string;
  /** 처음 채워 둘 날. 없으면 오늘이다 */
  defaultDay?: string;
  /** 주면 날짜 옆에 시각 칸을 두고 이 값으로 채운다. 빈 문자열이면 비워 둔다 */
  defaultTime?: string;
  /** 이미 적어 둔 날. 고르면 알려 주고 확인을 막는다. defaultDay가 들어 있으면 처음 값을 비워 둔다 */
  taken?: string[];
  /** 날을 적지 않고 할 수 있는 다른 일. 있으면 취소 자리에 둔다 */
  other?: { label: string; onClick: () => void };
  /** children에 쓰던 내용이 있는지 */
  isDirty?: boolean;
  /** 저장을 기다리는 동안 확인 버튼에 보일 말. 있으면 버튼을 누를 수 없다 */
  workingLabel?: string;
  error?: string;
  children?: ReactNode;
  onClose: () => void;
  /** time은 시각 칸이 없거나 비어 있으면 빈 문자열이다 */
  onPick: (day: string, time: string) => void;
}) => {
  const [initialDay] = useState(taken.includes(defaultDay) ? "" : defaultDay);
  const [day, setDay] = useState(initialDay);
  const [initialTime] = useState(defaultTime ?? "");
  const [time, setTime] = useState(initialTime);
  const isTaken = taken.includes(day);
  const canPick = day !== "" && !isTaken && !workingLabel;
  return (
    <Modal label={title} title={title} isDirty={isDirty || day !== initialDay || time !== initialTime} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={event => {
          event.preventDefault();
          if (canPick) onPick(day, time);
        }}
      >
        <p className="break-keep text-muted select-text">
          {quotedJosa(name, "을", "를")} {dayLabel}을 골라 주세요.
        </p>
        {defaultTime === undefined ? (
          <DateInput aria-label={dayLabel} value={day} max={today} onChange={event => setDay(event.target.value)} />
        ) : (
          <div className="flex flex-col gap-1.5">
            <DayTimeFields
              dayLabel={dayLabel}
              timeLabel={`${dayLabel}의 시각`}
              day={day}
              time={time}
              max={today}
              onChange={next => {
                if (next.day !== undefined) setDay(next.day);
                if (next.time !== undefined) setTime(next.time);
              }}
            />
            <KoreanTimeNote />
          </div>
        )}
        {isTaken && <p className="text-[0.85rem] break-keep text-thread">이미 적어 둔 날이에요. 다른 날을 골라 주세요.</p>}
        {children}
        {error && <p className="text-[0.85rem] break-keep text-thread">{error}</p>}
        <div className="flex flex-wrap justify-end gap-1">
          {other ? (
            <Button variant="ghost" className="mr-auto" onClick={other.onClick}>
              {other.label}
            </Button>
          ) : (
            <Button variant="ghost" onClick={onClose}>
              취소
            </Button>
          )}
          <Button variant="primary" type="submit" disabled={!canPick}>
            {workingLabel ?? confirmLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
