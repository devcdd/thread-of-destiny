import { useEffect, useRef, useState, type ComponentProps } from "react";
import { ApiError } from "@/shared/api/client";
import { type ISchedule, type IScheduleInput, type IScheduleRepeat, type TRepeatUnit, type TScheduleOwner } from "@/features/calendar/api";
import { ourCalendarGroup, ourCalendarId, ownerOfCalendarId } from "@/features/calendar/calendarPick";
import { inkOf } from "@/shared/lib/colors";
import { formatDDay } from "@/shared/lib/dday";
import { formatClock, formatDayLabel, isAwayFromKorea, koreanClock, koreanToday, reminderAt, WEEKDAY_LABELS, weekdayOf, weekdaysFrom } from "@/shared/lib/dates";
import {
  ALL_DAY_REMIND_DEFAULT,
  allDayRemindMinutes,
  allDayRemindOf,
  canStopRepeat,
  dayAfterSave,
  defaultClocksOf,
  defaultRemindOf,
  defaultUntilOf,
  moveStartsOn,
  moveStartTime,
  parseScheduleDraft,
  MOVED_DRAFT_KEY,
  scheduleDraftKey,
  stoppedToday,
  toScheduleInput,
  weekdaysWith,
  whenProblemOf,
  withPendingPlace,
  type IScheduleDraft,
} from "@/features/calendar/scheduleForm";
import { mergeSchedule, type TMergeField, type TMergePicks } from "@/features/calendar/scheduleMerge";
import { clockLabel, lostStartsOf } from "@/features/calendar/scheduleTime";
import { phoneEventPatch, toEventUrl, toNativeWhen, type IPhoneEvent } from "@/features/calendar/phoneEvents";
import { useEditedSchedule, useWritablePhoneCalendars } from "@/features/calendar/queries";
import { clearDraft, pickDraft, saveDraft } from "@/shared/lib/drafts";
import { focusCalendarDay } from "@/features/calendar/viewedDay";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { useDeleteScheduleMutation, useSavePhoneEventMutation, useSaveScheduleMutation, useShowSchedulePlaceOnMapMutation } from "@/features/calendar/mutations";
import { lastScheduleCalendar, lastScheduleTogether, rememberScheduleCalendar, rememberScheduleTogether, usePhoneCalendarPicks } from "@/shared/lib/settings";
import { IS_NATIVE_SHELL } from "@/shared/lib/shell";
import { useWeekStart } from "@/shared/lib/weekStart";
import { useToast } from "@/shared/ui/Toast";
import { AddFieldChips, FIELD, FORM_STACK, FormCard, FormField, FormRow, KoreanTimeNote, SelectRow } from "@/shared/ui/form";
import { Toggle } from "@/shared/ui/Toggle";
import { Button, ChevronIcon, cx, DateInput, Modal, Segmented, TAP_AREA_Y, TimeInput } from "@/shared/ui/ui";
import { CalendarSelect } from "./CalendarSelect";
import { ScheduleMergeDialog } from "./ScheduleMergeDialog";
import { SchedulePlacesField } from "./SchedulePlacesField";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { DOWNLOAD_NOTE, downloadICS } from "@/features/calendar/download";
import { errorText } from "@/shared/lib/errorText";
import { focusNextOnEnter } from "@/shared/lib/keyboard";
import { nativeApp } from "@/shared/lib/nativeApp";
import { useAppInfo } from "@/shared/hooks/useAppInfo";
import { useMe } from "@/features/account/queries";
import { navigate } from "@/app/router";
import { PlayBookIcon } from "@/features/plays/components/PlayBookIcon";
import { numberPlays, sortPlays } from "@/features/plays/plays";
import { usePlays } from "@/features/plays/queries";
import { LinkedNote } from "@/shared/ui/LinkedNote";

