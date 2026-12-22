import { useEffect, useRef, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { ApiError } from "@/shared/api/client";
import { type ISchedule, type IScheduleInput, type IScheduleRepeat, type TRepeatUnit } from "@/features/calendar/api";
import { inkOf } from "@/shared/lib/colors";
import { addDays, formatClock, formatDayLabel, reminderAt, WEEKDAY_LABELS, weekdayOf } from "@/shared/lib/dates";
import {
  dayAfterSave,
  moveStartsOn,
  moveStartTime,
  parseScheduleDraft,
  scheduleDraftKey,
  weekdaysWith,
  whenProblemOf,
  withPendingPlace,
  type IScheduleDraft,
} from "@/features/calendar/scheduleForm";
import { clearDraft, pickDraft, saveDraft } from "@/shared/lib/drafts";
import { focusCalendarDay } from "@/features/calendar/viewedDay";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { useDeleteScheduleMutation, useSaveScheduleMutation, useShowSchedulePlaceOnMapMutation } from "@/features/calendar/mutations";
import { lastScheduleTogether, rememberScheduleTogether } from "@/shared/lib/settings";
import { IS_NATIVE_SHELL } from "@/shared/lib/shell";
import { useToast } from "@/shared/ui/Toast";
import { Button, ChevronIcon, cx, DateInput, Modal, Segmented, TAP_AREA_ROW, TAP_AREA_Y } from "@/shared/ui/ui";
import { SchedulePlacesField } from "./SchedulePlacesField";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { downloadICS } from "@/features/calendar/download";
import { errorText } from "@/shared/lib/errorText";
import { focusNextOnEnter } from "@/shared/lib/keyboard";
import { nativeApp } from "@/shared/lib/nativeApp";
import { useAppInfo } from "@/shared/hooks/useAppInfo";
import { useMe } from "@/features/account/queries";
import { navigate } from "@/app/router";

/** "12월 24일 (목) 오후 7:00 ~ 9:30"처럼 언제인지 한 줄로 쓴다 */
export const formatWhen = (s: Pick<ISchedule, "startsOn" | "endsOn" | "startTime" | "endTime">) => {
  const isOneDay = s.startsOn === s.endsOn;
  if (!s.startTime) return isOneDay ? `${formatDayLabel(s.startsOn)} 하루 종일` : `${formatDayLabel(s.startsOn)} ~ ${formatDayLabel(s.endsOn)}`;
  const start = `${formatDayLabel(s.startsOn)} ${formatClock(s.startTime)}`;
  if (isOneDay) return s.endTime ? `${start} ~ ${formatClock(s.endTime)}` : start;
  return `${start} ~ ${formatDayLabel(s.endsOn)}${s.endTime ? ` ${formatClock(s.endTime)}` : ""}`;
};

const REPEAT_UNITS: { id: TRepeatUnit; label: string }[] = [
  { id: "day", label: "매일" },
  { id: "week", label: "매주" },
  { id: "month", label: "매월" },
  { id: "year", label: "매년" },
];

/** "매주 월, 수요일", "매월 24일"처럼 언제 반복하는지 쓴다. firstStartsOn은 첫 회차가 시작하는 날이다 */
export const repeatLabel = (repeat: IScheduleRepeat, firstStartsOn: string) => {
  const month = Number(firstStartsOn.slice(5, 7));
  const date = Number(firstStartsOn.slice(8));
  if (repeat.unit === "day") return "매일";
  if (repeat.unit === "week") return `매주 ${repeat.weekdays.map(weekday => WEEKDAY_LABELS[weekday]).join(", ")}요일`;
  return repeat.unit === "month" ? `매월 ${date}일` : `매년 ${month}월 ${date}일`;
};

/** 그달이나 그해에 없는 날에 반복하면 서버가 어느 날로 맞추는지 알려 준다. 맞출 일이 없으면 undefined다 */
const repeatClampNote = (repeat: IScheduleRepeat, firstStartsOn: string) => {
  const date = Number(firstStartsOn.slice(8));
  if (repeat.unit === "month" && date > 28) return `${date}일이 없는 달에는 그달 마지막 날에 반복해요.`;
  if (repeat.unit === "year" && firstStartsOn.slice(5) === "02-29") return "2월 29일이 없는 해에는 2월 28일에 반복해요.";
  return undefined;
};

// 반복이 끝나는 날을 처음 정할 때 채워 두는 날짜. 첫 회차에서 한 해 뒤다.
const DEFAULT_REPEAT_DAYS = 365;

// 서버의 timedRemindMinutes와 맞춘다. 종일 일정은 선택지 대신 그날 알릴 시각을 고른다.
const TIMED_REMIND_OPTIONS = [
  { minutes: 0, label: "정각에" },
  { minutes: 10, label: "10분 전" },
  { minutes: 30, label: "30분 전" },
  { minutes: 60, label: "1시간 전" },
  { minutes: 24 * 60, label: "하루 전" },
];

// 종일 일정 알림을 처음 켤 때의 시각. 0시로 두면 자는 동안 알림이 가고, 오늘 일정은 저장하자마자 지난 알림이 된다.
const ALL_DAY_REMIND_DEFAULT = -9 * 60;

/** 종일 일정의 remindMinutes(그날 0시보다 몇 분 먼저, 0 이하)와 "HH:MM"을 서로 바꾼다 */
const allDayClockOf = (remindMinutes: number) => {
  const minutes = -remindMinutes;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
};
const allDayRemindOf = (clock: string) => {
  const [h = 0, m = 0] = clock.split(":").map(Number);
  return -(h * 60 + m);
};

const remindLabel = (s: Pick<ISchedule, "startTime" | "remindMinutes">) => {
  if (s.remindMinutes === null) return undefined;
  if (!s.startTime) return `그날 ${formatClock(allDayClockOf(s.remindMinutes))}에 알림`;
  return `${TIMED_REMIND_OPTIONS.find(o => o.minutes === s.remindMinutes)?.label ?? `${s.remindMinutes}분 전`} 알림`;
};

const FIELD = "w-full rounded-xl border border-line bg-card px-4 outline-none placeholder:text-muted/70 focus:border-ink/40";

const TimeInput = ({ className, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) => (
  // DateInput과 같은 까닭으로 iOS 기본 모양을 끄고 줄 높이로 가운데에 둔다.
  <input
    type="time"
    // PC에서 시각을 적고 Enter를 누르면 나머지 칸을 채우기 전에 등록되지 않게 한다.
    onKeyDown={focusNextOnEnter}
    className={cx(FIELD, "block h-12 min-w-0 appearance-none text-left leading-[calc(3rem-2px)]", className)}
    {...props}
  />
);

const Select = ({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) => (
  <span className="relative block">
    <select className={cx(FIELD, "h-12 appearance-none pr-10", className)} {...props}>
      {children}
    </select>
    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rotate-90 text-muted">
      <ChevronIcon direction="right" />
    </span>
  </span>
);

const Label = ({ text, children }: { text: string; children: ReactNode }) => (
  <label className="flex flex-col gap-1">
    <span className="text-[0.8rem] text-muted">{text}</span>
    {children}
  </label>
);

// 반복하는 일정은 회차의 날짜가 아니라 첫 회차의 날짜로 고친다.
export const toScheduleInput = (s: ISchedule): IScheduleInput => ({
  title: s.title,
  startsOn: s.repeat?.startsOn ?? s.startsOn,
  endsOn: s.repeat?.endsOn ?? s.endsOn,
  startTime: s.startTime ?? "",
  endTime: s.endTime ?? "",
  places: s.places ?? [],
  memo: s.memo,
  together: s.together,
  remindMinutes: s.remindMinutes,
  repeat: s.repeat ? { unit: s.repeat.unit, weekdays: s.repeat.weekdays, until: s.repeat.until } : null,
});

const baseOf = (s: Pick<IScheduleInput, "startsOn" | "startTime">) => `${s.startsOn} ${s.startTime}`;

/** newDay에 시작하는 빈 일정. 함께하는 일정인지는 지난번에 고른 대로 둔다 */
export const emptySchedule = (newDay: string): IScheduleInput => ({
  title: "",
  startsOn: newDay,
  endsOn: newDay,
  startTime: "",
  endTime: "",
  places: [],
  memo: "",
  together: lastScheduleTogether(),
  remindMinutes: null,
  repeat: null,
});

/** 일정을 새로 만들거나 고치는 폼. 팝업과 새 일정 화면이 같이 쓴다 */
export const ScheduleForm = ({
  initial,
  ownerName,
  isDeleted = false,
  hasHeading = true,
  onSaved,
  onCancel,
  onDirtyChange,
}: {
  initial: IScheduleInput & { id?: string; updatedAt?: string };
  /** 상대가 등록한 일정이면 상대 이름. 내 일정이나 새 일정이면 비운다 */
  ownerName?: string;
  /** 고치는 동안 지워진 일정이면 true. 쓰던 내용은 새 일정으로 등록한다 */
  isDeleted?: boolean;
  /** 폼 위에 "새 일정" 제목을 그릴지. 화면 머리에 제목이 따로 있으면 끈다 */
  hasHeading?: boolean;
  onSaved: () => void;
  onCancel: () => void;
  /** 처음 값에서 바뀌었는지. 바뀌었으면 창이 바깥 탭으로 닫히지 않는다 */
  onDirtyChange?: (isDirty: boolean) => void;
}) => {
  const draftKey = scheduleDraftKey(initial.id);
  // 새 버전을 받거나 앱이 꺼져 화면을 새로 불러와도 쓰던 일정이 남게 초안을 둔다. 고치는 일정은 초안을 남긴 뒤 누가 고쳤으면 초안을 버린다.
  const [draft] = useState(() => parseScheduleDraft(pickDraft(draftKey, "", initial.updatedAt ? Date.parse(initial.updatedAt) : undefined)));
  const [isDraftNoteShown, setIsDraftNoteShown] = useState(draft !== undefined);
  const [form, setForm] = useState(draft?.form ?? initial);
  // 폼은 처음 연 값으로 고친다. 그 사이 목록을 다시 받아 initial이 바뀌어도 고치기 시작한 때의 값을 보내야 상대가 고친 것을 409로 알 수 있다.
  const baseUpdatedAtRef = useRef(initial.updatedAt);
  const isChangedByOther = Boolean(initial.id) && initial.updatedAt !== baseUpdatedAtRef.current;
  // 팝업은 지워진 것을 미리 알지 못해서, 저장하다 404를 받으면 그때 안다.
  const [isGoneOnSave, setIsGoneOnSave] = useState(false);
  const isGone = isDeleted || isGoneOnSave;
  // 장소 검색칸에 적어 두고 고르지 않은 글. 등록할 때 글로 적은 장소로 붙인다.
  const [pendingPlace, setPendingPlace] = useState("");
  // repeat는 객체라서 내용으로 견준다.
  const isDirty =
    pendingPlace.trim() !== "" || (Object.keys(form) as (keyof IScheduleInput)[]).some(key => JSON.stringify(form[key]) !== JSON.stringify(initial[key]));
  useEffect(() => onDirtyChange?.(isDirty), [isDirty, onDirtyChange]);
  const saveMutation = useSaveScheduleMutation();
  const showOnMapMutation = useShowSchedulePlaceOnMapMutation();
  const isSaving = saveMutation.isPending;
  // 저장이 409로 막힌 뒤에 일정이 지워지면, 다시 수정하라는 문구가 지워졌다는 안내와 어긋난다.
  const isStaleConflict = isGone && saveMutation.error instanceof ApiError && saveMutation.error.status === 409;
  const error = isStaleConflict ? undefined : (saveMutation.error ?? showOnMapMutation.error)?.message;
  const toast = useToast();
  // 시작 시각을 지웠다고 종일 일정이 되면 끝 시각과 알림이 숨은 채 남아 저장이 막혀서, 종일 여부는 따로 둔다.
  const [isAllDay, setIsAllDay] = useState(draft ? draft.isAllDay : !initial.startTime);
  // 처음부터 다시 쓸 때 장소 칸의 펼친 검색과 미리보기도 비우려고 새로 그린다.
  const [placesFieldKey, setPlacesFieldKey] = useState(0);
  const isSavedRef = useRef(false);
  useEffect(() => {
    if (isSavedRef.current) return;
    // 검색칸에 남은 글은 보이지 않는 채로 되살아나지 않게 글로 적은 장소로 넣어 남긴다.
    if (isDirty) saveDraft(draftKey, JSON.stringify({ form: { ...form, places: withPendingPlace(form.places, pendingPlace) }, isAllDay } satisfies IScheduleDraft));
    else clearDraft(draftKey);
  }, [draftKey, isDirty, form, isAllDay, pendingPlace]);
  // 등록하거나 버리면 폼이 내려가면서 초안을 지운다. 화면을 새로 불러올 때는 이 정리가 돌지 않아서 초안이 남는다.
  useEffect(() => () => clearDraft(draftKey), [draftKey]);
  const startOver = () => {
    setForm(initial);
    setIsAllDay(!initial.startTime);
    setPendingPlace("");
    setPlacesFieldKey(key => key + 1);
    setIsDraftNoteShown(false);
  };
  const set = (patch: Partial<IScheduleInput>) => setForm(current => ({ ...current, ...patch }));
  const isMineToRemind = form.together || ownerName === undefined;
  const isReminderMuted = useMe().data?.pushMuted?.includes("reminder") ?? false;
  const pushPermission = useAppInfo().info?.pushPermission;
  const setRepeat = (patch: Partial<IScheduleRepeat>) => form.repeat && set({ repeat: { ...form.repeat, ...patch } });
  const whenProblem = whenProblemOf(form, isAllDay);

  const save = () => {
    const id = isGone ? undefined : initial.id;
    const start = baseOf(initial);
    const remindAt = reminderAt(form.startsOn, isAllDay ? "" : form.startTime, form.remindMinutes);
    // 손대지 않은 지난 일정의 알림까지 매번 알리지 않게, 새 일정이거나 언제와 알림을 바꿨을 때만 본다.
    const isRemindTouched = !id || start !== baseOf(form) || initial.remindMinutes !== form.remindMinutes;
    // 반복하는 일정은 첫 회차의 알림이 지났어도 다음 회차부터 알림이 간다.
    const isRemindPast = !form.repeat && isRemindTouched && remindAt !== undefined && remindAt <= Date.now();
    saveMutation.mutate(
      { id, input: { ...form, places: withPendingPlace(form.places, pendingPlace) }, baseUpdatedAt: baseUpdatedAtRef.current },
      {
        onSuccess: saved => {
          haptic("success");
          isSavedRef.current = true;
          clearDraft(draftKey);
          // 휴대폰에서는 캘린더를 뒤에 쌓아 둔 채 등록해서, 다른 달에 등록하면 돌아가도 그 일정이 보이지 않는다.
          const day = dayAfterSave({ id, startsOn: initial.startsOn }, saved);
          if (day) focusCalendarDay(day);
          // 남의 일정을 고치다 바꾼 값이 내 기본값이 되지 않게 새로 등록할 때만 기억한다.
          if (!id) rememberScheduleTogether(form.together);
          const done = id ? "일정을 수정했어요" : "일정을 등록했어요";
          if (isRemindPast) toast(`${done}. 알림 시각이 이미 지나서 알림은 가지 않아요`, "warning");
          else toast(done);
          onSaved();
        },
        onError: reason => {
          haptic("error");
          if (!id || !(reason instanceof ApiError) || reason.status !== 404) return;
          setIsGoneOnSave(true);
          saveMutation.reset();
        },
      },
    );
  };

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={event => {
        event.preventDefault();
        save();
      }}
    >
      {hasHeading && <h2 className="text-[1.1rem] font-bold">{initial.id ? "일정 수정하기" : "새 일정"}</h2>}
      {initial.id && initial.repeat && <p className={cx("text-[0.8rem] break-keep text-muted", hasHeading && "-mt-2")}>반복하는 일정이라 모든 회차가 함께 바뀌어요.</p>}
      {isDraftNoteShown && (
        <div className="flex items-center gap-2 rounded-xl bg-paper/60 py-1 pr-1 pl-3 text-[0.85rem]">
          <span className="min-w-0 flex-1 break-keep text-muted">{initial.id ? "수정하던 내용을 불러왔어요." : "쓰던 일정을 불러왔어요."}</span>
          <Button size="sm" variant="ghost" onClick={startOver}>
            {initial.id ? "원래대로" : "새로 쓰기"}
          </Button>
        </div>
      )}
      <input
        autoFocus={!initial.id}
        value={form.title}
        maxLength={50}
        placeholder="무엇을 하나요?"
        enterKeyHint="next"
        onKeyDown={focusNextOnEnter}
        onChange={event => set({ title: event.target.value })}
        className={cx(FIELD, "h-12 font-bold")}
      />
      <Segmented
        options={[
          { id: "together", label: "함께하는 일정" },
          { id: "own", label: ownerName ? `${ownerName}의 일정` : "내 일정" },
        ]}
        value={form.together ? "together" : "own"}
        onChange={value => set({ together: value === "together" })}
      />
      <label className={cx("flex items-center gap-2 text-[0.9rem]", TAP_AREA_ROW)}>
        <input
          type="checkbox"
          checked={isAllDay}
          onChange={event => {
            setIsAllDay(event.target.checked);
            set({
              ...(event.target.checked ? { startTime: "", endTime: "" } : { startTime: "12:00", endTime: "13:00" }),
              // 종일과 시간 일정은 고를 수 있는 알림이 달라서, 켜 두었던 알림은 종일이면 그날 아침, 시간 일정이면 정각으로 맞춘다.
              remindMinutes: form.remindMinutes === null ? null : event.target.checked ? ALL_DAY_REMIND_DEFAULT : 0,
            });
          }}
          className="size-4 accent-ink"
        />
        하루 종일
      </label>
      <div className="grid grid-cols-2 gap-2">
        <Label text="시작">
          <DateInput value={form.startsOn} required onKeyDown={focusNextOnEnter} onChange={event => set(moveStartsOn(form, event.target.value))} />
        </Label>
        <Label text="끝">
          <DateInput value={form.endsOn} min={form.startsOn} onKeyDown={focusNextOnEnter} onChange={event => set({ endsOn: event.target.value })} />
        </Label>
        {!isAllDay && (
          <>
            <TimeInput value={form.startTime} required onChange={event => set(moveStartTime(form, event.target.value))} aria-label="시작 시각" />
            <TimeInput value={form.endTime} onChange={event => set({ endTime: event.target.value })} aria-label="끝나는 시각" />
          </>
        )}
        {whenProblem && (
          <p role="alert" className="col-span-2 text-[0.8rem] break-keep text-thread">
            {whenProblem}
          </p>
        )}
      </div>
      <label className={cx("flex items-center gap-2 text-[0.9rem]", TAP_AREA_ROW)}>
        <input
          type="checkbox"
          checked={form.repeat !== null}
          onChange={event => set({ repeat: event.target.checked ? { unit: "week", weekdays: weekdaysWith([], form.startsOn), until: null } : null })}
          className="size-4 accent-ink"
        />
        반복
      </label>
      {form.repeat && (
        // 칸을 들여 넣으면 반으로 나눈 날짜 칸에 연도가 다 안 들어가서, 위의 시작과 끝 칸과 같은 폭으로 둔다.
        <div className="flex flex-col gap-2.5">
          {/* Segmented는 선택지마다 최소 폭이 있어서 넷을 넣으면 팝업 밖으로 밀려난다. 폭을 넷으로 똑같이 나눈다. */}
          <div role="group" aria-label="반복 주기" className="grid grid-cols-4 rounded-full border border-line bg-paper p-0.5">
            {REPEAT_UNITS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === form.repeat!.unit}
                onClick={() => setRepeat({ unit: id, weekdays: id === "week" ? weekdaysWith([], form.startsOn) : [] })}
                className={cx(
                  "h-8 rounded-full text-[0.9rem] transition-colors",
                  TAP_AREA_Y,
                  id === form.repeat!.unit ? "bg-ink text-paper" : "text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          {form.repeat.unit === "week" && (
            <div role="group" aria-label="반복할 요일" className="grid grid-cols-7 gap-1">
              {WEEKDAY_LABELS.map((label, weekday) => {
                const isOn = form.repeat!.weekdays.includes(weekday);
                // 첫 회차가 시작하는 날의 요일은 뺄 수 없다.
                const isStart = Boolean(form.startsOn) && weekday === weekdayOf(form.startsOn);
                return (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={isOn}
                    aria-label={`${label}요일`}
                    disabled={isStart}
                    onClick={() =>
                      setRepeat({ weekdays: weekdaysWith(isOn ? form.repeat!.weekdays.filter(each => each !== weekday) : [...form.repeat!.weekdays, weekday], form.startsOn) })
                    }
                    className={cx(
                      "h-9 rounded-full border text-[0.9rem] transition-colors disabled:cursor-default",
                      TAP_AREA_Y,
                      isOn ? "border-ink bg-ink text-paper" : "border-line bg-card text-muted hover:text-ink",
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}
          {form.startsOn && (
            <p className="text-[0.8rem] break-keep text-muted">
              {repeatLabel(form.repeat, form.startsOn)}마다 반복해요. {repeatClampNote(form.repeat, form.startsOn)}
            </p>
          )}
          <Label text="반복 끝">
            <span className={cx("grid gap-2", form.repeat.until !== null && "grid-cols-2")}>
              <Select
                value={form.repeat.until === null ? "" : "until"}
                onChange={event => setRepeat({ until: event.target.value === "" ? null : addDays(form.startsOn, DEFAULT_REPEAT_DAYS) })}
              >
                <option value="">계속 반복</option>
                <option value="until">날짜 정하기</option>
              </Select>
              {form.repeat.until !== null && (
                <DateInput
                  value={form.repeat.until}
                  min={form.startsOn}
                  required
                  aria-label="반복이 끝나는 날"
                  onKeyDown={focusNextOnEnter}
                  onChange={event => setRepeat({ until: event.target.value })}
                />
              )}
            </span>
          </Label>
        </div>
      )}
      <Label text="알림">
        <span className={cx("grid gap-2", isAllDay && form.remindMinutes !== null && "grid-cols-2")}>
          <Select
            // 종일 일정은 켜고 끄기만 고르고, 시각은 옆 칸에서 정한다.
            value={form.remindMinutes === null ? "" : isAllDay ? "day" : form.remindMinutes}
            onChange={event =>
              set({
                remindMinutes: event.target.value === "" ? null : event.target.value === "day" ? ALL_DAY_REMIND_DEFAULT : Number(event.target.value),
              })
            }
          >
            <option value="">알리지 않음</option>
            {isAllDay ? (
              <option value="day">그날 알림</option>
            ) : (
              TIMED_REMIND_OPTIONS.map(o => (
                <option key={o.minutes} value={o.minutes}>
                  {o.label}
                </option>
              ))
            )}
          </Select>
          {isAllDay && form.remindMinutes !== null && (
            <TimeInput
              value={allDayClockOf(form.remindMinutes)}
              required
              aria-label="알림 시각"
              onChange={event => event.target.value && set({ remindMinutes: allDayRemindOf(event.target.value) })}
            />
          )}
        </span>
      </Label>
      {form.remindMinutes !== null && (
        <p className="-mt-1.5 text-[0.8rem] break-keep text-muted">
          {form.together ? "두 사람 모두" : `${ownerName ?? "나"}만`} 받아요.
          {!IS_NATIVE_SHELL && " 알림은 iOS 앱에서 알림을 켠 기기로만 가요."}
        </p>
      )}
      {form.remindMinutes !== null && isMineToRemind && (isReminderMuted || pushPermission === "denied") && (
        <p className="-mt-1.5 text-[0.8rem] break-keep text-thread">
          {isReminderMuted
            ? "설정의 알림에서 일정 알림을 꺼 둬서 나는 이 알림을 받지 않아요."
            : "이 기기의 알림이 꺼져 있어서 이 기기로는 알림이 오지 않아요."}
          {!isReminderMuted && (
            <button
              type="button"
              onClick={() => void nativeApp.openSettings("notifications")}
              className={cx("ml-1 font-bold underline underline-offset-2", TAP_AREA_Y)}
            >
              기기 알림 설정 열기
            </button>
          )}
        </p>
      )}
      <SchedulePlacesField
        key={placesFieldKey}
        places={form.places}
        onChange={places => set({ places })}
        onPendingChange={setPendingPlace}
        onReplant={{
          pendingId: showOnMapMutation.isPending ? showOnMapMutation.variables : undefined,
          run: (placeId, onDone) =>
            showOnMapMutation.mutate(placeId, {
              onSuccess: () => {
                toast("지도에 다시 꽂았어요");
                onDone();
              },
              onError: () => haptic("error"),
            }),
        }}
      />
      <textarea
        value={form.memo}
        maxLength={1000}
        rows={3}
        placeholder="메모"
        onChange={event => set({ memo: event.target.value })}
        className={cx(FIELD, "resize-none py-2.5 leading-relaxed")}
      />
      {(isGone || isChangedByOther) && (
        <p role="status" className="rounded-xl bg-thread/10 px-3 py-2 text-[0.85rem] break-keep text-thread">
          {isGone
            ? "그 사이 이 일정이 지워졌어요. 쓰던 내용은 새 일정으로 등록할 수 있어요."
            : "상대가 방금 이 일정을 수정했어요. 취소하면 바뀐 내용을 볼 수 있어요."}
        </p>
      )}
      {error && <p className="text-[0.85rem] text-thread">{error}</p>}
      <div className="flex justify-end gap-1">
        <Button variant="ghost" onClick={onCancel}>
          취소
        </Button>
        <Button type="submit" variant="primary" disabled={isSaving || !form.title.trim() || !form.startsOn || (!isAllDay && !form.startTime) || whenProblem !== undefined}>
          {isSaving ? "저장하는 중" : isGone ? "새 일정으로 등록" : initial.id ? "수정하기" : "등록"}
        </Button>
      </div>
    </form>
  );
};

const ScheduleView = ({
  schedule,
  author,
  togetherColor,
  onEdit,
  onClose,
}: {
  schedule: ISchedule;
  author: { name: string; color: string };
  /** 함께하는 일정의 글자색. 두 사람 색을 이은 그라디언트다 */
  togetherColor: string;
  onEdit: () => void;
  onClose: () => void;
}) => {
  const [isConfirming, setIsConfirming] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [error, setError] = useState<string>();
  const toast = useToast();
  const remove = useDeleteScheduleMutation();
  const isBusy = isDownloading || remove.isPending;
  const fail = (reason: unknown) => {
    haptic("error");
    setError(errorText(reason));
  };
  const download = () => {
    setIsDownloading(true);
    setError(undefined);
    downloadICS(schedule.id)
      .catch(fail)
      .finally(() => setIsDownloading(false));
  };

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="text-[0.9rem] break-keep">{formatWhen(schedule)}</p>
        {schedule.repeat && (
          <p className="mt-0.5 text-[0.8rem] break-keep text-muted">
            {repeatLabel(schedule.repeat, schedule.repeat.startsOn)} 반복
            {schedule.repeat.until && ` · ${formatDayLabel(schedule.repeat.until)}까지`}
          </p>
        )}
        {remindLabel(schedule) && <p className="mt-0.5 text-[0.8rem] text-muted">{remindLabel(schedule)}</p>}
      </div>
      {/* 장소 주소와 메모의 예약 번호 같은 것을 길게 눌러 복사할 수 있게 글자 선택을 켠다. */}
      {(schedule.places ?? []).length > 0 ? (
        <div className="flex gap-1.5 text-[0.9rem]">
          <span className="shrink-0 text-muted">장소</span>
          <ol className="flex min-w-0 flex-col gap-1">
            {(schedule.places ?? []).map((place, index) => {
              const address = place.address && place.address !== place.label && <span className="block text-[0.8rem] text-muted">{place.address}</span>;
              // 지도에 좌표가 있는 장소는 눌러서 지도의 그 자리로 간다. 버튼이라 글자 선택은 좌표 없는 장소에만 켠다.
              return place.id && place.lat !== null && place.lng !== null ? (
                <li key={place.id} className="break-keep">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      navigate(`/settings/map?place=${place.id}`);
                    }}
                    className="flex w-full items-center gap-1 text-left active:opacity-60"
                  >
                    <span className="min-w-0 flex-1">
                      {place.label}
                      {address}
                    </span>
                    <span className="sr-only">지도에서 보기</span>
                    <span aria-hidden className="shrink-0 text-muted [&_svg]:size-4">
                      <ChevronIcon direction="right" />
                    </span>
                  </button>
                </li>
              ) : (
                <li key={place.id ?? index} className="break-keep select-text">
                  {place.label}
                  {address}
                </li>
              );
            })}
          </ol>
        </div>
      ) : (
        schedule.location && (
          <p className="text-[0.9rem] break-keep">
            <span className="mr-1.5 text-muted">장소</span>
            <span className="select-text">{schedule.location}</span>
          </p>
        )
      )}
      {schedule.memo && (
        <p className="rounded-2xl bg-paper/60 px-3.5 py-2.5 text-[0.9rem] leading-relaxed break-keep whitespace-pre-wrap select-text">{schedule.memo}</p>
      )}
      {schedule.together ? (
        <p className="text-[0.8rem]">
          <span className="bg-clip-text font-bold text-transparent" style={{ backgroundImage: togetherColor }}>
            함께하는 일정
          </span>
          <span className="text-muted"> · {josa(author.name, "이", "가")} 등록</span>
        </p>
      ) : (
        <p className="text-[0.8rem]" style={{ color: inkOf(author.color) }}>
          {author.name}의 일정
        </p>
      )}
      {error && <p className="text-[0.85rem] text-thread">{error}</p>}
      {isConfirming ? (
        <div className="flex items-center justify-end gap-1">
          <span className="mr-auto text-[0.9rem] break-keep">{schedule.repeat ? "반복하는 모든 회차를 지울까요?" : "이 일정을 지울까요?"}</span>
          <Button variant="ghost" onClick={() => setIsConfirming(false)}>
            취소
          </Button>
          <Button
            variant="primary"
            disabled={isBusy}
            className="bg-thread hover:bg-thread/85 disabled:bg-thread/40"
            onClick={() => {
              setError(undefined);
              remove.mutate(schedule.id, {
                onSuccess: result => {
                  toast(result === "gone" ? "이미 지운 일정이에요" : "일정을 지웠어요");
                  onClose();
                },
                onError: fail,
              });
            }}
          >
            {isBusy ? "지우는 중" : "지우기"}
          </Button>
        </div>
      ) : (
        <div className="flex items-center justify-end gap-1">
          <Button variant="ghost" className="mr-auto" disabled={isBusy} onClick={download}>
            내 캘린더에 추가
          </Button>
          <Button variant="ghost" onClick={() => setIsConfirming(true)}>
            지우기
          </Button>
          <Button onClick={onEdit}>수정하기</Button>
        </div>
      )}
    </div>
  );
};

/** 일정 하나를 보거나, 고치거나, 새로 만든다. schedule이 없으면 newDay에 새 일정을 만든다 */
export const ScheduleDialog = ({
  schedule,
  newDay,
  viewerId,
  togetherColor,
  authorOf,
  onEditInPage,
  onClose,
}: {
  schedule?: ISchedule;
  newDay?: string;
  viewerId: string;
  togetherColor: string;
  authorOf: (userId: string) => { name: string; color: string };
  /** 주면 고치기를 눌렀을 때 팝업 안에서 폼으로 바꾸지 않고 이 함수에 넘긴다 */
  onEditInPage?: (schedule: ISchedule) => void;
  onClose: () => void;
}) => {
  const [isEditing, setIsEditing] = useState(!schedule);
  const [isDirty, setIsDirty] = useState(false);
  const isOwn = !schedule || schedule.authorId === viewerId;
  // 휴대폰의 일정 폼 화면처럼 쓰던 내용이 있으면 취소할 때 버릴지 묻는다.
  const [discardTo, setDiscardTo] = useState<() => void>();
  const askDiscard = (leave: () => void) => (isEditing && isDirty ? setDiscardTo(() => leave) : leave());
  return (
    <>
      <Modal
        label={schedule ? schedule.title : "새 일정"}
        // 보기 화면에만 닫기 버튼을 둔다. 고치는 화면은 취소 버튼으로 닫는다.
        title={schedule && !isEditing ? <span className="select-text">{schedule.title}</span> : undefined}
        onClose={onClose}
        isDirty={isEditing && isDirty}
      >
        {schedule && !isEditing ? (
          <ScheduleView
            schedule={schedule}
            author={authorOf(schedule.authorId)}
            togetherColor={togetherColor}
            onEdit={() => (onEditInPage ? onEditInPage(schedule) : setIsEditing(true))}
            onClose={onClose}
          />
        ) : (
          <ScheduleForm
            initial={schedule ? { ...toScheduleInput(schedule), id: schedule.id, updatedAt: schedule.updatedAt } : emptySchedule(newDay ?? "")}
            ownerName={isOwn ? undefined : authorOf(schedule.authorId).name}
            onSaved={onClose}
            onCancel={() =>
              askDiscard(
                schedule
                  ? () => {
                      setIsDirty(false);
                      setIsEditing(false);
                    }
                  : onClose,
              )
            }
            onDirtyChange={setIsDirty}
          />
        )}
      </Modal>
      {discardTo && (
        <ConfirmDialog
          title="쓰던 내용을 버릴까요?"
          description="취소하면 쓰던 내용이 사라져요."
          confirmLabel="버리기"
          onConfirm={discardTo}
          onClose={() => setDiscardTo(undefined)}
        />
      )}
    </>
  );
};
