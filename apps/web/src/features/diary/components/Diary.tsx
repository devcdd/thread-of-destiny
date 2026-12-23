import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { IMe, IUser } from "@/shared/api/types";
import { pageInkOf } from "@/shared/lib/colors";
import { useDay, usePrefetchDays } from "@/features/diary/queries";
import { useInvalidate } from "@/shared/api/queryClient";
import { usePet } from "@/features/pet/queries";
import { useSchedules } from "@/features/calendar/queries";
import { addDays, daysTogether, isFreeToWrite, koreanClock, koreanToday } from "@/shared/lib/dates";
import { nextTogetherDay, UPCOMING_DAYS } from "@/shared/lib/dday";
import { peekDraft } from "@/shared/lib/drafts";
import { formatDistance } from "@/shared/lib/distance";
import { haptic } from "@/shared/lib/haptics";
import { HAS_KAKAO_MAP } from "@/shared/lib/kakaoMap";
import { josa } from "@/shared/lib/josa";
import { CalendarPopup } from "./CalendarPopup";
import { DailyAnswersModal } from "./DailyAnswersModal";
import { DailyQuestionCard } from "./DailyQuestionCard";
import { DayButton } from "./DayButton";
import { DayMarkDot } from "./DayMarkDot";
import { DayScheduleLine } from "./DayScheduleLine";
import { dayMarkOf, hasAnswered } from "@/features/diary/answerMarks";
import { fillQuestion } from "@/features/diary/dailyQuestion";
import { newEntryKey, pickEntryText, remoteOfDraft } from "@/features/diary/entryDrafts";
import { isNewEntry, useSeenEntries } from "@/features/diary/seenEntries";
import { sideForDay } from "@/features/diary/daySide";
import { hasSeenDaySwipeHint, markDaySwipeHintSeen } from "@/features/diary/daySwipeHint";
import { threadNote } from "@/features/diary/threadColors";
import { commentElementId, EntryColumn, NewEntryBadge, ownerStyle, PAGE_CORNER } from "./EntryColumn";
import { CharacterFace, sanitizeCharacter, withGender } from "@/features/pet/components/Character";
import { ImageViewer } from "@/shared/ui/ImageViewer";
import { ThreadMark } from "./ThreadMark";
import { isUnsentVoiceShown } from "./VoiceComment";
import { MapIcon } from "@/features/map/components/TravelIcons";
import { PokeDialog } from "@/features/poke/components/PokeDialog";
import { LoadState } from "@/shared/ui/LoadState";
import { PageFooter } from "@/shared/ui/PageFooter";
import { PageHeader } from "@/shared/ui/PageHeader";
import { StarterList } from "@/features/onboarding/components/StarterList";
import { isStarterWeek } from "@/features/onboarding/starterList";
import { useToast } from "@/shared/ui/Toast";
import { navigate, type TDiarySide } from "@/app/router";
import { useIsScreenActive } from "@/app/screenStack";
import { Avatar, Button, ChevronIcon, cx, TAP_AREA, TAP_AREA_Y, useIsOverlayOpen } from "@/shared/ui/ui";
import { useArrowKeys } from "@/shared/hooks/useArrowKeys";
import { flashIntoView } from "@/shared/hooks/useFocusItem";
import { useHorizontalSwipe } from "@/shared/hooks/useHorizontalSwipe";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";

interface IDiaryProps {
  me: IMe;
  colors: { mine: string; partner: string };
  /** 주소의 ?day=. 새로고침하거나 알림을 눌러 들어오면 그 날짜를 연다 */
  initialDay?: string;
  /** 주소의 ?side=. 푸시로 들어오면 휴대폰 폭에서 그 사람 칸을 연다 */
  initialSide?: TDiarySide;
  /** 주소의 ?comment=. 댓글 알림으로 들어오면 그 댓글까지 내려가 잠깐 강조한다 */
  focusComment?: string;
  /** 주소의 ?write=1. 위젯으로 들어오면 오늘 글쓰기 에디터를 바로 연다 */
  initialWrite?: boolean;
  /** 주소의 ?answers=1. 답 알림으로 들어오면 그날 오늘의 질문 답 창을 바로 연다 */
  initialAnswers?: boolean;
}

