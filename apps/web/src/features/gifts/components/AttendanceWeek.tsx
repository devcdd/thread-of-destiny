import type { CSSProperties } from "react";
import { type IAttendance } from "@/features/gifts/api";
import { useAttendance } from "@/features/gifts/queries";
import { ClaimedIcon, YarnBallIcon } from "@/features/pet/components/PetIcons";
import { useIsRelief } from "@/features/pet/relief";
import { LoadState } from "@/shared/ui/LoadState";
import { cx } from "@/shared/ui/ui";

type TAttendanceDay = IAttendance["week"][number];

// 좁은 화면에서 글자를 키우면 칸이 그림보다 좁아져서 칸 너비를 넘지 않게 한다.
const ICON = "my-0.5 aspect-square w-full max-w-7";

const stateOf = (day: TAttendanceDay, today: string) => {
  if (day.claimed) return "받았어요";
  if (day.isToday) return "오늘 받아요";
  return day.day < today ? "받지 못했어요" : "아직 오지 않았어요";
};

const TODAY_TILE = { "--tile": "color-mix(in srgb, #ffcf6b 38%, var(--color-card))" } as CSSProperties;

const tileClassOf = (isRelief: boolean, isToday: boolean) => {
  if (isRelief) return cx("game-tile", isToday && "game-picked");
  return cx("border", isToday ? "border-thread bg-thread/10" : "border-line");
};

/** 이번 주 출석. 요일마다 정한 실타래와 받은 날을 보여 준다. 받는 것은 AttendanceWatcher가 저절로 한다 */
export const AttendanceWeek = () => {
  const isRelief = useIsRelief();
  const attendance = useAttendance();
  if (!attendance.data) return <LoadState query={attendance} className="py-4" />;
  const { week } = attendance.data;
  const today = week.find(day => day.isToday)?.day ?? "";
  return (
    <ol className="grid grid-cols-7 gap-1.5">
      {week.map(day => (
        <li key={day.day} className={cx("flex flex-col items-center rounded-xl px-0.5 py-1.5", tileClassOf(isRelief, day.isToday))} style={day.isToday ? TODAY_TILE : undefined}>
          <span className={cx("text-[0.8rem]", day.isToday ? "font-bold" : "text-muted")}>{day.label}</span>
          {/* 놓친 날은 실타래만 흐리게 한다. 글자까지 흐리면 읽기 어렵다. */}
          {day.claimed ? <ClaimedIcon className={ICON} /> : <YarnBallIcon className={cx(ICON, day.day < today && "opacity-40 grayscale")} />}
          <span className={cx("text-[0.75rem] tabular-nums", day.isToday ? "font-bold" : "text-muted")}>{day.points}</span>
          <span className="sr-only">{stateOf(day, today)}</span>
        </li>
      ))}
    </ol>
  );
};
