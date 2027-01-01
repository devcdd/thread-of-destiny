import { type IAttendance } from "@/features/gifts/api";
import { useAttendance } from "@/features/gifts/queries";
import { ClaimedIcon, YarnBallIcon } from "@/features/pet/components/PetIcons";
import { LoadState } from "@/shared/ui/LoadState";
import { cx, YarnIcon } from "@/shared/ui/ui";

type TAttendanceDay = IAttendance["week"][number];

// 좁은 화면에서 글자를 키우면 칸이 그림보다 좁아져서 칸 너비를 넘지 않게 한다.
const ICON = "my-0.5 aspect-square w-full max-w-7";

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
  // 놓친 날은 실타래만 흐리게 한다. 글자까지 흐리면 읽기 어렵다.
  const yarnClassOf = (day: TAttendanceDay) => cx(ICON, day.day < today && "opacity-40 grayscale");
  return (
    <ol className="grid grid-cols-7 gap-1.5">
      {week.map(day => (
        <li key={day.day} className={cx("flex flex-col items-center rounded-xl border px-0.5 py-1.5 game:game-tile game:border-transparent", day.isToday ? "border-thread bg-thread/10 game:game-picked" : "border-line")}>
          <span className={cx("text-[0.8rem]", day.isToday ? "font-bold" : "text-muted")}>{day.label}</span>
          {day.claimed ? (
            <ClaimedIcon className={ICON} />
          ) : (
            <>
              <YarnIcon className={cx(yarnClassOf(day), "game:hidden")} />
              <YarnBallIcon className={cx(yarnClassOf(day), "hidden game:block")} />
            </>
          )}
          <span className={cx("text-[0.75rem] tabular-nums", day.isToday ? "font-bold" : "text-muted")}>{day.points}</span>
          <span className="sr-only">{stateOf(day, today)}</span>
        </li>
      ))}
    </ol>
  );
};
