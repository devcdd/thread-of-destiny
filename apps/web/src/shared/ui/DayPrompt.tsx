import { useState, type ReactNode } from "react";
import { josa } from "@/shared/lib/josa";
import { Button, DateInput, Modal } from "./ui";

/** 먹도감과 놀도감, 버킷리스트에서 체크하면 며칠에 했는지 묻는 창. 처음 값은 오늘이다. 같이 받을 칸이 있으면 children으로 날짜 아래에 둔다 */
export const DayPrompt = ({
  title,
  name,
  dayLabel,
  confirmLabel,
  today,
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
  /** children에 쓰던 내용이 있는지 */
  isDirty?: boolean;
  /** 저장을 기다리는 동안 확인 버튼에 보일 말. 있으면 버튼을 누를 수 없다 */
  workingLabel?: string;
  error?: string;
  children?: ReactNode;
  onClose: () => void;
  onPick: (day: string) => void;
}) => {
  const [day, setDay] = useState(today);
  return (
    <Modal label={title} title={title} isDirty={isDirty || day !== today} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={event => {
          event.preventDefault();
          if (day !== "" && !workingLabel) onPick(day);
        }}
      >
        <p className="break-keep text-muted select-text">
          “{name}”{josa(name, "을", "를").slice(name.length)} {dayLabel}을 골라 주세요.
        </p>
        <DateInput aria-label={dayLabel} value={day} max={today} onChange={event => setDay(event.target.value)} />
        {children}
        {error && <p className="text-[0.85rem] break-keep text-thread">{error}</p>}
        <div className="flex justify-end gap-1">
          <Button variant="ghost" onClick={onClose}>
            취소
          </Button>
          <Button variant="primary" type="submit" disabled={day === "" || workingLabel !== undefined}>
            {workingLabel ?? confirmLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
