import { weekdayOf } from "@/shared/lib/dates";
import type { IScheduleInput } from "./api";
import { defaultRemindOf, moveStartsOn, type IScheduleDraft } from "./scheduleForm";

/** 합치는 단위. 날짜와 시각은 따로 합치면 두 사람 다 고르지 않은 때가 되어서 when 하나로 묶는다 */
export const MERGE_FIELDS = ["title", "owner", "when", "repeat", "remind", "places", "play", "memo"] as const;
export type TMergeField = (typeof MERGE_FIELDS)[number];
/** mine은 내가 폼에 쓴 것, latest는 그 사이 저장된 것 */
export type TMergeSide = "mine" | "latest";
export type TMergePicks = Partial<Record<TMergeField, TMergeSide>>;

const contentOf: Record<TMergeField, (s: IScheduleInput) => unknown> = {
  title: s => s.title.trim(),
  owner: s => s.together || s.ownerId,
  when: s => [s.startsOn, s.endsOn, s.startTime, s.endTime],
  // 시작하는 날을 옮기면 그날의 요일이 따라 바뀐다. 그것만으로 반복을 고친 것으로 보지 않게 뺀다.
  repeat: s => s.repeat && [s.repeat.unit, s.repeat.weekdays.filter(weekday => weekday !== weekdayOf(s.startsOn)), s.repeat.until],
  remind: s => s.remindMinutes,
  places: s => s.places.map(({ label, address, lat, lng }) => [label, address, lat, lng]),
  play: s => s.playId ?? "",
  memo: s => s.memo.trim(),
};

const isSame = (field: TMergeField, a: IScheduleInput, b: IScheduleInput) => JSON.stringify(contentOf[field](a)) === JSON.stringify(contentOf[field](b));

/** 종일 일정과 시각이 있는 일정은 고를 수 있는 알림이 달라서, 종일 여부가 바뀌면 알림도 그쪽의 기본값으로 바꾼다 */
const withRemindFor = (s: IScheduleInput, isAllDayNow: boolean, when: IScheduleInput, isAllDay: boolean): IScheduleInput =>
  s.remindMinutes === null || isAllDayNow === isAllDay ? s : { ...s, remindMinutes: defaultRemindOf(when, isAllDay) };

/**
 * 고치기 시작한 값(base)에서 내가 손댄 칸은 그대로 두고, 나머지 칸은 그 사이 저장된 값(latest)으로 바꾼다.
 * 같은 칸을 서로 다르게 고쳤으면 conflicts에 담고 picks에서 고른 쪽을 쓴다. 아직 고르지 않은 칸은 내가 쓴 것이다.
 * taken은 합치면서 내 폼에서 달라진 칸이다
 */
export const mergeSchedule = ({
  base,
  mine,
  latest,
  picks = {},
}: {
  base: IScheduleInput;
  mine: Pick<IScheduleDraft, "form" | "isAllDay">;
  latest: IScheduleInput;
  picks?: TMergePicks;
}) => {
  const isConflict = (field: TMergeField, from: IScheduleInput, my: IScheduleInput, their: IScheduleInput) =>
    !isSame(field, my, their) && !isSame(field, my, from) && !isSame(field, their, from);
  const pick = (field: TMergeField, from: IScheduleInput, my: IScheduleInput, their: IScheduleInput) => {
    if (isConflict(field, from, my, their)) return picks[field] === "latest" ? their : my;
    return isSame(field, my, their) || isSame(field, my, from) ? their : my;
  };

  const when = pick("when", base, mine.form, latest);
  const isAllDay = when === latest ? !latest.startTime : mine.isAllDay;
  const versions = [
    withRemindFor(base, !base.startTime, when, isAllDay),
    withRemindFor(mine.form, mine.isAllDay, when, isAllDay),
    withRemindFor(latest, !latest.startTime, when, isAllDay),
  ] as const;
  const repeating = pick("repeat", ...versions);
  const owned = pick("owner", ...versions);

  const form: IScheduleInput = {
    title: pick("title", ...versions).title,
    startsOn: when.startsOn,
    endsOn: when.endsOn,
    startTime: when.startTime,
    endTime: when.endTime,
    places: pick("places", ...versions).places,
    playId: pick("play", ...versions).playId,
    memo: pick("memo", ...versions).memo,
    together: owned.together,
    ownerId: owned.ownerId,
    remindMinutes: pick("remind", ...versions).remindMinutes,
    // 반복과 시작하는 날이 서로 다른 쪽에서 왔으면 매주 반복의 요일과 끝나는 날을 새 시작에 맞춘다.
    repeat: moveStartsOn(repeating, when.startsOn).repeat ?? repeating.repeat,
  };
  return {
    form,
    isAllDay,
    conflicts: MERGE_FIELDS.filter(field => isConflict(field, ...versions)),
    taken: MERGE_FIELDS.filter(field => !isSame(field, form, mine.form)),
  };
};
