import { useEffect, useRef, useState } from "react";
import type { IScanAnswer, IScanResult, IScheduleInput, TScanDraft } from "@/features/calendar/api";
import { ourCalendarGroup, ourCalendarId, ownerOfCalendarId } from "@/features/calendar/calendarPick";
import { useCreatePhoneEventsMutation, useCreateSchedulesMutation, useScanSchedulesMutation } from "@/features/calendar/mutations";
import { toNativeWhen } from "@/features/calendar/phoneEvents";
import { useWritablePhoneCalendars } from "@/features/calendar/queries";
import { toScanImage } from "@/features/calendar/scanPhoto";
import { useScanScripts } from "@/features/calendar/scanScripts";
import { upcomingTimeLines } from "@/features/calendar/scheduleTime";
import { focusCalendarDay } from "@/features/calendar/viewedDay";
import { PHOTO_ACCEPT } from "@/features/diary/components/Photos";
import type { IMe } from "@/shared/api/types";
import { formatDayLabel } from "@/shared/lib/dates";
import { errorText } from "@/shared/lib/errorText";
import { haptic } from "@/shared/lib/haptics";
import { focusNextOnEnter } from "@/shared/lib/keyboard";
import { usePhoneCalendarPicks } from "@/shared/lib/settings";
import { CountedTextarea } from "@/shared/ui/CountedTextarea";
import { AddBox, FIELD } from "@/shared/ui/form";
import { useToast } from "@/shared/ui/Toast";
import { Toggle } from "@/shared/ui/Toggle";
import { Button, CheckIcon, cx, Modal } from "@/shared/ui/ui";
import { CalendarSelect } from "./CalendarSelect";
import { ScanScripts } from "./ScanScripts";
import { repeatLabel } from "./ScheduleDialog";

/** 요청 글의 길이. 서버의 scanScriptMaxRunes와 맞춘다 */
const SCRIPT_MAX = 500;
/** 직접 적는 답의 길이. 서버의 scanTextMaxRunes와 맞춘다 */
const ANSWER_MAX = 200;

const NOTE = "text-[0.8rem] break-keep text-muted";
const WARNING = "text-[0.85rem] break-keep text-thread";

/** AI가 읽어 주는 기능임을 알리는 반짝이 */
export const AiIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className="size-6" aria-hidden>
    <path d="M10 5.2c.8 4.6 2.4 6.2 7 7-4.6.8-6.2 2.4-7 7-.8-4.6-2.4-6.2-7-7 4.6-.8 6.2-2.4 7-7z" />
    <path d="M18.3 2.8c.3 1.9 1 2.6 2.9 2.9-1.9.3-2.6 1-2.9 2.9-.3-1.9-1-2.6-2.9-2.9 1.9-.3 2.6-1 2.9-2.9zM18.6 16.4c.2 1.4.8 2 2.2 2.2-1.4.2-2 .8-2.2 2.2-.2-1.4-.8-2-2.2-2.2 1.4-.2 2-.8 2.2-2.2z" fill="currentColor" strokeWidth={0.8} />
  </svg>
);

const Check = ({ isOn }: { isOn: boolean }) => (
  <span aria-hidden className={cx("flex size-6 shrink-0 items-center justify-center rounded-full border-2", isOn ? "border-ink bg-ink text-paper" : "border-line")}>
    {isOn && <CheckIcon className="size-3.5" />}
  </span>
);

const whenLinesOf = (draft: TScanDraft, today: string) => upcomingTimeLines({ ...draft, startTime: draft.startTime || null, endTime: draft.endTime || null }, today);

interface IScheduleScanDialogProps {
  me: IMe;
  /** 폰 캘린더에 우선순위로 넣은 일정의 id를 받는다. 폰 일정의 우선순위는 달력 화면이 이 기기에 남긴다 */
  onRaisePhoneEvents: (eventIds: string[]) => void;
  onClose: () => void;
}