// 탭을 옮기면 이 화면이 사라졌다가 다시 생겨서, 마지막으로 보던 날짜를 화면 밖에 둔다.
// 탭은 날짜 없는 /로 돌아오므로 이 값이 없으면 오늘로 돌아간다. 다른 사람으로 바꾸면 쓰지 않는다.
let lastViewed: { userId: string; day: string } | undefined;

/** 글이나 답을 쓰는 창이 열려 있거나, 보이는 댓글 칸에 쓰던 글이나 보내지 않은 녹음이 있는지 */
const isWritingIn = (root: HTMLElement | null) => {
  if (!root) return false;
  if (root.querySelector('[role="dialog"] :is(textarea, [role="textbox"])') || isUnsentVoiceShown()) return true;
  return [...root.querySelectorAll("textarea")].some(field => field.value.trim() !== "" && field.getClientRects().length > 0);
};

export const Diary = ({ me, colors, initialDay, initialSide, focusComment, initialWrite = false, initialAnswers = false }: IDiaryProps) => {
  const pickDay = (wanted: string | undefined) => {
    const day = wanted ?? (lastViewed?.userId === me.user.id ? lastViewed.day : undefined);
    return day && day <= me.today ? day : me.today;
  };
  const [selected, setSelected] = useState(() => pickDay(initialDay));
  const slideRef = useRef<HTMLDivElement>(null);
  // 앱을 켜 둔 채 날짜가 바뀌면, 오늘을 보고 있던 사람은 새 오늘로 옮긴다. 그대로 두면 오늘 글이 어제로 들어간다.
  // 쓰던 것이 있으면 창이 말없이 닫히지 않고 그 글이 보이게 그 날에 둔다. 어제는 이용권 없이 남길 수 있다.
  // 주소를 고치는 effect보다 먼저 바뀌어야 해서 렌더 중에 맞춘다.
  const [shownToday, setShownToday] = useState(me.today);
  if (shownToday !== me.today) {
    setShownToday(me.today);
    if (selected === shownToday && !peekDraft(newEntryKey(shownToday)) && !isWritingIn(slideRef.current)) setSelected(me.today);
  }
  // 날짜가 바뀌면 어제 쓴 글은 더 고칠 수 없어서(editable) 받아 둔 날들을 다시 받는다.
  const queryClient = useQueryClient();
  const seenTodayRef = useRef(me.today);
  useEffect(() => {
    if (seenTodayRef.current === me.today) return;
    seenTodayRef.current = me.today;
    void queryClient.invalidateQueries({ queryKey: ["day"] });
  }, [me.today]);
  // 화면을 켜 둔 채 자정이 지나면 서버의 오늘을 다시 받는다. 창으로 돌아올 때와 1분마다 본다.
  // 머리 띠가 끝나는 시각이 지난 오늘 일정을 내리게 지금 시각도 같이 맞춘다.
  const invalidate = useInvalidate();
  const [clock, setClock] = useState(koreanClock);
  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== "visible") return;
      setClock(koreanClock());
      if (koreanToday() > me.today) void invalidate.me();
    };
    const timer = window.setInterval(check, 60_000);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [me.today]);
  // 알림처럼 밖에서 주소의 날짜를 바꾸면 따라간다.
  useEffect(() => {
    setSelected(pickDay(initialDay));
  }, [initialDay]);
  // 보는 날짜를 주소에 남겨서 새로고침해도 그 날짜에 머문다. 오늘이면 주소를 비워서 다음 날 열면 그날이 나온다.
  useEffect(() => {
    lastViewed = selected === me.today ? undefined : { userId: me.user.id, day: selected };
    if (location.pathname !== "/") return;
    navigate(selected === me.today ? "/" : `/?day=${selected}`, { replace: true });
  }, [selected, me.today, me.user.id]);
  const dayQuery = useDay(selected);
  // 캘린더의 다가오는 일정과 같은 범위라 캐시를 같이 쓴다.
  const upcomingQuery = useSchedules(me.today, addDays(me.today, UPCOMING_DAYS));
  const day = dayQuery.data;
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  // 좁은 화면은 한 사람씩 본다. 날짜를 바꾸면 sideForDay가 먼저 보여 줄 쪽을 고른다.
  const [side, setSide] = useState<TDiarySide>(initialSide ?? "mine");
  const pickedSideRef = useRef(initialSide);
  const pickSide = (next: TDiarySide) => {
    pickedSideRef.current = next;
    setSide(next);
  };
  // 주소는 곧 ?day=만 남게 바뀌어서 글쓰기로 들어온 것을 따로 둔다. 내 칸이 에디터를 열면 지운다.
  const [wantsWrite, setWantsWrite] = useState(false);
  const startWriting = () => {
    setSide("mine");
    setWantsWrite(true);
  };
  const [isPokeOpen, setIsPokeOpen] = useState(false);
  // 답 창은 연 날짜에 묶어 둔다. 다른 날짜로 옮기면 그 날의 창이 따라 열리지 않는다.
  const [answersDay, setAnswersDay] = useState<string>();
  useEffect(() => {
    if (!initialWrite) return;
    setWantsWrite(true);
    setSide("mine");
    if (!initialDay) setSelected(me.today);
  }, [initialWrite]);
  const [profileOpened, setProfileOpened] = useState<IUser>();
  const pet = usePet().data;
  // 상대가 내 캐릭터를 꾸며 주므로 내 캐릭터는 pet.mine에, 상대 캐릭터는 pet 자체에 있다. 성별을 고르기 전이면 아직 없다.
  const characters = {
    mine: pet?.mine?.gender ? withGender(sanitizeCharacter(pet.mine.character), pet.mine.gender) : undefined,
    partner: pet?.gender ? withGender(sanitizeCharacter(pet.character), pet.gender) : undefined,
  };
  const { user, partner, couple, passes, today } = me;
  const adjacentDays: string[] = [];
  if (couple && selected > couple.startedOn) adjacentDays.push(addDays(selected, -1));
  if (selected < today) adjacentDays.push(addDays(selected, 1));
  usePrefetchDays(adjacentDays, Boolean(day));

  // 상대가 새로 쓴 글을 알린다. 어제 글은 자기 전에 쓴 글을 아침에 처음 보는 사람이 놓치지 않게 오늘 화면에서 알린다.
  const yesterday = addDays(today, -1);
  const [seenEntries, markSeen] = useSeenEntries(user.id);
  const yesterdayQuery = useDay(yesterday, { enabled: Boolean(couple && day) && selected === today && yesterday >= (couple?.startedOn ?? today) });
  const hasNewYesterday = selected === today && Boolean(yesterdayQuery.data?.partner && isNewEntry(seenEntries, yesterdayQuery.data.partner, today));
  const newEntryId = day?.partner && isNewEntry(seenEntries, day.partner, today) ? day.partner.id : undefined;
  const isWide = useMediaQuery("(min-width: 640px)");
  const isActive = useIsScreenActive();
  const isPartnerShown = isActive && (isWide || side === "partner");
  // 처음 보는 동안에는 "새 글"을 그대로 두고, 다른 칸이나 날짜로 옮기거나 앱을 내릴 때 본 것으로 적는다.
  useEffect(() => {
    if (!newEntryId || !isPartnerShown) return;
    const markOnHide = () => {
      if (document.visibilityState === "hidden") markSeen(newEntryId);
    };
    document.addEventListener("visibilitychange", markOnHide);
    return () => {
      document.removeEventListener("visibilitychange", markOnHide);
      markSeen(newEntryId);
    };
  }, [newEntryId, isPartnerShown, markSeen]);

  // 사용자가 날짜를 옮겼을 때만 칸을 민 방향으로 미끄러뜨려 날짜가 넘어간 것을 보여 준다. 알림이나 주소로 바뀐 날짜는 그대로 보여 준다.
  const slideFromRef = useRef<string>(undefined);
  const moveTo = (next: string) => {
    slideFromRef.current = selected;
    setSelected(next);
  };
  useLayoutEffect(() => {
    const from = slideFromRef.current;
    slideFromRef.current = undefined;
    const element = slideRef.current;
    if (!from || from === selected || !element || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const offset = selected > from ? 32 : -32;
    element.animate([{ transform: `translateX(${offset}px)`, opacity: 0.4 }, { transform: "none", opacity: 1 }], {
      duration: 220,
      easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
    });
  }, [selected]);

  const toast = useToast();
  /** 전날이나 다음 날로 옮겼으면 true다 */
  const turnDay = (isPrev: boolean) => {
    if (!couple) return false;
    // 녹음하거나 보내기 전에 들어 보다가 화면을 건드려 날짜가 넘어가지 않게 한다. 날짜 버튼으로는 옮길 수 있고, 녹음은 돌아올 때까지 남아 있다.
    if (isUnsentVoiceShown()) {
      toast("보내지 않은 음성 댓글이 있어서 날짜를 넘기지 않았어요", "light");
      return false;
    }
    if (isPrev ? selected <= couple.startedOn : selected >= today) {
      haptic("light");
      return false;
    }
    moveTo(addDays(selected, isPrev ? -1 : 1));
    return true;
  };
  useArrowKeys(isPrev => void turnDay(isPrev), isActive);
  const swipeDay = useHorizontalSwipe(isPrev => {
    // 글이나 댓글을 길게 눌러 고른 뒤 손잡이를 옆으로 끈 것은 넘기지 않는다.
    if (window.getSelection()?.toString() || !turnDay(isPrev)) return;
    // 휴대폰 폭에서는 위의 나, 상대 탭을 넘기려다 날짜가 바뀌기 쉬워서 처음 한 번은 무슨 일인지 알려 준다.
    if (hasSeenDaySwipeHint()) {
      haptic("selection");
      return;
    }
    markDaySwipeHintSeen();
    toast("좌우로 밀면 날짜를 넘겨요", "selection");
  });

  // 날짜를 옮겼을 때만 칸을 고른다. 글을 남기거나 댓글을 달아 다시 불러올 때는 보던 쪽을 그대로 둔다.
  // 주소로 칸을 정해 들어왔으면 그 날짜는 자동으로 고르지 않는다.
  const sideSetForRef = useRef<string>(initialSide ? selected : undefined);
  useEffect(() => {
    if (!initialSide) return;
    pickSide(initialSide);
    sideSetForRef.current = pickDay(initialDay);
  }, [initialDay, initialSide]);
  useEffect(() => {
    if (!day || sideSetForRef.current === selected) return;
    sideSetForRef.current = selected;
    const next = sideForDay({ hasMine: Boolean(day.mine), hasPartner: Boolean(day.partner), isPartnerNew: newEntryId !== undefined, picked: pickedSideRef.current });
    if (next) setSide(next);
  }, [day, selected]);

  // 주소는 곧 ?day=만 남게 바뀌어서 받은 댓글 id를 따로 둔다. since 뒤에 받은 글에도 없으면 지워진 댓글로 보고 그만둔다.
  const [pendingComment, setPendingComment] = useState<{ id: string; day: string; since: number }>();
  const isOverlayShown = useIsOverlayOpen();
  // 답 알림으로 들어온 날짜. 그날을 받아 온 뒤, 앱을 열 때 뜬 팝업이 닫히면 답 창을 연다.
  const [pendingAnswersDay, setPendingAnswersDay] = useState<string>();
  useEffect(() => {
    if (initialAnswers) setPendingAnswersDay(pickDay(initialDay));
  }, [initialAnswers, initialDay]);
  useEffect(() => {
    if (!pendingAnswersDay || pendingAnswersDay !== selected || !day || isOverlayShown) return;
    setPendingAnswersDay(undefined);
    if (day.question) setAnswersDay(selected);
  }, [pendingAnswersDay, selected, day, isOverlayShown]);
  useEffect(() => {
    if (focusComment) setPendingComment({ id: focusComment, day: pickDay(initialDay), since: Date.now() });
  }, [focusComment, initialDay]);
  useEffect(() => {
    if (!pendingComment || pendingComment.day !== selected || !day) return;
    const commentSide = (["mine", "partner"] as const).find(each => day[each]?.comments.some(comment => comment.id === pendingComment.id));
    if (!commentSide) {
      // 알림을 받으면 캐시를 다시 받지만, 그 전에 남아 있던 글이 먼저 그려질 수 있다.
      if (dayQuery.isFetching) return;
      if (Math.max(dayQuery.dataUpdatedAt, dayQuery.errorUpdatedAt) >= pendingComment.since) {
        setPendingComment(undefined);
        if (!dayQuery.isError) toast("지워진 댓글이에요", "light");
      } else void dayQuery.refetch();
      return;
    }
    // 선물 팝업처럼 앱을 열 때 뜬 팝업이 body를 붙잡고 있으면 스크롤되지 않아서 닫힐 때까지 기다린다.
    if (isOverlayShown) return;
    // 휴대폰 폭에서는 숨은 칸의 댓글로 스크롤할 수 없어서 그 칸부터 연다.
    if (side !== commentSide) {
      setSide(commentSide);
      return;
    }
    const frame = requestAnimationFrame(() => {
      setPendingComment(undefined);
      const element = document.getElementById(commentElementId(pendingComment.id));
      if (!element) return;
      flashIntoView(element);
    });
    return () => cancelAnimationFrame(frame);
  }, [pendingComment, selected, day, side, isOverlayShown, dayQuery.isFetching, dayQuery.dataUpdatedAt, dayQuery.errorUpdatedAt]);

  if (!partner || !couple) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md items-center justify-center px-6 text-center text-muted">
        아직 상대와 연결되지 않았어요.
      </main>
    );
  }

  const nameOf = (userId: string) =>
    userId === user.id ? { name: user.nickname, color: colors.mine } : { name: partner.nickname, color: colors.partner };
  // 그날 글, 캘린더 점, 이용권 수를 같이 다시 받는다.
  const handleChanged = () => invalidate.day(selected);
  const hasMyDraft = Boolean(day && (pickEntryText(selected, remoteOfDraft(day.myDraft)).text.body.trim() || day.myDraftPhotos?.length));
  const nextDay = upcomingQuery.data && nextTogetherDay(upcomingQuery.data.schedules, upcomingQuery.data.anniversaries, today, clock);

  return (
    <main
      className="relative mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6"
      // 화면 어디서든 좌우로 밀면 날짜를 넘긴다. 나와 상대는 위의 버튼으로 바꾼다.
      {...swipeDay}
    >
      <PageHeader hasActions>
        <DayButton day={selected} today={today} onClick={() => setIsCalendarOpen(true)} />
      </PageHeader>
      {/* 오늘로는 머리줄에 두면 좁은 화면에서 넘쳐서 이 띠 오른쪽에 둔다. */}
      <div className="mt-0.5 flex items-center gap-1.5 select-none">
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-center gap-x-2 rounded-2xl border border-line bg-card px-4 py-1.5 text-center text-[0.85rem] text-muted">
          <p>
            {josa(partner.nickname, "과", "와")} 함께한 지{" "}
            <span className="font-bold text-thread">{daysTogether(couple.startedOn, today).toLocaleString()}일째</span>
          </p>
          {nextDay && (
            <button
              type="button"
              onClick={() => navigate(`/calendar?day=${nextDay.day}`)}
              className={cx("-my-1.5 py-1.5 font-bold text-ink hover:underline active:opacity-60", TAP_AREA_Y)}
            >
              {nextDay.label}
            </button>
          )}
        </div>
        {selected !== today && (
          <Button size="sm" onClick={() => moveTo(today)}>
            오늘로
          </Button>
        )}
      </div>
      <DayScheduleLine day={selected} today={today} />

      <ThreadMark
        className="mx-auto mt-1 mb-3 w-full max-w-60"
        leftColor={colors.mine}
        rightColor={colors.partner}
        written={{ left: Boolean(day?.mine), right: Boolean(day?.partner) }}
        ends={{
          left: <ThreadEnd user={user} color={colors.mine} hasWritten={Boolean(day?.mine)} onOpen={setProfileOpened} />,
          right: <ThreadEnd user={partner} color={colors.partner} hasWritten={Boolean(day?.partner)} onOpen={setProfileOpened} />,
        }}
      />
      {profileOpened?.avatarUrl && (
        <ImageViewer
          images={[{ id: profileOpened.id, url: profileOpened.avatarUrl, fileName: `운명의실-${profileOpened.nickname}.jpg` }]}
          index={0}
          title={profileOpened.nickname}
          onClose={() => setProfileOpened(undefined)}
        />
      )}
      {me.distanceKm != null &&
        (HAS_KAKAO_MAP ? (
          <p className="-mt-3 mb-2 text-center">
            <button
              type="button"
              onClick={() => {
                haptic("selection");
                navigate("/settings/map");
              }}
              className={cx("inline-flex items-center gap-1 rounded-full px-2 py-1 text-[0.8rem] text-muted select-none active:opacity-60", TAP_AREA)}
            >
              <MapIcon className="size-4 shrink-0" />
              운명의 실 <span className="font-bold text-thread">{formatDistance(me.distanceKm)}</span>
            </button>
          </p>
        ) : (
          <p className="-mt-2 mb-3 text-center text-[0.8rem] text-muted select-none">
            운명의 실 <span className="font-bold text-thread">{formatDistance(me.distanceKm)}</span>
          </p>
        ))}
      {me.distanceKm == null && isStarterWeek(me) && (
        <p className="-mt-2 mb-3 text-center text-[0.8rem] break-keep text-muted select-none">
          {/* 받아 오는 동안에도 한 줄 높이를 두어서 아래가 밀리지 않게 한다. */}
          {day ? threadNote({ mine: Boolean(day.mine), partner: Boolean(day.partner) }, partner.nickname) : <>&nbsp;</>}
        </p>
      )}

      {selected === today && <StarterList me={me} />}
      <div ref={slideRef}>
        {hasNewYesterday && (
          <button
            type="button"
            onClick={() => {
              // 어제 글을 읽고 오늘로 돌아오면 보던 칸으로 되돌린다.
              pickedSideRef.current ??= side;
              moveTo(yesterday);
            }}
            className="mb-3 flex min-h-11 w-full items-center gap-2 rounded-2xl border border-line bg-card py-2 pr-2 pl-3 text-left text-[0.9rem] hover:border-ink/30 active:opacity-60"
          >
            <Avatar user={partner} color={colors.partner} size={24} />
            <span className="min-w-0 flex-1 break-keep">어제 {josa(partner.nickname, "이", "가")} 쓴 글이 있어요</span>
            <span className="flex shrink-0 text-muted">
              <ChevronIcon direction="right" />
            </span>
          </button>
        )}
        {/* 질문을 받아 오는 동안 한 줄 자리를 두어서, 누르려던 나, 상대 탭이 아래로 밀리지 않게 한다. */}
        {!day && !dayQuery.isError && <div aria-hidden className="mb-3 rounded-2xl border border-line bg-card py-2 text-[0.9rem] leading-snug">&nbsp;</div>}
        {day?.question && (
          <DailyQuestionCard
            text={fillQuestion(day.question.body, partner.nickname)}
            isToday={selected === today}
            answers={day.answers ?? []}
            colorOf={userId => nameOf(userId).color}
            onOpen={() => setAnswersDay(selected)}
          />
        )}
        {answersDay === selected && day?.question && (
          <DailyAnswersModal
            day={selected}
            today={today}
            question={fillQuestion(day.question.body, partner.nickname)}
            answers={day.answers ?? []}
            viewerId={user.id}
            nameOf={nameOf}
            onClose={() => setAnswersDay(undefined)}
          />
        )}
        <div role="tablist" aria-label="누구의 기록" className="-mb-px grid grid-cols-2 items-end select-none sm:hidden">
          {(["mine", "partner"] as const).map(each => {
            const owner = each === "mine" ? user : partner;
            const color = colors[each];
            // 실과 실 끝의 프로필은 글을 썼는지만 알린다. 한 칸만 보이는 이 탭은 글 없이 질문에만 답한 것도 테두리 점으로 알린다.
            const mark = dayMarkOf(Boolean(day?.[each]), hasAnswered(day?.answers, owner.id));
            return (
              <button
                key={each}
                type="button"
                role="tab"
                aria-selected={side === each}
                onClick={() => pickSide(each)}
                data-curve={each === "mine" ? "right" : "left"}
                className={cx(
                  "flex min-w-0 items-center justify-center gap-1.5 px-2",
                  side === each ? "diary-page diary-tab h-12 font-bold" : "h-11 text-muted active:opacity-60",
                )}
                style={ownerStyle(color)}
              >
                {characters[each] ? (
                  <CharacterFace character={characters[each]} label={`${owner.nickname} 캐릭터`} color={color} />
                ) : (
                  <span aria-hidden className="flex shrink-0">
                    <Avatar user={owner} color={color} size={28} />
                  </span>
                )}
                <span className="truncate" style={side === each ? { color: pageInkOf(color) } : undefined}>
                  {owner.nickname}
                </span>
                {each === "mine" && <span className="shrink-0 text-[0.8rem] text-muted">나</span>}
                {each === "partner" && newEntryId ? (
                  <NewEntryBadge />
                ) : (
                  mark && (
                    <>
                      <DayMarkDot mark={mark} color={color} />
                      <span className="sr-only">{mark === "wrote" ? "썼어요" : "질문에 답했어요"}</span>
                    </>
                  )
                )}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5">
          {day ? (
            <>
              <div className={side === "mine" ? "min-w-0" : "hidden min-w-0 sm:block"}>
                <EntryColumn
                  key={`${selected}-mine`}
                  owner={user}
                  color={colors.mine}
                  isMine
                  viewerId={user.id}
                  entry={day.mine}
                  myDraft={day.myDraft}
                  myDraftPhotos={day.myDraftPhotos}
                  day={selected}
                  today={today}
                  passesLeft={passes?.left ?? 0}
                  nameOf={nameOf}
                  onChanged={handleChanged}
                  openEditor={wantsWrite}
                  onEditorOpened={() => setWantsWrite(false)}
                />
              </div>
              <div className={side === "partner" ? "min-w-0" : "hidden min-w-0 sm:block"}>
                <EntryColumn
                  key={`${selected}-partner`}
                  owner={partner}
                  color={colors.partner}
                  isMine={false}
                  isNew={newEntryId !== undefined}
                  viewerId={user.id}
                  entry={day.partner}
                  day={selected}
                  today={today}
                  passesLeft={0}
                  nameOf={nameOf}
                  onChanged={handleChanged}
                  hasAnswer={hasAnswered(day.answers, partner.id)}
                  onOpenAnswers={() => setAnswersDay(selected)}
                  onPoke={selected === today ? () => setIsPokeOpen(true) : undefined}
                />
                {/* 상대만 쓴 날은 상대 칸부터 열려서 내가 쓸 자리가 보이지 않는다. */}
                {day.partner && !day.mine && (selected === today || isFreeToWrite(selected, today)) && (
                  <Button size="lg" className="mt-3 w-full sm:hidden" onClick={startWriting}>
                    {hasMyDraft ? "쓰던 이야기 이어 쓰기" : selected === today ? "나도 오늘 이야기 쓰기" : "나도 이 날 이야기 쓰기"}
                  </Button>
                )}
              </div>
            </>
          ) : (
            // 칸이 있던 자리를 비워 두어 날짜를 넘기는 사이 아래 화면이 위로 끌려 올라오지 않게 한다.
            <div className={cx("rounded-2xl max-sm:diary-page sm:col-span-2", PAGE_CORNER[side])} style={ownerStyle(colors[side])}>
              <LoadState query={dayQuery} className="min-h-56 py-16" />
            </div>
          )}
        </div>
      </div>

      {isPokeOpen && <PokeDialog partnerName={partner.nickname} isQuiet={me.quietMode ?? false} onClose={() => setIsPokeOpen(false)} />}
      {isCalendarOpen && (
        <CalendarPopup
          selected={selected}
          today={today}
          startedOn={couple.startedOn}
          myColor={colors.mine}
          partnerColor={colors.partner}
          onSelect={moveTo}
          onClose={() => setIsCalendarOpen(false)}
        />
      )}
      <PageFooter />
    </main>
  );
};

/** 실 끝의 프로필. 그날 아직 안 쓴 사람은 테두리를 점선으로 그리고, 사진이 있으면 눌러서 크게 본다 */
const ThreadEnd = ({ user, color, hasWritten, onOpen }: { user: IUser; color: string; hasWritten: boolean; onOpen: (user: IUser) => void }) => {
  const avatar = <Avatar user={user} color={color} size={32} className={hasWritten ? undefined : "border-dashed"} />;
  if (!user.avatarUrl) return avatar;
  return (
    <button
      type="button"
      aria-label={`${user.nickname} 프로필 사진 크게 보기`}
      onClick={() => {
        haptic("selection");
        onOpen(user);
      }}
      className={cx("rounded-full active:opacity-60", TAP_AREA)}
    >
      {avatar}
    </button>
  );
};
