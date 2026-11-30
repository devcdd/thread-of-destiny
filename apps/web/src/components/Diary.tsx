import { useCallback, useEffect, useState } from "react";
import { getDay, type IDay, type IMe } from "../api";
import { addDays, formatDayLabel } from "../dates";
import { CalendarPopup } from "./CalendarPopup";
import { EntryColumn } from "./EntryColumn";
import { ThreadMark } from "./ThreadMark";
import { CalendarIcon, ChevronIcon, PageHeader } from "./ui";

interface IDiaryProps {
  me: IMe;
  colors: { mine: string; partner: string };
  onMeChange: () => void;
  onOpenSettings: () => void;
}

export const Diary = ({ me, colors, onMeChange, onOpenSettings }: IDiaryProps) => {
  const [selected, setSelected] = useState(me.today);
  const [day, setDay] = useState<IDay>();
  const [error, setError] = useState<string>();
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const { user, partner, couple, passes, today } = me;

  const reload = useCallback(() => {
    setError(undefined);
    return getDay(selected)
      .then(setDay)
      .catch(reason => setError(reason instanceof Error ? reason.message : String(reason)));
  }, [selected]);

  useEffect(() => {
    setDay(undefined);
    void reload();
  }, [reload]);

  if (!partner || !couple) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md items-center justify-center px-6 text-center text-muted">
        아직 상대와 연결되지 않았어요. 연결 화면은 곧 만들 예정이에요.
      </main>
    );
  }

  const nameOf = (userId: string) =>
    userId === user.id ? { name: user.nickname, color: colors.mine } : { name: partner.nickname, color: colors.partner };
  const handleChanged = () => {
    void reload();
    // 이용권 수가 바뀌었을 수 있다.
    onMeChange();
  };
  const isFirstDay = selected <= couple.startedOn;
  const isLastDay = selected >= today;

  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader onOpenSettings={onOpenSettings}>
        <button
          type="button"
          onClick={() => setIsCalendarOpen(true)}
          className="flex h-10 shrink-0 items-center gap-2 rounded-full border border-line bg-card px-3.5 whitespace-nowrap hover:border-ink/40"
        >
          <CalendarIcon />
          <span className="font-bold">{formatDayLabel(selected)}</span>
        </button>
        <button
          type="button"
          aria-label="전날"
          disabled={isFirstDay}
          onClick={() => setSelected(addDays(selected, -1))}
          className="rounded-full p-1.5 text-muted hover:text-ink disabled:opacity-30"
        >
          <ChevronIcon direction="left" />
        </button>
        <button
          type="button"
          aria-label="다음날"
          disabled={isLastDay}
          onClick={() => setSelected(addDays(selected, 1))}
          className="rounded-full p-1.5 text-muted hover:text-ink disabled:opacity-30"
        >
          <ChevronIcon direction="right" />
        </button>
        {selected !== today && (
          <button type="button" onClick={() => setSelected(today)} className="text-[0.85rem] whitespace-nowrap text-muted hover:text-ink">
            오늘로
          </button>
        )}
      </PageHeader>

      <ThreadMark className="mx-auto mt-1 mb-3 w-full max-w-60 opacity-80" leftColor={colors.mine} rightColor={colors.partner} />

      {error && <p className="mb-3 text-center text-[0.9rem] text-thread">{error}</p>}
      <div className="grid grid-cols-2 gap-3 sm:gap-5">
        {day ? (
          <>
            <EntryColumn
              key={`${selected}-mine`}
              owner={user}
              color={colors.mine}
              isMine
              entry={day.mine}
              day={selected}
              today={today}
              passesLeft={passes?.left ?? 0}
              nameOf={nameOf}
              onChanged={handleChanged}
            />
            <EntryColumn
              key={`${selected}-partner`}
              owner={partner}
              color={colors.partner}
              isMine={false}
              entry={day.partner}
              day={selected}
              today={today}
              passesLeft={0}
              nameOf={nameOf}
              onChanged={handleChanged}
            />
          </>
        ) : (
          !error && <p className="col-span-2 py-16 text-center text-muted">불러오는 중</p>
        )}
      </div>

      {isCalendarOpen && (
        <CalendarPopup
          selected={selected}
          today={today}
          startedOn={couple.startedOn}
          myColor={colors.mine}
          partnerColor={colors.partner}
          onSelect={setSelected}
          onClose={() => setIsCalendarOpen(false)}
        />
      )}
    </main>
  );
};