/**
 * 사진으로 일정 등록. 슈퍼 프리미엄이 사진과 요청 글을 올리면 AI가 일정을 읽고, 확실하지 않은 것은 선택지를 붙여 되묻는다.
 * 읽은 일정은 미리 보여 주고, 넣을 캘린더와 우선순위로 올릴지를 고른 뒤에 한꺼번에 등록한다. 서버가 묻고 답한 것을 기억하지 않아서 사진과 답을 이 창이 들고 있다
 */
export const ScheduleScanDialog = ({ me, onRaisePhoneEvents, onClose }: IScheduleScanDialogProps) => {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  /** AI에 보낼 크기로 맞춘 JPEG를 base64로 적은 것 */
  const [image, setImage] = useState<string>();
  const [isConverting, setIsConverting] = useState(false);
  const [photoError, setPhotoError] = useState<string>();
  const [script, setScript] = useState("");
  const savedScripts = useScanScripts(me.user.id);
  /** 앞 차례까지 묻고 받은 답 */
  const [answers, setAnswers] = useState<IScanAnswer[]>([]);
  const [result, setResult] = useState<IScanResult>();
  /** 지금 받은 질문마다 고르거나 적은 답 */
  const [picks, setPicks] = useState<string[]>([]);
  /** 읽은 일정마다 등록할지 */
  const [checked, setChecked] = useState<boolean[]>([]);
  const [calendarId, setCalendarId] = useState(ourCalendarId("mine"));
  /** 고른 일정을 모두 우선순위로 올려서 등록할지 */
  const [isPriority, setIsPriority] = useState(false);
  /** 휴대폰 캘린더에 넣다가 멈췄을 때 그때까지 넣은 수 */
  const [phoneSaved, setPhoneSaved] = useState<number>();
  const scanMutation = useScanSchedulesMutation();
  const createMutation = useCreateSchedulesMutation();
  const createPhoneMutation = useCreatePhoneEventsMutation();
  const [phoneCalendarIds] = usePhoneCalendarPicks(me.user.id);
  const phoneCalendars = useWritablePhoneCalendars(phoneCalendarIds);
  const partnerName = me.partner?.nickname;
  const step = result?.kind === "questions" ? "questions" : result?.kind === "drafts" ? "drafts" : "input";
  // 앞 단계에서 내려 둔 자리가 다음 단계에 그대로 남지 않게 맨 위로 올린다.
  useEffect(() => {
    topRef.current?.scrollIntoView({ block: "nearest" });
  }, [step]);

  const choosePhoto = () => fileRef.current?.click();
  const pickPhoto = async (file: File) => {
    setIsConverting(true);
    setPhotoError(undefined);
    try {
      setImage(await toScanImage(file));
      setResult(undefined);
      scanMutation.reset();
      haptic("soft");
    } catch (reason) {
      haptic("warning");
      setPhotoError(errorText(reason));
    } finally {
      setIsConverting(false);
    }
  };

  const changeScript = (next: string) => {
    setScript(next);
    setResult(undefined);
  };

  const read = (nextAnswers: IScanAnswer[]) => {
    if (!image) return;
    scanMutation.mutate(
      { image, script: script.trim(), answers: nextAnswers },
      {
        onSuccess: next => {
          haptic(next.kind === "none" ? "warning" : "soft");
          setAnswers(nextAnswers);
          setResult(next);
          setPicks(next.questions.map(() => ""));
          setChecked(next.drafts.map(() => true));
          setIsPriority(false);
          setPhoneSaved(undefined);
          if (next.kind === "drafts") setCalendarId(ourCalendarId(next.owner === "partner" && !me.partner ? "mine" : next.owner));
        },
        onError: () => haptic("error"),
      },
    );
  };
  const startOver = () => {
    setResult(undefined);
    setAnswers([]);
    scanMutation.reset();
    createMutation.reset();
    createPhoneMutation.reset();
  };

  const drafts = result?.drafts ?? [];
  const selected = drafts.filter((_, index) => checked[index]);
  const phoneCalendar = phoneCalendars.find(({ id }) => id === calendarId);
  const owner = ownerOfCalendarId(calendarId) ?? "mine";
  const isSaving = createMutation.isPending || createPhoneMutation.isPending;
  // 휴대폰 캘린더에는 반복 규칙을 넘길 수 없다.
  const isRepeatBlocked = Boolean(phoneCalendar) && selected.some(draft => draft.repeat);
  const firstDay = selected[0]?.startsOn;

  const register = () => {
    if (phoneCalendar) {
      const events = selected.map(draft => ({ calendarId: phoneCalendar.id, title: draft.title, location: "", memo: draft.memo, ...toNativeWhen(draft, !draft.startTime) }));
      createPhoneMutation.mutate(
        { events, findsIds: isPriority },
        {
          onSuccess: ({ saved, ids }) => {
            if (isPriority) onRaisePhoneEvents(ids);
            if (saved === events.length) {
              haptic("success");
              // 추가한 일정을 휴대폰 캘린더에서 다시 찾지 못하면 올리지 못한다.
              const isRaiseMissed = isPriority && ids.length === 0;
              toast(`폰 캘린더에 일정 ${saved}개를 추가했어요${isRaiseMissed ? ". 우선순위는 그날 일정 창에서 일정을 꾹 눌러 올려 주세요" : ""}`);
              if (firstDay) focusCalendarDay(firstDay);
              return onClose();
            }
            haptic("error");
            // 이미 들어간 것은 목록에서 빼서, 다시 누르면 남은 것만 넣는다.
            const savedDrafts = new Set(selected.slice(0, saved));
            setResult(current => current && { ...current, drafts: current.drafts.filter(draft => !savedDrafts.has(draft)) });
            setChecked(drafts.flatMap((draft, index) => (savedDrafts.has(draft) ? [] : [checked[index] ?? false])));
            setPhoneSaved(saved);
          },
        },
      );
      return;
    }
    const inputs = selected.map(
      (draft): IScheduleInput => ({
        ...draft,
        places: [],
        together: owner === "together",
        ownerId: owner === "partner" ? me.partner?.id : undefined,
        remindMinutes: null,
        priority: isPriority,
      }),
    );
    createMutation.mutate(inputs, {
      onSuccess: saved => {
        haptic("success");
        toast(`일정 ${saved.length}개를 등록했어요`);
        if (firstDay) focusCalendarDay(firstDay);
        onClose();
      },
      onError: () => haptic("error"),
    });
  };

  const scanError = scanMutation.error && <p role="alert" className={WARNING}>{scanMutation.error.message}</p>;

  return (
    <Modal label="사진으로 일정 등록" title="사진으로 일정 등록" isDirty={image !== undefined || (script.trim() !== "" && !savedScripts.scripts.includes(script.trim()))} onClose={onClose}>
      <div ref={topRef} />
      <div className="flex flex-col gap-3.5">
        {step === "input" && (
          <>
            <p className="text-[0.9rem] break-keep text-muted">근무표나 시간표, 예매 내역 같은 사진을 올리면 일정을 읽어서 미리 보여 드려요.</p>
            {image ? (
              <div className="relative overflow-hidden rounded-2xl bg-line">
                <img src={`data:image/jpeg;base64,${image}`} alt="고른 사진" className="max-h-64 w-full object-contain" />
                <div className="absolute right-2 bottom-2">
                  <Button size="sm" disabled={isConverting || scanMutation.isPending} onClick={choosePhoto}>
                    {isConverting ? "바꾸는 중" : "바꾸기"}
                  </Button>
                </div>
              </div>
            ) : (
              <AddBox label="사진 한 장" workingLabel={isConverting ? "사진 준비하는 중" : undefined} onClick={choosePhoto} />
            )}
            <input
              ref={fileRef}
              type="file"
              accept={PHOTO_ACCEPT}
              hidden
              onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void pickPhoto(file);
              }}
            />
            {photoError && (
              <p role="alert" className={WARNING}>
                {photoError}
              </p>
            )}
            <label className="flex flex-col gap-1.5">
              <span className="text-[0.9rem] font-bold">
                어떻게 넣을까요? <span className="font-normal text-muted">안 적어도 돼요</span>
              </span>
              <CountedTextarea
                value={script}
                maxLength={SCRIPT_MAX}
                rows={3}
                placeholder={partnerName ? `예: "${partnerName} 휴무"라는 이름으로 휴무를 등록해 줘` : `예: "휴무"라는 이름으로 내 휴무를 등록해 줘`}
                onChange={event => changeScript(event.target.value)}
                className={cx(FIELD, "resize-none py-3 leading-normal")}
              />
            </label>
            <ScanScripts saved={savedScripts} script={script} onPick={changeScript} />
            <p className={NOTE}>사진과 글은 일정을 읽을 때만 OpenAI에 보내고, 서버에 저장하지 않아요. 저장해 둔 글은 이 기기에만 남아요.</p>
            {result?.kind === "none" && (
              <p role="status" className={WARNING}>
                {result.message}
              </p>
            )}
            {scanError}
            {scanMutation.isPending && (
              <p role="status" className={NOTE}>
                사진을 읽고 있어요. 10초에서 20초쯤 걸려요.
              </p>
            )}
            <div className="flex justify-end">
              <Button variant="primary" disabled={!image || isConverting || scanMutation.isPending} onClick={() => read([])}>
                {scanMutation.isPending ? "읽는 중" : "사진 읽기"}
              </Button>
            </div>
          </>
        )}

        {step === "questions" && result && (
          <>
            {result.message && <p className="text-[0.9rem] break-keep text-muted">{result.message}</p>}
            {result.questions.map((question, index) => {
              const answer = picks[index] ?? "";
              const pick = (next: string) => setPicks(current => current.map((each, at) => (at === index ? next : each)));
              return (
                <div key={question.text} role="group" aria-label={question.text} className="flex flex-col gap-1.5">
                  <span aria-hidden className="text-[0.95rem] font-bold break-keep">
                    {question.text}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {question.options.map(option => (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={answer === option}
                        onClick={() => {
                          haptic("selection");
                          pick(option);
                        }}
                        className={cx(
                          "min-h-11 rounded-xl border px-4 py-2 text-left text-[0.95rem] break-keep transition-colors",
                          answer === option ? "border-ink bg-ink text-paper" : "border-line bg-card hover:border-ink/40",
                        )}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                  <input
                    value={question.options.includes(answer) ? "" : answer}
                    maxLength={ANSWER_MAX}
                    placeholder="직접 적기"
                    aria-label={`${question.text} 직접 적기`}
                    enterKeyHint="next"
                    onKeyDown={focusNextOnEnter}
                    onChange={event => pick(event.target.value)}
                    className={cx(FIELD, "h-11")}
                  />
                </div>
              );
            })}
            {scanError}
            {scanMutation.isPending && (
              <p role="status" className={NOTE}>
                답을 넣어서 다시 읽고 있어요. 10초에서 20초쯤 걸려요.
              </p>
            )}
            <div className="flex justify-between gap-1">
              <Button variant="ghost" disabled={scanMutation.isPending} onClick={startOver}>
                처음으로
              </Button>
              <Button
                variant="primary"
                disabled={scanMutation.isPending || result.questions.some((_, index) => !picks[index]?.trim())}
                onClick={() => read([...answers, ...result.questions.map((question, index) => ({ question: question.text, answer: (picks[index] ?? "").trim() }))])}
              >
                {scanMutation.isPending ? "읽는 중" : "다음"}
              </Button>
            </div>
          </>
        )}

        {step === "drafts" && result && (
          <>
            {result.message && <p className="text-[0.9rem] break-keep">{result.message}</p>}
            {result.dropped > 0 && <p className={WARNING}>날짜나 시각이 맞지 않는 일정 {result.dropped}개는 뺐어요.</p>}
            <div className="flex items-center justify-between gap-2">
              <span className="text-[0.9rem] font-bold">
                읽은 일정 {drafts.length}개 가운데 {selected.length}개
              </span>
              <Button size="sm" variant="ghost" onClick={() => setChecked(drafts.map(() => selected.length < drafts.length))}>
                {selected.length < drafts.length ? "모두 고르기" : "모두 빼기"}
              </Button>
            </div>
            <ul className="flex flex-col gap-1.5">
              {drafts.map((draft, index) => {
                const isOn = checked[index] ?? false;
                return (
                  // 같은 날 같은 이름의 일정이 둘일 수 있어서 자리로 가른다. 목록은 읽은 뒤로 순서가 바뀌지 않는다.
                  <li key={index}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={isOn}
                      disabled={isSaving}
                      onClick={() => {
                        haptic("selection");
                        setChecked(current => current.map((each, at) => (at === index ? !each : each)));
                      }}
                      className={cx("flex w-full items-center gap-3 rounded-xl border px-4 py-2.5 text-left transition-colors", isOn ? "border-ink/40 bg-ink/4" : "border-line bg-card opacity-60")}
                    >
                      <span className="min-w-0 flex-1">
                        {whenLinesOf(draft, me.today).map((line, at) => (
                          // 하루 일정의 둘째 줄은 시각이라 날짜와 가려 보이게 옅게 쓴다. 여러 날 일정은 두 줄 다 날짜로 시작한다.
                          <span key={line} className={cx("block text-[0.9rem] font-bold break-keep", at === 1 && draft.startsOn === draft.endsOn && "text-ink/70")}>
                            {line}
                          </span>
                        ))}
                        <span className="block truncate text-[0.9rem]">{draft.title}</span>
                        {draft.repeat && (
                          <span className="block text-[0.8rem] break-keep text-muted">
                            {repeatLabel(draft.repeat, draft.startsOn)}
                            {draft.repeat.until ? `, ${formatDayLabel(draft.repeat.until, me.today)}까지` : ", 끝나는 날 없음"}
                          </span>
                        )}
                        {draft.memo && <span className="block truncate text-[0.8rem] text-muted">{draft.memo}</span>}
                      </span>
                      <Check isOn={isOn} />
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-col gap-1.5">
              <span className="text-[0.9rem] font-bold">어느 캘린더에 넣을까요?</span>
              <CalendarSelect groups={[ourCalendarGroup(me), { label: "내 폰", options: phoneCalendars }]} value={calendarId} onChange={setCalendarId} />
              {phoneCalendar ? (
                <p className={NOTE}>내 폰 캘린더에 바로 저장해요. 서버에 저장하지 않아서 {partnerName ? `${partnerName}님에게는 ` : ""}보이지 않아요.</p>
              ) : (
                partnerName && <p className={NOTE}>{me.quietMode ? `살금살금 모드라 ${partnerName}님에게 알림은 가지 않아요.` : `등록하면 ${partnerName}님에게 알림이 한 번 가요.`}</p>
              )}
              {isRepeatBlocked && <p className={WARNING}>반복하는 일정은 폰 캘린더에 넣을 수 없어요. 반복하는 일정을 빼거나 다른 캘린더를 골라 주세요.</p>}
            </div>
            <Toggle
              label="우선순위로 등록하기"
              hint={
                phoneCalendar
                  ? "달력 칸에서 다른 일정보다 윗줄에 보여요. 폰 일정의 우선순위는 이 휴대폰에만 남아요"
                  : "달력 칸에서 다른 일정보다 윗줄에 보여요. 등록한 뒤에도 그날 일정 창에서 일정을 꾹 눌러 바꿀 수 있어요"
              }
              checked={isPriority}
              disabled={isSaving}
              onChange={() => setIsPriority(!isPriority)}
            />
            {phoneSaved !== undefined && (
              <p role="alert" className={WARNING}>
                {phoneSaved > 0 ? `${phoneSaved}개만 넣고 멈췄어요. 남은 일정을 다시 넣어 주세요.` : "폰 캘린더에 넣지 못했어요. 다시 해 주세요."}
              </p>
            )}
            {createMutation.error && (
              <p role="alert" className={WARNING}>
                {createMutation.error.message}
              </p>
            )}
            <div className="flex justify-between gap-1">
              <Button variant="ghost" disabled={isSaving} onClick={startOver}>
                처음으로
              </Button>
              <Button variant="primary" disabled={selected.length === 0 || isSaving || isRepeatBlocked} onClick={register}>
                {isSaving ? "등록하는 중" : `${selected.length}개 등록하기`}
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
};
