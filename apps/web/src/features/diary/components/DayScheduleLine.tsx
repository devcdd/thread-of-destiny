import { useSchedules } from "@/features/calendar/queries";
import { dayTitlesOf } from "@/features/calendar/spanLayout";
import { monthOf, monthRange } from "@/shared/lib/dates";
import { haptic } from "@/shared/lib/haptics";
import { CalendarIcon } from "@/shared/ui/ui";
import { navigate } from "@/app/router";

/** 지난 날짜에 있었던 기념일과 일정 한 줄. 누르면 캘린더의 그날로 간다. 오늘부터의 일정은 머리 띠의 D-day가 알려 줘서 그리지 않는다 */
export const DayScheduleLine = ({ day, today }: { day: string; today: string }) => {
  // 캘린더와 같은 달 범위로 받아서, 같은 달 안에서 날짜를 넘길 때는 다시 받지 않는다.
  const { from, to } = monthRange(monthOf(day));
  const { data } = useSchedules(from, to, day < today);
  const titles = data && day < today ? dayTitlesOf(data, day) : [];
  if (titles.length === 0) return null;
  return (
    // 바로 위 띠의 D-day 버튼과 누르는 자리가 겹치지 않게, 누르는 자리를 밖으로 넓히지 않고 줄 높이를 44px로 잡는다.
    <p className="mt-1.5 -mb-1 flex justify-center">
      <button
        type="button"
        onClick={() => {
          haptic("selection");
          navigate(`/calendar?day=${day}`);
        }}
        className="inline-flex h-11 max-w-full items-center gap-1 px-2 text-[0.8rem] text-muted select-none active:opacity-60 [&_svg]:size-4 [&_svg]:shrink-0"
      >
        <CalendarIcon />
        <span className="sr-only">그날 일정</span>
        <span className="truncate">{titles[0]}</span>
        {titles.length > 1 && <span className="shrink-0">외 {titles.length - 1}개</span>}
      </button>
    </p>
  );
};