/** "12월 24일 (목) 오후 7:00 ~ 9:30"처럼 언제인지 한 줄로 쓴다 */
export const formatWhen = (s: Pick<ISchedule, "startsOn" | "endsOn" | "startTime" | "endTime">) => {
  if (s.startsOn === s.endsOn) return `${formatDayLabel(s.startsOn)} ${clockLabel(s)}`;
  if (!s.startTime) return `${formatDayLabel(s.startsOn)} ~ ${formatDayLabel(s.endsOn)}`;
  return `${formatDayLabel(s.startsOn)} ${formatClock(s.startTime)} ~ ${formatDayLabel(s.endsOn)}${s.endTime ? ` ${formatClock(s.endTime)}` : ""}`;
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

/** 저장하면 사라지는 회차가 있을 때 묻는 말 */
const lossPromptOf = (lost: string[], form: IScheduleInput, today: string) => {
  const start = formatDayLabel(form.startsOn);
  const reason = !form.repeat
    ? `반복을 빼면 ${start} 하나만 남고, 나머지는 되돌릴 수 없어요.`
    : lost.every(day => day < form.startsOn)
      ? `첫 회차가 ${start}로 바뀌면서 그 앞의 회차가 없어지고, 되돌릴 수 없어요.`
      : "바꾼 반복에 들지 않는 지난 회차가 없어지고, 되돌릴 수 없어요.";
  const way = "지난 회차를 남기려면 지우기에서 '오늘부터 그만하기'를 고르고, 바뀐 일정은 새로 등록해 주세요.";
  return {
    title: `회차 ${lost.length}개가 사라져요. 그래도 수정할까요?`,
    description: lost.some(day => day < today) ? `${reason} ${way}` : reason,
  };
};

// 서버의 timedRemindMinutes와 맞춘다. 종일 일정은 선택지 대신 그날이나 하루 전의 시각을 고른다.
const TIMED_REMIND_OPTIONS = [
  { minutes: 0, label: "정각에" },
  { minutes: 10, label: "10분 전" },
  { minutes: 30, label: "30분 전" },
  { minutes: 60, label: "1시간 전" },
  { minutes: 24 * 60, label: "하루 전" },
];

const allDayRemindDayLabel = (isDayBefore: boolean) => (isDayBefore ? "하루 전" : "그날");

const remindLabel = (s: Pick<ISchedule, "startTime" | "remindMinutes">) => {
  if (s.remindMinutes === null) return undefined;
  if (!s.startTime) {
    const { isDayBefore, clock } = allDayRemindOf(s.remindMinutes);
    return `${allDayRemindDayLabel(isDayBefore)} ${formatClock(clock)}에 알림`;
  }
  return `${TIMED_REMIND_OPTIONS.find(o => o.minutes === s.remindMinutes)?.label ?? `${s.remindMinutes}분 전`} 알림`;
};

const startOf = (s: Pick<IScheduleInput, "startsOn" | "startTime">) => `${s.startsOn} ${s.startTime}`;

const MERGE_LABELS: Record<TMergeField, string> = {
  title: "이름",
  owner: "누구 일정인지",
  when: "날짜와 시각",
  repeat: "반복",
  remind: "알림",
  places: "장소",
  play: "놀도감",
  memo: "메모",
};

/** 서로 다르게 고친 칸에 무엇이 적혀 있는지 */
const mergeValueOf = (field: TMergeField, s: IScheduleInput, ownerLabel: string, playTitleOf: (id: string) => string | undefined) => {
  if (field === "title") return s.title || "이름 없음";
  if (field === "owner") return ownerLabel;
  if (field === "when") return formatWhen({ ...s, startTime: s.startTime || null, endTime: s.endTime || null });
  if (field === "repeat") return s.repeat ? `${repeatLabel(s.repeat, s.startsOn)}${s.repeat.until ? `, ${formatDayLabel(s.repeat.until)}까지` : ""}` : "반복 없음";
  if (field === "remind") return remindLabel({ startTime: s.startTime || null, remindMinutes: s.remindMinutes }) ?? "알림 없음";
  if (field === "places") return s.places.map(({ label }) => label).join(", ") || "장소 없음";
  if (field === "play") return s.playId ? (playTitleOf(s.playId) ?? "지워진 작품") : "놀도감 없음";
  return s.memo || "메모 없음";
};

type TExtraField = "repeat" | "remind" | "places" | "url" | "play" | "memo";

// 펼쳤을 때 보이는 순서와 같게 둔다.
const EXTRA_FIELDS: { id: TExtraField; label: string }[] = [
  { id: "repeat", label: "반복" },
  { id: "remind", label: "알림" },
  { id: "places", label: "장소" },
  { id: "url", label: "URL" },
  { id: "play", label: "놀도감" },
  { id: "memo", label: "메모" },
];


/** newDay에 시작해 endsOn에 끝나는 빈 일정. endsOn이 없으면 하루짜리다. 함께하는 일정인지는 지난번에 고른 대로 두고, 상대의 일정으로는 시작하지 않는다 */
export const emptySchedule = (userId: string, newDay: string, endsOn = newDay): IScheduleInput => ({
  title: "",
  startsOn: newDay,
  endsOn,
  startTime: "",
  endTime: "",
  places: [],
  memo: "",
  together: lastScheduleTogether(userId),
  remindMinutes: null,
  repeat: null,
  playId: "",
});

/** 일정을 새로 만들거나 고치는 폼. 팝업과 새 일정 화면이 같이 쓴다 */
export const ScheduleForm = ({
  initial,
  openedOn,
  isDeleted = false,
  isMoved = false,
  isOursOnly = false,
  phoneEvent,
  onSaved,
  onCancel,
  onDirtyChange,
}: {
  initial: IScheduleInput & { id?: string; updatedAt?: string };
  /** 반복하는 일정을 고칠 때 지금 연 회차가 시작하는 날. initial에는 첫 회차의 날짜가 들어 있다 */
  openedOn?: string;
  /** 고치는 동안 지워진 일정이면 true. 쓰던 내용은 새 일정으로 등록한다 */
  isDeleted?: boolean;
  /** 휴대폰 캘린더에서 옮기는 새 일정이면 true */
  isMoved?: boolean;
  /** 우리 일정으로만 등록하는 자리면 true. 어느 캘린더에 넣을지 묻지 않는다 */
  isOursOnly?: boolean;
  /** 휴대폰 캘린더의 일정을 고치는 것이면 그 일정 */
  phoneEvent?: IPhoneEvent;
  onSaved: () => void;
  onCancel: () => void;
  /** 처음 값에서 바뀌었는지. 바뀌었으면 창이 바깥 탭으로 닫히지 않는다 */
  onDirtyChange?: (isDirty: boolean) => void;
}) => {
  const draftKey = isMoved ? MOVED_DRAFT_KEY : scheduleDraftKey(initial.id);
  // 새 버전을 받거나 앱이 꺼져 화면을 새로 불러와도 쓰던 일정이 남게 초안을 둔다.
  const [draft] = useState(() => {
    if (phoneEvent) return undefined;
    const kept = parseScheduleDraft(pickDraft(draftKey));
    if (!initial.updatedAt || kept?.base) return kept;
    // 고치기 시작한 때의 값이 없는 예전 초안은 그 뒤에 바뀐 칸을 가릴 수 없어서, 초안을 남긴 뒤 누가 고쳤으면 버린다.
    return parseScheduleDraft(pickDraft(draftKey, "", Date.parse(initial.updatedAt)));
  });
  const [isDraftNoteShown, setIsDraftNoteShown] = useState(draft !== undefined);
  // 고치기 시작한 때의 값. 그 사이 상대가 고쳐 initial이 바뀌어도 이 값의 updatedAt을 보내야 서버가 덮어쓰지 않게 막고, 내가 손댄 칸도 이 값과 견줘서 가린다.
  const [base, setBase] = useState(draft?.base ?? initial);
  const [form, setForm] = useState<IScheduleInput>(draft?.form ?? initial);
  const { data: me } = useMe();
  const userId = me?.user.id ?? "";
  const [phoneCalendarIds] = usePhoneCalendarPicks(userId);
  const phoneCalendars = useWritablePhoneCalendars(phoneCalendarIds);
  const canPickCalendar = !initial.id && !isMoved && !isOursOnly && !phoneEvent && phoneCalendars.length > 0;
  // 쓰던 초안은 우리 일정이라 운명의 실 캘린더로 연다.
  const [pickedCalendar, setPickedCalendar] = useState(() => (draft ? "" : lastScheduleCalendar(userId)));
  /** 저장할 휴대폰 캘린더. 우리 일정이면 undefined다 */
  const phoneCalendar = canPickCalendar ? phoneCalendars.find(({ id }) => id === pickedCalendar) : undefined;
  const isForPhone = Boolean(phoneEvent ?? phoneCalendar);
  const weekStart = useWeekStart();
  // 폰 일정의 장소는 서버에서 찾지 않고 글로만 적는다.
  const [phonePlace, setPhonePlace] = useState(phoneEvent?.location ?? "");
  const [phoneUrl, setPhoneUrl] = useState(phoneEvent?.url ?? "");
  const [isUrlOpen, setIsUrlOpen] = useState(phoneUrl !== "");
  const [phoneSpan, setPhoneSpan] = useState<"this" | "future">("this");
  const savePhoneMutation = useSavePhoneEventMutation();
  const saveMutation = useSaveScheduleMutation();
  // 저장을 마치면 폼이 내려가기 전에 내가 고친 값을 다시 받아서, 그것을 상대가 고친 것으로 보지 않게 한다.
  const isChangedByOther = Boolean(initial.id) && !saveMutation.isSuccess && initial.updatedAt !== base.updatedAt;
  // 지워진 것을 아직 받지 못한 채 저장하면 서버가 404로 알려 준다.
  const [isGoneOnSave, setIsGoneOnSave] = useState(false);
  const isGone = isDeleted || isGoneOnSave;
  // 장소 검색칸에 적어 두고 고르지 않은 글. 등록할 때 글로 적은 장소로 붙인다.
  const [pendingPlace, setPendingPlace] = useState("");
  // repeat는 객체라서 내용으로 견준다.
  const isDirty =
    pendingPlace.trim() !== "" || phonePlace !== (phoneEvent?.location ?? "") || phoneUrl !== (phoneEvent?.url ?? "") || (Object.keys(form) as (keyof IScheduleInput)[]).some(key => JSON.stringify(form[key]) !== JSON.stringify(base[key]));
  useEffect(() => onDirtyChange?.(isDirty), [isDirty, onDirtyChange]);
  const showOnMapMutation = useShowSchedulePlaceOnMapMutation();
  const isSaving = saveMutation.isPending || savePhoneMutation.isPending;
  // 저장이 409로 막힌 뒤에 바뀌거나 지워진 일정을 받으면 아래 안내가 할 일을 알려 줘서, 다시 수정하라는 문구를 겹쳐 쓰지 않는다.
  const isStaleConflict = (isGone || isChangedByOther) && saveMutation.error instanceof ApiError && saveMutation.error.status === 409;
  const error = isStaleConflict ? undefined : savePhoneMutation.error ? "폰 캘린더에 저장하지 못했어요. 다시 시도해 주세요." : (saveMutation.error ?? showOnMapMutation.error)?.message;
  const toast = useToast();
  // 시작 시각을 지웠다고 종일 일정이 되면 끝 시각과 알림이 숨은 채 남아 저장이 막혀서, 종일 여부는 따로 둔다.
  const [isAllDay, setIsAllDay] = useState(draft ? draft.isAllDay : !initial.startTime);
  // 시작 시각을 늦게 옮겨 끝 시각이 비워졌을 때의 일정 길이
  const [lostMinutes, setLostMinutes] = useState<number>();
  // 처음부터 다시 쓸 때 장소 칸의 펼친 검색과 미리보기도 비우려고 새로 그린다.
  const [placesFieldKey, setPlacesFieldKey] = useState(0);
  const [isSearchingPlace, setIsSearchingPlace] = useState(false);
  // 적던 메모를 다 지웠다고 칸이 사라지지 않게, 한 번 펼치면 펼친 채로 둔다.
  const [isMemoOpen, setIsMemoOpen] = useState(form.memo !== "");
  const [isPlayOpen, setIsPlayOpen] = useState(false);
  const plays = usePlays().data?.items;
  const playOf = (id: string | undefined) => plays?.find(play => play.id === id);
  const [touchedField, setTouchedField] = useState<TExtraField>();
  const isSavedRef = useRef(false);
  useEffect(() => {
    if (isSavedRef.current) return;
    // 폰 일정의 내용은 기기 저장소에 남기지 않는다.
    if (phoneEvent) return;
    // 검색칸에 남은 글은 보이지 않는 채로 되살아나지 않게 글로 적은 장소로 넣어 남긴다.
    if (!isDirty || isForPhone) clearDraft(draftKey);
    else {
      const kept: IScheduleDraft = { form: { ...form, places: withPendingPlace(form.places, pendingPlace) }, isAllDay, ...(base.updatedAt && { base }) };
      saveDraft(draftKey, JSON.stringify(kept));
    }
  }, [draftKey, isDirty, isForPhone, phoneEvent, form, isAllDay, pendingPlace, base]);
  // 등록하거나 버리면 폼이 내려가면서 초안을 지운다. 화면을 새로 불러올 때는 이 정리가 돌지 않아서 초안이 남는다.
  useEffect(() => (phoneEvent ? undefined : () => clearDraft(draftKey)), [draftKey, phoneEvent]);
  /** 폼의 내용을 바꾸고, 지금 저장된 값을 고치기 시작한 값으로 삼는다 */
  const load = (next: IScheduleInput, isAllDayNext: boolean) => {
    setBase(initial);
    setForm(next);
    setIsAllDay(isAllDayNext);
    setLostMinutes(undefined);
    if (next.memo) setIsMemoOpen(true);
  };
  // 아직 손댄 것이 없으면 잃을 것도 없어서 묻지 않고 바뀐 내용으로 바꾼다.
  if (isChangedByOther && !isDirty && !isGone) load(initial, !initial.startTime);
  const startOver = () => {
    load(initial, !initial.startTime);
    setPendingPlace("");
    setPlacesFieldKey(key => key + 1);
    setIsSearchingPlace(false);
    setIsMemoOpen(initial.memo !== "");
    setIsPlayOpen(false);
    setTouchedField(undefined);
    setIsDraftNoteShown(false);
  };
  const set = (patch: Partial<IScheduleInput>) => setForm(current => ({ ...current, ...patch }));
  const today = me?.today ?? koreanToday();
  const partnerName = me?.partner?.nickname ?? "상대";
  // 새 일정은 ownerId를 비워 두면 내 일정이고, 고치던 예전 초안에 ownerId가 없으면 원래 주인의 일정이다.
  const ownerOf = (s: IScheduleInput): TScheduleOwner => (s.together ? "together" : me?.partner && (s.ownerId ?? initial.ownerId) === me.partner.id ? "partner" : "mine");
  const owner = ownerOf(form);
  const ownerLabels: Record<TScheduleOwner, string> = { together: "함께하는 일정", mine: "내 일정", partner: `${partnerName}의 일정` };
  const pickOwner = (next: TScheduleOwner) =>
    set({
      together: next === "together",
      // 처음 고른 쪽으로 되돌리면 바뀐 것이 없어야 해서, 새 일정을 내 일정으로 고르면 비워 두고 함께하는 일정은 처음 주인을 그대로 둔다.
      ownerId: next === "partner" ? me?.partner?.id : next === "mine" && initial.id ? me?.user.id : base.ownerId,
    });
  const isReminderMuted = me?.pushMuted?.includes("reminder") ?? false;
  const isPartnerMuted = owner !== "mine" && (me?.partnerReminderMuted ?? false);
  const appInfo = useAppInfo().info;
  const pushPermission = appInfo?.pushPermission;
  // 손대지 않은 URL은 다른 앱이 넣은 꼴 그대로 둬서 따지지 않는다.
  const isUrlWrong = isForPhone && phoneUrl.trim() !== (phoneEvent?.url ?? "") && toEventUrl(phoneUrl) === undefined;
  /** 지금 고른 캘린더의 일정에 적을 수 있는 칸인지. 예전 앱은 폰 일정의 메모를 읽지 못하고 URL은 저장하지도 못한다 */
  const canUseField = (id: TExtraField) => {
    if (!isForPhone) return id !== "url";
    if (id === "memo") return !phoneEvent || phoneEvent.memo !== undefined;
    if (id === "url") return phoneEvent ? phoneEvent.url !== undefined : (appInfo?.capabilities.includes("calendarDetails") ?? false);
    return id === "places";
  };
  const setRepeat = (patch: Partial<IScheduleRepeat>) => form.repeat && set({ repeat: { ...form.repeat, ...patch } });
  const whenProblem = whenProblemOf(form, isAllDay);
  const allDayRemind = allDayRemindOf(form.remindMinutes ?? ALL_DAY_REMIND_DEFAULT);
  const isFieldOpen: Record<TExtraField, boolean> = {
    repeat: form.repeat !== null,
    remind: form.remindMinutes !== null,
    places: (isForPhone ? phonePlace !== "" : form.places.length > 0) || isSearchingPlace,
    url: isUrlOpen,
    play: Boolean(form.playId) || isPlayOpen,
    memo: isMemoOpen,
  };
  const openField = (id: TExtraField) => {
    setTouchedField(id);
    if (id === "repeat") set({ repeat: { unit: "week", weekdays: weekdaysWith([], form.startsOn), until: null } });
    if (id === "remind") set({ remindMinutes: defaultRemindOf(form, isAllDay) });
    if (id === "places") setIsSearchingPlace(true);
    if (id === "url") setIsUrlOpen(true);
    if (id === "play") setIsPlayOpen(true);
    if (id === "memo") setIsMemoOpen(true);
  };
  const removeField = (id: "repeat" | "remind" | "play") => {
    setTouchedField(id);
    if (id === "play") setIsPlayOpen(false);
    set(id === "repeat" ? { repeat: null } : id === "remind" ? { remindMinutes: null } : { playId: "" });
  };
  /** 비어 있는 이름과 장소만 고른 작품으로 채운다 */
  const pickPlay = (id: string) => {
    const play = playOf(id);
    set({
      playId: id,
      ...(play && form.title.trim() === "" && { title: play.title }),
      ...(play?.place && form.places.length === 0 && { places: [play.place] }),
    });
  };

  /** 적던 장소가 사라지지 않게 우리 일정의 장소와 폰 일정의 글을 서로 옮긴다. 우리 일정에는 URL 칸이 없어서 적던 URL은 메모 끝에 붙인다 */
  const pickCalendar = (next: string) => {
    haptic("selection");
    if (next && !phoneCalendar) {
      setPhonePlace(withPendingPlace(form.places, pendingPlace).map(({ label }) => label).join(", "));
      setPendingPlace("");
      set({ places: [] });
    }
    if (!next && phoneCalendar) {
      const url = phoneUrl.trim();
      set({ places: withPendingPlace([], phonePlace), ...(url && { memo: [form.memo.trimEnd(), url].filter(Boolean).join("\n") }) });
      if (url) setIsMemoOpen(true);
      setPhonePlace("");
      setPhoneUrl("");
      setIsUrlOpen(false);
    }
    setIsSearchingPlace(false);
    setPickedCalendar(next);
  };

  const saveToPhone = () => {
    const done = {
      onSuccess: () => {
        haptic("success");
        isSavedRef.current = true;
        if (!phoneEvent) clearDraft(draftKey);
        if (phoneCalendar) rememberScheduleCalendar(userId, phoneCalendar.id);
        if (form.startsOn !== phoneEvent?.startsOn) focusCalendarDay(form.startsOn);
        toast(phoneEvent ? "폰 캘린더의 일정을 수정했어요" : "폰 캘린더에 일정을 추가했어요");
        onSaved();
      },
      onError: () => haptic("error"),
    };
    if (phoneEvent) {
      const patch = phoneEventPatch(phoneEvent, form, isAllDay, { location: phonePlace, url: phoneUrl });
      if (Object.keys(patch).length === 0) onSaved();
      else savePhoneMutation.mutate({ kind: "update", event: { id: phoneEvent.id, span: phoneSpan, ...patch } }, done);
    } else if (phoneCalendar) {
      const event = { calendarId: phoneCalendar.id, title: form.title.trim(), location: phonePlace.trim(), memo: form.memo.trim(), url: toEventUrl(phoneUrl), ...toNativeWhen(form, isAllDay) };
      savePhoneMutation.mutate({ kind: "create", event }, done);
    }
  };

  const save = () => {
    const id = isGone ? undefined : initial.id;
    const start = startOf(base);
    const remindAt = reminderAt(form.startsOn, isAllDay ? "" : form.startTime, form.remindMinutes);
    // 손대지 않은 지난 일정의 알림까지 매번 알리지 않게, 새 일정이거나 언제와 알림을 바꿨을 때만 본다.
    const isRemindTouched = !id || start !== startOf(form) || base.remindMinutes !== form.remindMinutes;
    // 반복하는 일정은 첫 회차의 알림이 지났어도 다음 회차부터 알림이 간다.
    const isRemindPast = !form.repeat && isRemindTouched && remindAt !== undefined && remindAt <= Date.now();
    saveMutation.mutate(
      { id, input: { ...form, places: withPendingPlace(form.places, pendingPlace) }, baseUpdatedAt: base.updatedAt },
      {
        onSuccess: saved => {
          haptic("success");
          isSavedRef.current = true;
          clearDraft(draftKey);
          // 휴대폰에서는 캘린더를 뒤에 쌓아 둔 채 등록해서, 다른 달에 등록하면 돌아가도 그 일정이 보이지 않는다.
          const day = dayAfterSave({ id, startsOn: base.startsOn }, saved);
          if (day) focusCalendarDay(day);
          // 남의 일정을 고치다 바꾼 값이 내 기본값이 되지 않게 새로 등록할 때만 기억하고, 상대의 일정으로 등록한 것도 기억하지 않는다. 옮긴 일정은 늘 내 일정으로 시작해서 기본값으로 보지 않는다.
          if (!id && !isMoved && owner !== "partner") rememberScheduleTogether(userId, form.together);
          if (canPickCalendar) rememberScheduleCalendar(userId, "");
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

  // 반복하는 일정은 첫 회차의 날짜로 고쳐서, 지금 연 회차만 옮기려고 날짜를 바꾸면 그 앞의 회차가 말없이 사라진다.
  const [lostStarts, setLostStarts] = useState<string[]>([]);
  const askOrSave = () => {
    const lost = !isGone && initial.id && base.repeat ? lostStartsOf(base, form, today) : [];
    if (lost.length > 0) setLostStarts(lost);
    else save();
  };

  // 바뀐 내용을 가져올 때 서로 다르게 고친 칸에서 고른 쪽. 고르는 창을 열지 않았으면 undefined다.
  const [picks, setPicks] = useState<TMergePicks>();
  const [takenFields, setTakenFields] = useState<TMergeField[]>();
  const noticeRef = useRef<HTMLDivElement>(null);
  const mergeWith = (chosen: TMergePicks) => mergeSchedule({ base, mine: { form, isAllDay }, latest: initial, picks: chosen });
  const takeLatest = (chosen: TMergePicks) => {
    const merged = mergeWith(chosen);
    if (merged.conflicts.some(field => !chosen[field])) {
      setPicks(chosen);
      return;
    }
    haptic("success");
    load(merged.form, merged.isAllDay);
    setPicks(undefined);
    setTakenFields(merged.taken);
    saveMutation.reset();
    // 누른 버튼이 사라지면서 초점을 잃지 않게 무엇이 바뀌었는지 적은 안내로 옮긴다.
    noticeRef.current?.focus({ preventScroll: true });
  };
  const needsMerge = isChangedByOther && !isGone;

  return (
    <form
      className={FORM_STACK}
      onSubmit={event => {
        event.preventDefault();
        if (isForPhone) saveToPhone();
        else askOrSave();
      }}
    >
      {initial.id && initial.repeat && (
        <p className="text-[0.8rem] break-keep text-muted">
          반복하는 일정이라 모든 회차가 함께 바뀌어요.
          {openedOn && openedOn !== initial.startsOn && ` 지금 연 회차는 ${formatDayLabel(openedOn)}이고, 아래 날짜는 첫 회차예요.`}
        </p>
      )}
      {isDraftNoteShown && (
        <div className="flex items-center gap-2 rounded-xl bg-paper/60 py-1 pr-1 pl-3 text-[0.85rem]">
          <span className="min-w-0 flex-1 break-keep text-muted">
            {initial.id ? "수정하던 내용을 불러왔어요." : "쓰던 일정을 불러왔어요."}
            {!initial.id && form.startsOn && form.startsOn !== initial.startsOn && ` 방금 고른 날이 아니라 ${formatDayLabel(form.startsOn)} 일정이에요.`}
          </span>
          <Button size="sm" variant="ghost" onClick={startOver}>
            {initial.id ? "원래대로" : "새로 쓰기"}
          </Button>
        </div>
      )}
      {canPickCalendar && (
        <CalendarSelect
          groups={[ourCalendarGroup(me), { label: "내 폰", options: phoneCalendars }]}
          value={phoneCalendar?.id ?? ourCalendarId(owner)}
          onChange={id => {
            const nextOwner = ownerOfCalendarId(id);
            if (!nextOwner) return pickCalendar(id);
            if (phoneCalendar) pickCalendar("");
            else haptic("selection");
            pickOwner(nextOwner);
          }}
        />
      )}
      {phoneEvent?.isRepeating && (
        <Segmented
          isWide
          label="반복하는 일정에서 고칠 회차"
          options={[
            { id: "this", label: "이 회차만" },
            { id: "future", label: "이 회차부터 모두" },
          ]}
          value={phoneSpan}
          onChange={setPhoneSpan}
        />
      )}
      <input
        autoFocus={!initial.id && !phoneEvent}
        value={form.title}
        maxLength={50}
        placeholder="무엇을 하나요?"
        enterKeyHint="next"
        onKeyDown={focusNextOnEnter}
        onChange={event => set({ title: event.target.value })}
        className={cx(FIELD, "h-12 font-bold")}
      />
      {isForPhone && <p className="text-[0.8rem] break-keep text-muted">내 폰 캘린더에 바로 저장해요. 서버에 저장하지 않아서 {partnerName}님에게는 보이지 않아요.</p>}
      {/* 캘린더를 고르는 자리가 누구의 일정인지도 같이 정한다. 그때 함께하는 캘린더면 덧붙일 말이 없어서 빈 줄이 남지 않게 숨긴다. */}
      <div className={isForPhone || (canPickCalendar && owner === "together") ? "hidden" : "flex flex-col gap-1.5"}>
        {!canPickCalendar && (
          <Segmented
            isWide
            label="누구의 일정인지"
            options={(["together", "mine", "partner"] as const).filter(id => id !== "partner" || me?.partner).map(id => ({ id, label: ownerLabels[id] }))}
            value={owner}
            onChange={pickOwner}
          />
        )}
        {/* "내 일정"은 나만 보는 일정으로 읽혀서, 상대에게도 보인다는 것을 등록하기 전에 알린다. */}
        {owner === "mine" && (
          <p className="text-[0.8rem] break-keep text-muted">
            {partnerName}님에게도 {initial.id && !isGone ? "보여요." : me?.quietMode ? "보여요. 살금살금 모드라 알림은 가지 않아요." : "보이고, 등록하면 알림이 가요."}
          </p>
        )}
        {owner === "partner" && (!initial.id || isGone) && (
          <p className="text-[0.8rem] break-keep text-muted">
            {me?.quietMode ? `살금살금 모드라 ${partnerName}님에게 알림은 가지 않아요.` : `등록하면 ${partnerName}님에게 알림이 가요.`}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <FormCard>
          <div className="px-4 py-0.5">
            <Toggle
              label="하루 종일"
              checked={isAllDay}
              onChange={() => {
                haptic("selection");
                setIsAllDay(!isAllDay);
                setLostMinutes(undefined);
                const clocks = isAllDay ? defaultClocksOf(form.startsOn, { today, clock: koreanClock() }) : { startTime: "", endTime: "" };
                set({ ...clocks, remindMinutes: form.remindMinutes === null ? null : defaultRemindOf({ ...form, ...clocks }, !isAllDay) });
              }}
            />
          </div>
          <FormRow label="시작" hint={form.repeat ? "첫 회차" : undefined}>
            <DateInput
              isPill
              value={form.startsOn}
              required
              aria-label="시작하는 날"
              onKeyDown={focusNextOnEnter}
              onChange={event => set(moveStartsOn(form, event.target.value))}
            />
            {!isAllDay && (
              <TimeInput
                isPill
                value={form.startTime}
                required
                aria-label="시작 시각"
                onChange={event => {
                  const moved = moveStartTime(form, event.target.value, lostMinutes);
                  setLostMinutes(moved.lostMinutes);
                  set(moved.patch);
                }}
              />
            )}
          </FormRow>
          <FormRow label="끝" hint={form.repeat ? "첫 회차" : undefined}>
            <DateInput
              isPill
              value={form.endsOn}
              min={form.startsOn}
              aria-label="끝나는 날"
              onKeyDown={focusNextOnEnter}
              onChange={event => set({ endsOn: event.target.value })}
            />
            {!isAllDay && (
              <TimeInput
                isPill
                value={form.endTime}
                aria-label="끝나는 시각"
                onChange={event => {
                  setLostMinutes(undefined);
                  set({ endTime: event.target.value });
                }}
              />
            )}
          </FormRow>
        </FormCard>
        {!isAllDay && <KoreanTimeNote />}
        {whenProblem && (
          <p role="alert" className="text-[0.8rem] break-keep text-thread">
            {whenProblem}
          </p>
        )}
      </div>
      {!isForPhone && form.repeat && (
        <FormField label="반복" takesFocus={touchedField === "repeat"} onRemove={() => removeField("repeat")}>
          <Segmented
            isWide
            label="반복 주기"
            options={REPEAT_UNITS}
            value={form.repeat.unit}
            onChange={unit => setRepeat({ unit, weekdays: unit === "week" ? weekdaysWith([], form.startsOn) : [] })}
          />
          {form.repeat.unit === "week" && (
            <div role="group" aria-label="반복할 요일" className="grid grid-cols-7 gap-1 py-0.5">
              {weekdaysFrom(weekStart).map(weekday => {
                const label = WEEKDAY_LABELS[weekday];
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
          <FormCard>
            <SelectRow
              label="반복 끝"
              options={[
                { id: "never", label: "계속 반복" },
                { id: "until", label: "날짜 정하기" },
              ]}
              value={form.repeat.until === null ? "never" : "until"}
              onChange={next =>
                setRepeat({ until: next === "never" ? null : defaultUntilOf({ startsOn: form.startsOn, openedOn: initial.repeat ? (openedOn ?? initial.startsOn) : undefined, today }) })
              }
            />
            {form.repeat.until !== null && (
              <FormRow label="끝나는 날">
                <DateInput
                  isPill
                  value={form.repeat.until}
                  min={form.startsOn}
                  required
                  aria-label="반복이 끝나는 날"
                  onKeyDown={focusNextOnEnter}
                  onChange={event => setRepeat({ until: event.target.value })}
                />
              </FormRow>
            )}
          </FormCard>
          {form.startsOn && (
            <p className="text-[0.8rem] break-keep text-muted">
              {repeatLabel(form.repeat, form.startsOn)}마다 반복해요. {repeatClampNote(form.repeat, form.startsOn)}
            </p>
          )}
        </FormField>
      )}
      {!isForPhone && form.remindMinutes !== null && (
        <FormField label="알림" takesFocus={touchedField === "remind"} onRemove={() => removeField("remind")}>
          <FormCard>
            {isAllDay ? (
              <>
                <SelectRow
                  label="언제"
                  options={[
                    { id: "same", label: allDayRemindDayLabel(false) },
                    { id: "before", label: allDayRemindDayLabel(true) },
                  ]}
                  value={allDayRemind.isDayBefore ? "before" : "same"}
                  onChange={day => set({ remindMinutes: allDayRemindMinutes({ ...allDayRemind, isDayBefore: day === "before" }) })}
                />
                <FormRow label="시각">
                  <TimeInput
                    isPill
                    value={allDayRemind.clock}
                    required
                    aria-label="알림 시각"
                    onChange={event => event.target.value && set({ remindMinutes: allDayRemindMinutes({ ...allDayRemind, clock: event.target.value }) })}
                  />
                </FormRow>
              </>
            ) : (
              <SelectRow
                label="언제"
                options={TIMED_REMIND_OPTIONS.map(({ minutes, label }) => ({ id: String(minutes), label }))}
                value={String(form.remindMinutes)}
                onChange={minutes => set({ remindMinutes: Number(minutes) })}
              />
            )}
          </FormCard>
          <p className="text-[0.8rem] break-keep text-muted">
            {owner === "together" ? "두 사람 모두에게" : owner === "mine" ? "나에게만" : `${partnerName}님에게만`} 보내요.
            {!IS_NATIVE_SHELL && " 휴대폰에서 울리는 알림은 앱에서 알림을 켠 기기로만 가요. 브라우저에서는 열어 둔 동안 화면에 뜨고, 종 목록에 남아요."}
          </p>
          {isPartnerMuted && <p className="text-[0.8rem] break-keep text-thread">{partnerName}님은 일정 알림을 꺼 둬서 울리지 않고, 종 목록에만 남아요.</p>}
          {owner !== "partner" && (isReminderMuted || pushPermission === "denied") && (
            <p className="text-[0.8rem] break-keep text-thread">
              {isReminderMuted
                ? "나는 설정에서 일정 알림을 꺼 둬서 울리지 않고, 종 목록에만 남아요."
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
        </FormField>
      )}
      {isForPhone && isFieldOpen.places && (
        <FormField label="장소">
          <input
            autoFocus={touchedField === "places"}
            value={phonePlace}
            maxLength={200}
            aria-label="장소"
            placeholder="어디서 하나요?"
            enterKeyHint="next"
            onKeyDown={focusNextOnEnter}
            onChange={event => {
              // 다 지워도 적던 칸이 사라지지 않게 펼친 채로 둔다.
              setIsSearchingPlace(true);
              setPhonePlace(event.target.value);
            }}
            className={cx(FIELD, "h-12")}
          />
        </FormField>
      )}
      {canUseField("url") && isFieldOpen.url && (
        <FormField label="URL">
          <input
            type="text"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            autoFocus={touchedField === "url"}
            value={phoneUrl}
            aria-label="URL"
            aria-invalid={isUrlWrong}
            placeholder="https://"
            enterKeyHint="next"
            onKeyDown={focusNextOnEnter}
            onChange={event => setPhoneUrl(event.target.value)}
            className={cx(FIELD, "h-12")}
          />
          {isUrlWrong && (
            <p role="alert" className="text-[0.8rem] break-keep text-thread">
              주소를 다시 확인해 주세요. 빈칸 없이 적어야 해요.
            </p>
          )}
        </FormField>
      )}
      {!isForPhone && isFieldOpen.places && (
        <SchedulePlacesField
          key={placesFieldKey}
          places={form.places}
          onChange={places => set({ places })}
          isSearching={isSearchingPlace}
          onSearchingChange={setIsSearchingPlace}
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
      )}
      {!isForPhone && isFieldOpen.play && (
        <FormField label="놀도감" takesFocus={touchedField === "play"} onRemove={() => removeField("play")}>
          {plays?.length === 0 ? (
            <p className="text-[0.85rem] break-keep text-muted">놀도감에 추가한 것이 없어요. 볼 것을 먼저 추가해 주세요.</p>
          ) : (
            <FormCard>
              <SelectRow
                label="보러 갈 것"
                options={[
                  { id: "", label: "골라 주세요" },
                  ...sortPlays(numberPlays(plays ?? [])).map(play => ({ id: play.id, label: play.seenOn === null ? play.title : `${play.title} (본 것)` })),
                ]}
                value={playOf(form.playId)?.id ?? ""}
                onChange={pickPlay}
              />
            </FormCard>
          )}
        </FormField>
      )}
      {canUseField("memo") && isFieldOpen.memo && (
        <FormField label="메모">
          <textarea
            autoFocus={touchedField === "memo"}
            value={form.memo}
            // 폰 일정에는 회의 초대문처럼 긴 메모가 들어 있기도 하고, 서버에 저장하지 않아 길이를 막을 까닭도 없다.
            maxLength={isForPhone ? undefined : 1000}
            rows={phoneEvent?.memo ? 6 : 3}
            aria-label="메모"
            placeholder="예약 번호나 준비물을 적어 둬요"
            onChange={event => set({ memo: event.target.value })}
            className={cx(FIELD, "resize-none py-2.5 leading-relaxed")}
          />
        </FormField>
      )}
      <AddFieldChips fields={EXTRA_FIELDS.filter(({ id }) => !isFieldOpen[id] && canUseField(id))} focusId={touchedField} onAdd={openField} />
      {(isGone || isChangedByOther || takenFields) && (
        <div
          ref={noticeRef}
          role="status"
          tabIndex={-1}
          className={cx(
            "flex flex-wrap items-center justify-end gap-2 rounded-xl px-3 py-2 text-[0.85rem] outline-none",
            isGone || isChangedByOther ? "bg-thread/10 text-thread-strong" : "bg-paper/60 text-muted",
          )}
        >
          <span className="min-w-48 flex-1 break-keep">
            {isGone
              ? "그 사이 이 일정이 지워졌어요. 쓰던 내용은 새 일정으로 등록할 수 있어요."
              : isChangedByOther
                ? "그 사이 이 일정이 수정됐어요. 바뀐 내용을 가져와도 내가 고친 칸은 그대로 있어요."
                : takenFields?.length
                  ? `${josa(takenFields.map(field => MERGE_LABELS[field]).join(", "), "을", "를")} 바뀐 내용으로 채웠어요. 확인하고 수정하기를 눌러 주세요.`
                  : "내가 고친 내용은 그대로예요. 이어서 수정하기를 눌러 주세요."}
          </span>
          {needsMerge && (
            <Button size="sm" onClick={() => takeLatest({})}>
              바뀐 내용 가져오기
            </Button>
          )}
        </div>
      )}
      {error && <p className="text-[0.85rem] text-thread">{error}</p>}
      <div className="flex justify-end gap-1">
        <Button variant="ghost" onClick={onCancel}>
          취소
        </Button>
        <Button type="submit" variant="primary" disabled={isSaving || needsMerge || !form.title.trim() || !form.startsOn || (!isAllDay && !form.startTime) || whenProblem !== undefined || isUrlWrong}>
          {isSaving ? "저장하는 중" : isGone ? "새 일정으로 등록" : initial.id || phoneEvent ? "수정하기" : "등록"}
        </Button>
      </div>
      {lostStarts.length > 0 && <ConfirmDialog {...lossPromptOf(lostStarts, form, today)} confirmLabel="수정하기" onConfirm={save} onClose={() => setLostStarts([])} />}
      {needsMerge && picks && (
        <ScheduleMergeDialog
          conflicts={mergeWith(picks).conflicts.map(field => ({
            field,
            label: MERGE_LABELS[field],
            values: { mine: mergeValueOf(field, form, ownerLabels[ownerOf(form)], id => playOf(id)?.title), latest: mergeValueOf(field, initial, ownerLabels[ownerOf(initial)], id => playOf(id)?.title) },
          }))}
          picks={picks}
          onPick={(field, side) => setPicks({ ...picks, [field]: side })}
          onConfirm={() => takeLatest(picks)}
          onClose={() => setPicks(undefined)}
        />
      )}
    </form>
  );
};

/** 저장된 일정을 고치는 폼. 고치는 동안 상대가 바꾸거나 지운 것을 따라간다 */
const EditScheduleForm = ({ schedule: opened, ...props }: { schedule: ISchedule } & Omit<ComponentProps<typeof ScheduleForm>, "initial" | "isDeleted">) => {
  const { schedule = opened, isDeleted } = useEditedSchedule(opened.id, opened);
  return <ScheduleForm {...props} initial={{ ...toScheduleInput(schedule), id: schedule.id, updatedAt: schedule.updatedAt }} isDeleted={isDeleted} />;
};

const ScheduleView = ({
  schedule,
  author,
  registrarName,
  ownerName,
  togetherColor,
  onEdit,
  onClose,
}: {
  schedule: ISchedule;
  author: { name: string; color: string };
  /** 등록한 사람이 author가 아니면 그 이름 */
  registrarName?: string;
  /** 상대의 일정이면 상대 이름. 내 일정이나 함께하는 일정이면 비운다 */
  ownerName?: string;
  /** 함께하는 일정의 글자색. 두 사람 색을 이은 그라디언트다 */
  togetherColor: string;
  onEdit: () => void;
  onClose: () => void;
}) => {
  const [isConfirming, setIsConfirming] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isDownloaded, setIsDownloaded] = useState(false);
  const [error, setError] = useState<string>();
  const toast = useToast();
  const remove = useDeleteScheduleMutation();
  const stopping = useSaveScheduleMutation();
  const today = useMe().data?.today ?? koreanToday();
  const isPast = schedule.endsOn < today;
  const linkedPlay = usePlays().data?.items.find(play => play.id === schedule.playId);
  const canStop = Boolean(schedule.repeat && canStopRepeat(schedule.repeat, today));
  const fail = (reason: unknown) => {
    haptic("error");
    setError(errorText(reason));
  };
  const download = () => {
    setIsDownloading(true);
    setError(undefined);
    downloadICS(schedule.id)
      .then(() => setIsDownloaded(true))
      .catch(fail)
      .finally(() => setIsDownloading(false));
  };
  const stop = () =>
    stopping.mutate(
      { id: schedule.id, input: stoppedToday(toScheduleInput(schedule), today), baseUpdatedAt: schedule.updatedAt },
      {
        onSuccess: () => {
          haptic("success");
          toast("오늘부터 반복을 그만뒀어요. 지난 회차는 그대로 있어요");
          onClose();
        },
        onError: () => haptic("error"),
      },
    );
  const removeSchedule = async () => {
    const result = await remove.mutateAsync(schedule.id);
    toast(result === "gone" ? "이미 지운 일정이에요" : "일정을 지웠어요");
    onClose();
  };

  return (
    <div className="flex flex-col gap-3">
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[0.9rem] break-keep">{formatWhen(schedule)}</p>
          {!isPast && <span className="shrink-0 text-[0.9rem] font-bold text-thread tabular-nums">{formatDDay(schedule.startsOn, today)}</span>}
        </div>
        {schedule.startTime && isAwayFromKorea() && <p className="mt-0.5 text-[0.8rem] text-muted">한국 시간이에요</p>}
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
      {linkedPlay && (
        <LinkedNote
          icon={<PlayBookIcon className="size-[1.15rem]" />}
          kind="놀도감"
          name={linkedPlay.title}
          onOpen={() => {
            onClose();
            navigate(`/gifts/plays?item=${linkedPlay.id}`);
          }}
        />
      )}
      {schedule.memo && (
        <p className="rounded-2xl bg-paper/60 px-3.5 py-2.5 text-[0.9rem] leading-relaxed break-keep whitespace-pre-wrap select-text">{schedule.memo}</p>
      )}
      {schedule.together ? (
        <p className="text-[0.8rem]">
          <span className="bg-clip-text font-bold text-transparent" style={{ backgroundImage: togetherColor }}>
            함께하는 일정
          </span>
          <span className="text-muted"> · {josa(registrarName ?? author.name, "이", "가")} 등록</span>
        </p>
      ) : (
        <p className="text-[0.8rem]" style={{ color: inkOf(author.color) }}>
          {author.name}의 일정
          {registrarName && <span className="text-muted"> · {josa(registrarName, "이", "가")} 등록</span>}
        </p>
      )}
      {error && <p className="text-[0.85rem] text-thread">{error}</p>}
      <div className="flex flex-wrap items-center justify-end gap-1">
        {/* ghost 버튼은 바탕이 없어서 좌우 여백이 들여쓴 것처럼 보인다. 여백만큼 당겨 글자를 본문 왼쪽 끝에 맞춘다. */}
        <Button variant="ghost" className="mr-auto -ml-4" disabled={isDownloading} onClick={download}>
          {isDownloading ? "준비하는 중" : "내 캘린더에 추가"}
        </Button>
        <div className="flex gap-1">
          <Button variant="ghost" onClick={() => setIsConfirming(true)}>
            지우기
          </Button>
          <Button onClick={onEdit}>수정하기</Button>
        </div>
      </div>
      {isConfirming && (
        <ConfirmDialog
          title={schedule.repeat ? "반복하는 모든 회차를 지울까요?" : "이 일정을 지울까요?"}
          description={[
            ownerName && `${ownerName}님의 일정이에요.`,
            schedule.repeat && schedule.repeat.startsOn < today ? "지난 회차까지 모두 사라져요." : "지우면 되돌릴 수 없어요.",
          ]
            .filter(Boolean)
            .join(" ")}
          confirmLabel={canStop ? "모두 지우기" : "지우기"}
          workingLabel="지우는 중"
          onConfirm={removeSchedule}
          onClose={() => setIsConfirming(false)}
        >
          {canStop && (
            <div className="mt-3">
              <Button className="w-full" disabled={stopping.isPending} onClick={stop}>
                {stopping.isPending ? "그만하는 중" : "오늘부터 그만하기"}
              </Button>
              <p className="mt-1 text-center text-[0.8rem] text-muted">오늘부터 그만하면 지난 회차는 남아요</p>
              {stopping.error && (
                <p role="alert" className="mt-2 text-[0.85rem] break-keep text-thread">
                  {errorText(stopping.error)}
                </p>
              )}
            </div>
          )}
        </ConfirmDialog>
      )}
      {/* 앱에서는 사파리 창이 덮고 있다가 닫히니, 사라지는 토스트 대신 창에 남겨 둔다. */}
      <p role="status" className="text-[0.8rem] break-keep text-muted empty:hidden">
        {isDownloaded && DOWNLOAD_NOTE}
      </p>
    </div>
  );
};

/** 일정 하나를 보거나, 고치거나, 새로 만든다. schedule이 없으면 newDay에 새 일정을 만든다 */
export const ScheduleDialog = ({
  schedule,
  newDay,
  newEndsOn,
  viewerId,
  togetherColor,
  authorOf,
  onEditInPage,
  onClose,
}: {
  schedule?: ISchedule;
  newDay?: string;
  /** 여러 날을 골라 새로 만들면 끝나는 날 */
  newEndsOn?: string;
  viewerId: string;
  togetherColor: string;
  authorOf: (userId: string) => { name: string; color: string };
  /** 주면 고치기를 눌렀을 때 팝업 안에서 폼으로 바꾸지 않고 이 함수에 넘긴다 */
  onEditInPage?: (schedule: ISchedule) => void;
  onClose: () => void;
}) => {
  const [isEditing, setIsEditing] = useState(!schedule);
  const [isDirty, setIsDirty] = useState(false);
  // 휴대폰의 일정 폼 화면처럼 쓰던 내용이 있으면 취소할 때 버릴지 묻는다.
  const [discardTo, setDiscardTo] = useState<() => void>();
  const askDiscard = (leave: () => void) => (isEditing && isDirty ? setDiscardTo(() => leave) : leave());
  return (
    <>
      <Modal
        label={schedule ? schedule.title : "새 일정"}
        title={!schedule ? "새 일정" : isEditing ? "일정 수정하기" : <span className="select-text">{schedule.title}</span>}
        onClose={onClose}
        isDirty={isEditing && isDirty}
      >
        {!schedule ? (
          <ScheduleForm initial={emptySchedule(viewerId, newDay ?? "", newEndsOn)} onSaved={onClose} onCancel={() => askDiscard(onClose)} onDirtyChange={setIsDirty} />
        ) : isEditing ? (
          <EditScheduleForm
            schedule={schedule}
            openedOn={schedule.repeat ? schedule.startsOn : undefined}
            onSaved={onClose}
            onCancel={() =>
              askDiscard(() => {
                setIsDirty(false);
                setIsEditing(false);
              })
            }
            onDirtyChange={setIsDirty}
          />
        ) : (
          <ScheduleView
            schedule={schedule}
            author={authorOf(schedule.authorId)}
            registrarName={schedule.registeredBy ? authorOf(schedule.registeredBy).name : undefined}
            ownerName={schedule.together || schedule.authorId === viewerId ? undefined : authorOf(schedule.authorId).name}
            togetherColor={togetherColor}
            onEdit={() => (onEditInPage ? onEditInPage(schedule) : setIsEditing(true))}
            onClose={onClose}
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
