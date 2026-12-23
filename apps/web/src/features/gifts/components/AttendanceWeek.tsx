import { type IAttendance } from "@/features/gifts/api";
import { useAttendance } from "@/features/gifts/queries";
import { ClaimedIcon } from "@/features/pet/components/PetIcons";
import { LoadState } from "@/shared/ui/LoadState";
import { cx, YarnIcon } from "@/shared/ui/ui";

type TAttendanceDay = IAttendance["week"][number];

const stateOf = (day: TAttendanceDay, today: string) => {
  if (day.claimed) return "받았어요";
  if (day.isToday) return "오늘 받아요";
  return day.day < today ? "받지 못했어요" : "아직 오지 않았어요";
};

/** 이번 주 출석. 요일마다 정한 실타래와 받은 날을 보여 준다. 받는 것은 AttendanceWatcher가 저절로 한다 */
export const AttendanceWeek = () => {
  const attendance = useAttendance();
  if (!attendance.data) return <LoadState query={attendance} className="py-4" />;
  const { week } = attendance.data;
  const today = week.find(day => day.isToday)?.day ?? "";
  return (
    <ol className="grid grid-cols-7 gap-1">
      {week.map(day => (
        <li
          key={day.day}
          className={cx(
            "flex flex-col items-center rounded-xl border py-1.5",
            day.isToday ? "border-thread bg-thread/10" : "border-line",
            !day.claimed && day.day < today && "opacity-40",
          )}
        >
          <span className={cx("text-[0.8rem] font-bold", day.isToday && "text-thread")}>{day.label}</span>
          {day.claimed ? <ClaimedIcon className="my-0.5 size-7" /> : <YarnIcon className="my-0.5 size-7" />}
          <span className="text-[0.75rem] font-bold tabular-nums">{day.points}</span>
          <span className="sr-only">{stateOf(day, today)}</span>
        </li>
      ))}
    </ol>
  );
};
