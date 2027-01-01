import { useEffect, useMemo, useRef, useState } from "react";
import { type IMovie, type IPlayItem, type IPlaySchedule, type TMovieKind, type TPlayCategory } from "@/features/plays/api";
import { type IMe, type IPlace } from "@/shared/api/types";
import {
  arrangePlays,
  cleanPlayTitle,
  countPlays,
  countPlayStatuses,
  countSeen,
  defaultSeenOf,
  editableWatchOf,
  editorSchedulesOf,
  filterPlays,
  movedWatchOf,
  nextScheduleOf,
  numberPlays,
  PLAY_CATEGORIES,
  PLAY_STATUS_LABELS,
  PLAY_STATUSES,
  playCategoryOf,
  playFilterLabel,
  playsCaption,
  lastNewPlaySeen,
  rememberNewPlaySeen,
  searchPlays,
  watchScheduleOf,
  type INumberedPlay,
  type TPlayProgress,
  type TPlayStatus,
} from "@/features/plays/plays";
import { checkedLabel, formatCardDay, formatEatenDay, formatFoodNo } from "@/features/foods/foods";
import {
  useDeletePlayMutation,
  useDeletePlayPosterMutation,
  usePutPlayTMDBPosterMutation,
  useSavePlayMutation,
  useSetPlaySeenMutation,
  useShowPlayOnMapMutation,
  useUploadPlayPosterMutation,
} from "@/features/plays/mutations";
import { useMovieSearch, usePlays } from "@/features/plays/queries";
import { navigate } from "@/app/router";
import { useSaveScheduleMutation } from "@/features/calendar/mutations";
import { useFindSchedule } from "@/features/calendar/queries";
import { toScheduleInput } from "@/features/calendar/scheduleForm";
import { ScheduleDoodleIcon } from "@/features/calendar/components/ScheduleDoodleIcon";
import { PlaceField } from "@/features/map/components/PlaceField";
import { usePendingPlace } from "@/features/map/pendingPlace";
import { formatClock } from "@/shared/lib/dates";
import { LinkedNote } from "@/shared/ui/LinkedNote";
import { useDiscardConfirm } from "@/shared/hooks/useDiscardConfirm";
import { useFocusItem } from "@/shared/hooks/useFocusItem";
import { useSessionState } from "@/shared/hooks/useSessionState";
import { PlayCategoryIcon } from "./PlayCategoryIcon";
import { PlayCategorySelect } from "./PlayCategorySelect";
import { hasPremiumLevel } from "@/shared/lib/premium";
import { haptic } from "@/shared/lib/haptics";
import { heicToJpeg, isHeicFile } from "@/shared/lib/heic";
import { josa, quotedJosa } from "@/shared/lib/josa";
import { focusNextOnEnter, isEnterToHandle } from "@/shared/lib/keyboard";
import { removalText } from "@/shared/lib/removalText";
import { POSTER_SIDE, shrinkPhoto } from "@/shared/lib/resizePhoto";
import { ChangedNote } from "@/shared/ui/ChangedNote";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { DayPrompt } from "@/shared/ui/DayPrompt";
import { DexArrangeButton } from "@/shared/ui/DexArrangeButton";
import { DexCheck } from "@/shared/ui/DexCheck";
import { PhotoSwapViewer } from "@/shared/ui/PhotoSwapViewer";
import { FilterTags } from "@/shared/ui/FilterTags";
import { AddBox, AddBoxes, DayTimeFields, FIELD, FORM_STACK, FormField, KoreanTimeNote } from "@/shared/ui/form";
import { LoadState } from "@/shared/ui/LoadState";
import { BackTitle, goBackOr, PageHeader } from "@/shared/ui/PageHeader";
import { PHOTO_ACCEPT, PHOTO_MAX_BYTES } from "@/features/diary/components/Photos";
import { useToast } from "@/shared/ui/Toast";
import { ConfettiIcon } from "@/features/pet/components/PetIcons";
import { Button, cx, Modal, PersonDots, Segmented, TAP_AREA } from "@/shared/ui/ui";
import { DexSummary } from "@/shared/ui/DexSummary";
import { onColorOf } from "@/shared/lib/colors";
import { errorText } from "@/shared/lib/errorText";
import { readFilterTags } from "@/shared/lib/filterTags";
import { usePlaySort } from "@/shared/lib/settings";
import { isChangedSince } from "@/shared/lib/updatedAt";

// 서버의 playTitleMaxRunes, playMemoMaxRunes와 맞춘다.
const TITLE_MAX = 50;
const PLACEHOLDERS: Record<TPlayCategory, string> = {
  movie: "예: 어벤져스: 둠스데이",
  series: "예: 흑백요리사",
  show: "예: 레미제라블",
  exhibition: "예: 모네 특별전",
};
const MEMO_MAX = 100;

const goBack = goBackOr("/gifts");

const showSchedule = (schedule: IPlaySchedule) => navigate(`/calendar?day=${schedule.startsOn}&schedule=${schedule.id}`);

const showPlayPlace = (play: IPlayItem) => navigate(`/settings/map?play=${play.id}`);

const CATEGORY_TAGS = PLAY_CATEGORIES.map(each => ({
  id: each.id,
  label: each.label,
  icon: <PlayCategoryIcon category={each.id} className="-ml-0.5 size-[1.1rem]" />,
}));

const STATUS_OPTIONS = PLAY_STATUSES.map(id => ({ id, label: PLAY_STATUS_LABELS[id] }));

const SORT_NOTES = {
  default: "날 잡은 것은 가까운 날부터, 본 것은 최근에 본 것부터 보여요.",
  newest: "봤는지와 상관없이 나중에 추가한 것부터 보여요.",
  oldest: "봤는지와 상관없이 먼저 추가한 것부터 보여요.",
};

interface IColors {
  mine: string;
  partner: string;
}

const playElementId = (id: string) => `play-${id}`;

const PICTURE = "relative flex aspect-[2/3] items-center justify-center overflow-hidden rounded-xl";

/** 두 사람이 같이 보고 싶거나 본 영화, 시리즈, 공연, 전시회를 포스터와 함께 모으는 도감. 카드의 체크로 봤는지를 바로 바꾼다 */
export const PlayDex = ({
  me,
  colors,
  focusItemId,
}: {
  me: IMe;
  colors: IColors;
  /** 주소의 ?item=. 놀도감 알림으로 들어오면 그 카드까지 내려가 잠깐 강조한다 */
  focusItemId?: string;
}) => {
  const playsQuery = usePlays();
  const items = playsQuery.data?.items;
  const [filter, setFilter] = useSessionState<TPlayCategory[]>(`tod.plays.categories.${me.user.id}`, raw => readFilterTags(raw, PLAY_CATEGORIES.map(each => each.id)));
  const [query, setQuery] = useState("");
  const [statuses, setStatuses] = useSessionState<TPlayStatus[]>(`tod.plays.statuses.${me.user.id}`, raw => readFilterTags(raw, PLAY_STATUSES));
  const [sort, setSort] = usePlaySort();
  // 이 화면에서 체크를 바꾼 카드의 id와 바꾸기 전 값. 정렬이나 거르기, 찾는 말을 바꾸면 비워서 그때 다시 정렬한다.
  const [held, setHeld] = useState<ReadonlyMap<string, TPlayProgress>>(new Map());
  // undefined면 닫혀 있고, null이면 새로 추가하고, 항목이면 그것을 고친다.
  const [editing, setEditing] = useState<IPlayItem | null>();
  // 카드에서 포스터만 눌러 크게 보는 기록. 포스터를 바꾸면 새 포스터가 보이게 id로 들고 목록에서 다시 찾는다.
  const [viewingPosterId, setViewingPosterId] = useState<string>();
  const viewingPlay = items?.find(play => play.id === viewingPosterId);
  const swapPosterMutation = useUploadPlayPosterMutation();
  const partnerName = me.partner?.nickname ?? "상대";
  const numbered = useMemo(() => items && numberPlays(items), [items]);
  const counts = countPlays(items ?? []);
  // 찾는 말을 거르기보다 먼저 봐서, 태그의 개수로 다른 카테고리에 있는지가 보인다.
  const found = numbered && searchPlays(numbered, query);
  const filtered = found && filterPlays(found, filter);
  const shown = filtered && arrangePlays(filtered, { statuses, sort, held, today: me.today });
  const searched = query.trim();
  const toast = useToast();
  const seenMutation = useSetPlaySeenMutation();
  // 볼 것을 체크해서 본 날을 묻는 동안만 있다.
  const [askingSeen, setAskingSeen] = useState<IPlayItem>();
  // 지난 날이 적힌 것의 체크를 풀지 묻는 동안만 있다.
  const [unchecking, setUnchecking] = useState<{ play: IPlayItem; seenOn: string }>();
  const hold = (play: IPlayItem) => setHeld(previous => (previous.has(play.id) ? previous : new Map(previous).set(play.id, play)));
  const regroup = () => setHeld(new Map());
  const clearFilters = () => {
    regroup();
    setFilter([]);
    setStatuses([]);
  };
  const fail = (reason: unknown) => toast(errorText(reason), "error");
  const check = (play: IPlayItem, seenOn: string, seenTime: string, restore?: { by: string | null; at: string | null }) => {
    hold(play);
    return seenMutation.mutateAsync({ id: play.id, seenOn, seenTime, restore });
  };
  const clear = (play: IPlayItem, seenOn: string) => {
    hold(play);
    return seenMutation.mutateAsync({ id: play.id, seenOn: null, shownOn: seenOn });
  };
  const see = async (play: IPlayItem, seenOn: string, seenTime: string) => {
    await check(play, seenOn, seenTime);
    toast("놀도감 한 칸을 채웠어요! 누르면 되돌려요", "success", <ConfettiIcon className="size-6" />, () => {
      clear(play, seenOn)
        .then(() => toast("되돌렸어요"))
        .catch(fail);
    });
  };
  const uncheck = async (play: IPlayItem, seenOn: string) => {
    await clear(play, seenOn);
    toast("볼 것으로 바꿨어요. 누르면 되돌려요", "light", undefined, () => {
      check(play, seenOn, play.seenTime ?? "", { by: play.seenBy ?? null, at: play.seenAt ?? null })
        .then(() => toast("되돌렸어요"))
        .catch(fail);
    });
  };
  // 묻는 사이에 상대가 날을 고쳐서 막혔으면 창에도 바뀐 날을 보여 준다. 그대로 두면 다시 눌러도 옛 날을 보내서 계속 막힌다.
  const uncheckAsked = async (play: IPlayItem, seenOn: string) => {
    try {
      await uncheck(play, seenOn);
    } catch (reason) {
      const latest = (await playsQuery.refetch()).data?.items.find(each => each.id === play.id);
      if (latest?.seenOn) setUnchecking({ play: latest, seenOn: latest.seenOn });
      throw reason;
    }
  };
  const toggleSeen = (play: IPlayItem) => {
    if (play.seenOn === null) setAskingSeen(play);
    // 오늘 체크한 것은 풀어도 다시 체크하면 그대로지만, 지난 날은 토스트가 사라지면 되살릴 곳이 없다.
    else if (play.seenOn === me.today) uncheck(play, play.seenOn).catch(fail);
    else setUnchecking({ play, seenOn: play.seenOn });
  };
  const focusPlay = useFocusItem({
    id: focusItemId,
    param: "item",
    query: playsQuery,
    stateOf: id => (!items ? "loading" : !items.some(play => play.id === id) ? "missing" : shown?.some(({ play }) => play.id === id) ? "shown" : "hidden"),
    reveal: () => {
      clearFilters();
      setQuery("");
    },
    onMissing: () => {
      if (!playsQuery.isError) toast("지워진 기록이에요");
    },
    elementId: playElementId,
  });

  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader
        end={
          <Button variant="primary" onClick={() => setEditing(null)}>
            추가
          </Button>
        }
      >
        <BackTitle title="놀도감" onBack={goBack} />
      </PageHeader>
      {numbered === undefined && <LoadState query={playsQuery} />}
      {numbered && found && filtered && shown && (
        <>
          {counts.all > 0 && (
            <FilterTags
              label="카테고리로 걸러 보기, 여러 개 고를 수 있음"
              tags={CATEGORY_TAGS}
              total={found.length}
              counts={countPlays(found)}
              value={filter}
              onChange={next => {
                regroup();
                setFilter(next);
              }}
            />
          )}
          <DexSummary
            title="같이 본 것"
            done={countSeen(numbered)}
            total={counts.all}
            caption={
              counts.all === 0
                ? `${josa(partnerName, "과", "와")} 보고 싶거나 본 영화, 시리즈, 공연, 전시회를 하나씩 추가해 봐요.`
                : playsCaption(numbered, me.today)
            }
            colors={colors}
            partnerName={partnerName}
          />
          {counts.all > 0 && (
            <div className="mt-3 flex items-center gap-2">
              <input
                type="search"
                value={query}
                enterKeyHint="search"
                placeholder="제목, 메모, 장소로 찾기"
                onChange={event => {
                  regroup();
                  setQuery(event.target.value);
                }}
                className="h-10 min-w-0 flex-1 rounded-full border border-line bg-card px-4 text-[0.95rem] outline-none placeholder:text-muted/70 focus:border-ink/40"
              />
              <DexArrangeButton
                sort={sort}
                sortNotes={SORT_NOTES}
                onSortChange={next => {
                  regroup();
                  setSort(next);
                }}
                options={STATUS_OPTIONS}
                statuses={statuses}
                onStatusesChange={next => {
                  regroup();
                  setStatuses(next);
                }}
                counts={countPlayStatuses(filtered, me.today)}
                shownCount={shown.length}
              />
            </div>
          )}
          {counts.all > 0 && shown.length === 0 && (
            <p className={cx("pt-16 text-center break-keep text-muted", found.length === 0 || searched === "" ? "pb-16" : "pb-1")}>
              {found.length === 0
                ? `“${searched}”에 맞는 기록이 없어요.`
                : searched !== ""
                  ? `${playFilterLabel(statuses, filter)}에는 ${quotedJosa(searched, "이", "가")} 없어요.`
                  : filtered.length === 0
                    ? `아직 추가한 ${josa(filter.map(id => playCategoryOf(id).label).join(", "), "이", "가")} 없어요.`
                    : `${statuses.includes("unplanned") ? "" : "아직 "}${josa(playFilterLabel(statuses, filter), "이", "가")} 없어요.`}
            </p>
          )}
          <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {shown.map(({ play, isStale }) => (
              <li key={play.id} id={playElementId(play.id)} className="[--flash-radius:1rem]">
                <PlayCard
                  play={play}
                  isStale={isStale}
                  today={me.today}
                  author={play.authorId === me.user.id ? { mine: colors.mine } : { partner: colors.partner }}
                  authorLabel={play.authorId === me.user.id ? "내가 추가함" : `${josa(partnerName, "이", "가")} 추가함`}
                  onOpen={() => setEditing(play)}
                  onViewPoster={() => setViewingPosterId(play.id)}
                  isToggling={seenMutation.isPending && seenMutation.variables.id === play.id}
                  onToggleSeen={() => toggleSeen(play)}
                />
              </li>
            ))}
          </ul>
          {searched !== "" && found.length > shown.length && (
            <div className="flex justify-center pt-4">
              <Button onClick={clearFilters}>전체에서 {found.length}개 보기</Button>
            </div>
          )}
        </>
      )}
      {askingSeen && (
        <DayPrompt
          title="언제 봤어요?"
          name={askingSeen.title}
          dayLabel="같이 본 날"
          confirmLabel="봤어요"
          today={me.today}
          defaultDay={defaultSeenOf(askingSeen, me.today).day}
          defaultTime={defaultSeenOf(askingSeen, me.today).time}
          onClose={() => setAskingSeen(undefined)}
          onPick={(seenOn, seenTime) => {
            haptic("success");
            see(askingSeen, seenOn, seenTime).catch(fail);
            setAskingSeen(undefined);
          }}
        />
      )}
      {unchecking && (
        <ConfirmDialog
          title="볼 것으로 바꿀까요?"
          description={`“${unchecking.play.title}”의 본 날 ${formatEatenDay(unchecking.seenOn, me.today)}이 지워져요.${unchecking.play.schedules?.some(each => each.fromSeen) ? " 그날 캘린더에 넣은 일정도 같이 지워져요." : ""}`}
          confirmLabel="바꾸기"
          cancelLabel="그대로 두기"
          workingLabel="바꾸는 중"
          onConfirm={() => uncheckAsked(unchecking.play, unchecking.seenOn)}
          onClose={() => setUnchecking(undefined)}
        />
      )}
      {viewingPlay?.poster && (
        <PhotoSwapViewer
          image={{ id: viewingPlay.poster.id, url: viewingPlay.poster.url, fileName: `운명의실-${viewingPlay.title}.jpg` }}
          title={viewingPlay.title}
          side={POSTER_SIDE}
          doneText="포스터를 바꿨어요"
          tooBigText="포스터는 20MB까지 올릴 수 있어요."
          isUploading={swapPosterMutation.isPending}
          onUpload={file => swapPosterMutation.mutateAsync({ id: viewingPlay.id, file })}
          onClose={() => setViewingPosterId(undefined)}
        />
      )}
      {editing !== undefined && (
        <PlayEditor
          key={editing?.id ?? "new"}
          item={editing}
          me={me}
          canSearchMovies={hasPremiumLevel(me.user, "super")}
          onClose={() => setEditing(undefined)}
          onSaved={editing ? undefined : play => focusPlay(play.id)}
        />
      )}
    </main>
  );
};

/** 놀도감 카드 하나. 카드를 누르면 수정 창을 열고, 오른쪽 아래 체크는 창을 열지 않고 봤는지만 바꾼다 */
const PlayCard = ({
  play,
  isStale,
  today,
  author,
  authorLabel,
  isToggling,
  onOpen,
  onViewPoster,
  onToggleSeen,
}: {
  play: INumberedPlay;
  isStale: boolean;
  today: string;
  /** PersonDots에 넘길 추가한 사람의 색 */
  author: { mine?: string; partner?: string };
  authorLabel: string;
  isToggling: boolean;
  onOpen: () => void;
  onViewPoster: () => void;
  onToggleSeen: () => void;
}) => {
  const category = playCategoryOf(play.category);
  const isSeen = play.seenOn !== null;
  const next = nextScheduleOf(play, today);

  const categoryBadge = (
    <span
      className="absolute top-1 left-1 rounded-full px-1.5 py-px text-[0.75rem] leading-snug font-bold"
      style={{ background: category.color, color: onColorOf(category.color) }}
    >
      {category.label}
    </span>
  );
  return (
    // 버튼 안에 버튼을 넣을 수 없어서 카드를 여는 버튼을 카드 전체에 투명하게 깔고, 포스터와 체크는 그 위에 겹쳐 둔다.
    <div className={cx("relative isolate size-full transition-opacity", isStale && "opacity-40")}>
      <div
        className={cx(
          "flex size-full flex-col rounded-2xl border p-1.5 has-[[data-open]:hover]:border-ink/30 has-[[data-open]:active]:opacity-60",
          isSeen ? "border-line bg-card" : "border-dashed border-ink/20",
        )}
      >
        <button type="button" data-open aria-label={`${play.title} 열기`} onClick={onOpen} className="absolute inset-0 z-[1] rounded-2xl" />
        <span className="flex items-center justify-between px-1 pb-1">
          <span className="font-sans text-[0.7rem] text-muted tabular-nums">{formatFoodNo(play.no)}</span>
          {/* PersonDots가 붙이는 "나 남김" 대신 아래 글의 "추가함"으로 읽히게 숨긴다. */}
          <span aria-hidden>
            <PersonDots {...author} />
          </span>
          <span className="sr-only">{authorLabel}</span>
        </span>
        {play.poster ? (
          <button
            type="button"
            aria-label={`${play.title} 포스터 크게 보기`}
            onClick={onViewPoster}
            className={cx(PICTURE, "z-[2] active:opacity-60")}
            style={{ background: `${category.color}26` }}
          >
            {/* 볼 것은 포스터를 흐리게 두어 빈칸처럼 보이게 한다. */}
            <img src={play.poster.thumbUrl} alt="" loading="lazy" className={cx("size-full object-cover", !isSeen && "opacity-40 grayscale")} />
            {categoryBadge}
          </button>
        ) : (
          <span className={PICTURE} style={{ background: `${category.color}26` }}>
            <PlayCategoryIcon category={play.category} className={cx("size-10", isSeen ? "opacity-80" : "opacity-40 grayscale")} />
            {categoryBadge}
          </span>
        )}
        <span className={cx("mt-1.5 line-clamp-2 px-1 text-[0.85rem] leading-snug font-bold break-keep", !isSeen && "text-muted")}>{play.title}</span>
        {/* 오른쪽 아래 체크 자리를 비워 둔다. */}
        <span className="mt-auto px-1 pt-0.5 pr-6.5 pb-0.5 text-[0.72rem] break-keep text-muted">{play.seenOn ? formatCardDay(play.seenOn, today) : !next ? "볼 것" : next.repeats ? "일정 있음" : `${formatCardDay(next.startsOn, today)} 예정`}</span>
      </div>
      <span className="absolute right-1 bottom-1 z-[2]">
        <button
          type="button"
          aria-pressed={isSeen}
          aria-label={`${play.title} 봤어요`}
          disabled={isToggling}
          onClick={onToggleSeen}
          className={cx("flex size-8 items-center justify-center rounded-full enabled:active:scale-90 disabled:opacity-60", TAP_AREA)}
        >
          <DexCheck isOn={isSeen} />
        </button>
      </span>
    </div>
  );
};

/** item이 null이면 새로 추가하고, 있으면 고치거나 지운다. 포스터는 저장을 눌러야 올라가거나 빠진다. 슈퍼 프리미엄은 영화와 시리즈를 TMDB에서 찾는다 */
export const PlayEditor = ({
  item,
  initialPlace,
  me,
  canSearchMovies,
  onClose,
  onShowPlace = showPlayPlace,
  onShowSchedule = showSchedule,
  onSaved,
}: {
  item: IPlayItem | null;
  /** 새로 추가할 때 채워 둘 장소. 지도에서 장소를 먼저 고르고 추가할 때 쓴다 */
  initialPlace?: IPlace;
  me: IMe;
  canSearchMovies: boolean;
  onClose: () => void;
  onShowPlace?: (play: IPlayItem) => void;
  onShowSchedule?: (schedule: IPlaySchedule) => void;
  /** 기록과 포스터까지 다 저장한 뒤 창을 닫기 바로 전에 부른다 */
  onSaved?: (play: IPlayItem) => void;
}) => {
  const { today } = me;
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [initial] = useState(() => {
    const seen = item?.seenOn ? { day: item.seenOn, time: item.seenTime ?? "" } : defaultSeenOf(item ?? {}, today);
    const watching = editableWatchOf(item ?? {}, today);
    return {
      category: item?.category ?? ("movie" as const),
      title: item?.title ?? "",
      memo: item?.memo ?? "",
      status: (item ? item.seenOn !== null : lastNewPlaySeen(me.user.id)) ? ("seen" as const) : ("wish" as const),
      seenOn: seen.day,
      seenTime: seen.time,
      place: item ? (item.place ?? null) : (initialPlace ?? null),
      watching,
      watch: watching && { day: watching.startsOn, time: watching.startTime ?? "" },
    };
  });
  const [category, setCategory] = useState<TPlayCategory>(initial.category);
  const [title, setTitle] = useState(initial.title);
  const [memo, setMemo] = useState(initial.memo);
  // 적던 메모를 다 지웠다고 칸이 사라지지 않게, 한 번 펼치면 펼친 채로 둔다.
  const [isMemoOpen, setIsMemoOpen] = useState(initial.memo !== "");
  const [place, setPlace] = useState<IPlace | null>(initial.place);
  const pendingPlace = usePendingPlace();
  // 보러 갈 날과 시각. undefined면 칸을 접어 둔 것이다. 이미 이은 일정이면 그 일정의 날로 채워서 여기서 바로 고친다.
  const [watch, setWatch] = useState(initial.watch);
  const [isWatchTouched, setIsWatchTouched] = useState(false);
  const showOnMapMutation = useShowPlayOnMapMutation();
  const [status, setStatus] = useState<"wish" | "seen">(initial.status);
  const [seenOn, setSeenOn] = useState(initial.seenOn);
  const [seenTime, setSeenTime] = useState(initial.seenTime);
  const [picked, setPicked] = useState<{ file: File; url: string }>();
  // TMDB 검색에서 고른 영화나 시리즈의 포스터. 저장할 때 서버가 TMDB에서 받아 저장한다.
  const [tmdbPoster, setTmdbPoster] = useState<{ path: string; url: string }>();
  const [movieQuery, setMovieQuery] = useState<string>();
  const [isPosterRemoved, setIsPosterRemoved] = useState(false);
  // 포스터가 있으면 맨 위에 보여 준다. 창을 연 뒤에 포스터를 넣거나 빼도 자리가 옮겨 가지 않게 열 때 한 번만 정한다.
  const [isPosterFirst] = useState(() => Boolean(item?.poster));
  // 기록은 저장됐는데 포스터만 실패했을 때, 다시 저장하면 새로 추가하지 않고 그 기록을 고친다.
  const [savedId, setSavedId] = useState(item?.id);
  // 창을 연 때나 이 창에서 마지막으로 저장한 때. 목록을 다시 받아도 바꾸지 않아서, 상대가 고친 것을 모르고 덮어쓰면 서버가 막는다.
  const baseUpdatedAtRef = useRef(item?.updatedAt);
  const saveMutation = useSavePlayMutation();
  const scheduleMutation = useSaveScheduleMutation();
  const findSchedule = useFindSchedule();
  const uploadPosterMutation = useUploadPlayPosterMutation();
  const deletePosterMutation = useDeletePlayPosterMutation();
  const tmdbPosterMutation = usePutPlayTMDBPosterMutation();
  const deleteMutation = useDeletePlayMutation();
  const isBusy =
    saveMutation.isPending || scheduleMutation.isPending || uploadPosterMutation.isPending || tmdbPosterMutation.isPending || deletePosterMutation.isPending || deleteMutation.isPending;
  const latest = usePlays().data?.items.find(play => play.id === savedId);
  const isChangedByOther = !isBusy && isChangedSince(baseUpdatedAtRef.current, latest?.updatedAt);
  const movieKind: TMovieKind | undefined = category === "movie" ? "movie" : category === "series" ? "tv" : undefined;
  const isMovieSearchOn = canSearchMovies && movieKind !== undefined;
  const movieLabel = playCategoryOf(category).label;
  const [isConverting, setIsConverting] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!picked) return;
    return () => URL.revokeObjectURL(picked.url);
  }, [picked]);

  const keptPoster = isPosterRemoved ? null : (item?.poster ?? null);
  const posterUrl = picked?.url ?? tmdbPoster?.url ?? keptPoster?.url;
  const isSeen = status === "seen";
  const checkedBy = item?.seenOn ? checkedLabel({ by: item.seenBy, at: item.seenAt }, me) : undefined;
  const canSave = cleanPlayTitle(title) !== "" && (isSeen ? seenOn !== "" : watch?.day !== "") && !isBusy && !isConverting;
  const isWatchDirty = watch?.day !== initial.watch?.day || watch?.time !== initial.watch?.time;
  const isDirty =
    category !== initial.category ||
    title !== initial.title ||
    memo !== initial.memo ||
    status !== initial.status ||
    seenOn !== initial.seenOn ||
    seenTime !== initial.seenTime ||
    place !== initial.place ||
    isWatchDirty ||
    pendingPlace.isWritten ||
    picked !== undefined ||
    tmdbPoster !== undefined ||
    isPosterRemoved;
  const [askDiscard, discardDialog] = useDiscardConfirm(isDirty);

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    setIsConverting(true);
    setError(undefined);
    try {
      const ready = await shrinkPhoto(isHeicFile(file) ? await heicToJpeg(file) : file, POSTER_SIDE);
      if (ready.size > PHOTO_MAX_BYTES) throw new Error("포스터는 20MB까지 올릴 수 있어요.");
      setPicked({ file: ready, url: URL.createObjectURL(ready) });
      setTmdbPoster(undefined);
      haptic("soft");
    } catch (reason) {
      haptic("warning");
      setError(errorText(reason));
    } finally {
      setIsConverting(false);
    }
  };

  const saveWatch = async (saved: IPlayItem) => {
    if (!watch || isSeen) return;
    const { watching } = initial;
    // 그사이 상대가 일정을 고쳤을 수 있어서 지금 일정을 다시 받아, 이 창에서 바꾼 것만 옮긴다.
    const current = watching && (await findSchedule(watching.id));
    if (current) {
      const input = movedWatchOf(toScheduleInput(current), { ...initial, day: watching.startsOn, time: watching.startTime ?? "" }, { title: saved.title, place: saved.place, ...watch });
      if (input) await scheduleMutation.mutateAsync({ id: current.id, input, baseUpdatedAt: current.updatedAt });
      return;
    }
    // 상대가 지운 일정은 날을 새로 고쳤을 때만 다시 만든다.
    if (!watching || isWatchDirty) await scheduleMutation.mutateAsync({ input: watchScheduleOf(saved, watch.day, watch.time) });
  };

  const save = async () => {
    if (!canSave) return;
    setError(undefined);
    if (pendingPlace.askBeforeSave()) {
      haptic("warning");
      return;
    }
    const input = { title: cleanPlayTitle(title), category, memo: memo.trim(), seenOn: isSeen ? seenOn : null, seenTime: isSeen ? seenTime : "", place };
    try {
      const saved = await saveMutation.mutateAsync({ id: savedId, input, baseUpdatedAt: baseUpdatedAtRef.current });
      setSavedId(saved.id);
      baseUpdatedAtRef.current = saved.updatedAt;
      try {
        if (picked) baseUpdatedAtRef.current = (await uploadPosterMutation.mutateAsync({ id: saved.id, file: picked.file })).updatedAt;
        else if (tmdbPoster) baseUpdatedAtRef.current = (await tmdbPosterMutation.mutateAsync({ id: saved.id, posterPath: tmdbPoster.path })).updatedAt;
        else if (isPosterRemoved && saved.poster) baseUpdatedAtRef.current = (await deletePosterMutation.mutateAsync(saved.id)).updatedAt;
      } catch (reason) {
        throw new Error(`기록은 저장했는데 포스터를 ${picked || tmdbPoster ? "올리지" : "빼지"} 못했어요. ${errorText(reason)}`);
      }
      // 일정은 맨 뒤에 만든다. 앞에서 실패해 다시 저장해도 같은 일정이 두 번 생기지 않는다.
      try {
        await saveWatch(saved);
      } catch (reason) {
        throw new Error(`기록은 저장했는데 일정을 ${initial.watching ? "수정하지" : "등록하지"} 못했어요. ${errorText(reason)}`);
      }
      if (!item) rememberNewPlaySeen(me.user.id, isSeen);
      const addsWatch = watch !== undefined && !isSeen && !initial.watching;
      toast(item ? (addsWatch ? "수정하고 캘린더에도 등록했어요" : "수정했어요") : isSeen || addsWatch ? "놀도감과 캘린더에 추가했어요" : "놀도감에 추가했어요");
      onSaved?.(saved);
      onClose();
    } catch (reason) {
      haptic("error");
      setError(errorText(reason));
    }
  };

  const pickMovie = (movie: IMovie) => {
    haptic("selection");
    setTitle(cleanPlayTitle(movie.title).slice(0, TITLE_MAX));
    setMovieQuery(undefined);
    if (movie.posterPath && movie.posterUrl) {
      setPicked(undefined);
      setIsPosterRemoved(false);
      setTmdbPoster({ path: movie.posterPath, url: movie.posterUrl });
    }
  };

  const remove = async (id: string) => {
    await deleteMutation.mutateAsync(id);
    toast("지웠어요");
    onClose();
  };

  const { main: mainSchedule, others: otherSchedules } = editorSchedulesOf(item ?? { seenOn: null }, isSeen, today);
  const openSchedule = (schedule: IPlaySchedule) =>
    askDiscard(() => {
      onClose();
      onShowSchedule(schedule);
    });
  const showScheduleButton = mainSchedule && (
    <Button size="sm" variant="ghost" onClick={() => openSchedule(mainSchedule)}>
      일정 보기
    </Button>
  );

  const posterField = (
    <>
      {posterUrl ? (
        <div className="flex items-end gap-3">
          <img src={posterUrl} alt="포스터" className="aspect-[2/3] w-28 rounded-xl bg-line object-cover" />
          <div className="flex gap-1.5">
            <Button size="sm" disabled={isConverting} onClick={() => fileRef.current?.click()}>
              {isConverting ? "바꾸는 중" : "바꾸기"}
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setPicked(undefined);
                setTmdbPoster(undefined);
                setIsPosterRemoved(true);
              }}
            >
              빼기
            </Button>
          </div>
        </div>
      ) : (
        <AddBox label="포스터 한 장" workingLabel={isConverting ? "포스터 바꾸는 중" : undefined} onClick={() => fileRef.current?.click()} />
      )}
      <input
        ref={fileRef}
        type="file"
        accept={PHOTO_ACCEPT}
        hidden
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          void pickFile(file);
        }}
      />
    </>
  );

  return (
    <Modal label={item ? "놀도감 수정하기" : "놀도감에 추가"} title={item ? "놀도감 수정하기" : "놀도감에 추가"} isDirty={isDirty} onClose={onClose}>
      <form
        className={FORM_STACK}
        onSubmit={event => {
          event.preventDefault();
          void save();
        }}
      >
        {isPosterFirst && posterField}
        {/* 카테고리에 따라 제목 옆의 찾기 버튼과 예시가 달라져서 먹도감과 달리 제목보다 먼저 고른다. */}
        <PlayCategorySelect
          value={category}
          onChange={next => {
            setCategory(next);
            setMovieQuery(undefined);
          }}
        />
        <div className="flex gap-1.5">
          <label className="flex min-w-0 flex-1 flex-col">
            <span className="sr-only">제목</span>
            <input
              autoFocus={!item}
              value={title}
              maxLength={TITLE_MAX}
              enterKeyHint={isMovieSearchOn ? "search" : "next"}
              placeholder={PLACEHOLDERS[category]}
              autoComplete="off"
              onChange={event => setTitle(event.target.value)}
              // 영화나 시리즈 찾기를 쓸 수 있으면 엔터로 다음 칸에 가지 않고 찾는다.
              onKeyDown={event => {
                if (!isMovieSearchOn) return focusNextOnEnter(event);
                if (!isEnterToHandle({ key: event.key, isComposing: event.nativeEvent.isComposing, keyCode: event.keyCode })) return;
                event.preventDefault();
                if (cleanPlayTitle(title) !== "") setMovieQuery(cleanPlayTitle(title));
              }}
              className={cx(FIELD, "h-12 font-bold")}
            />
          </label>
          {isMovieSearchOn && (
            <Button className="h-12" disabled={cleanPlayTitle(title) === ""} onClick={() => setMovieQuery(cleanPlayTitle(title))}>
              {movieLabel} 찾기
            </Button>
          )}
        </div>
        {isMovieSearchOn && movieKind && movieQuery && (
          <MovieResults query={movieQuery} kind={movieKind} label={movieLabel} onPick={pickMovie} onClose={() => setMovieQuery(undefined)} />
        )}
        <Segmented
          isWide
          label="봤는지"
          options={[
            { id: "wish", label: "볼 것" },
            { id: "seen", label: "본 것" },
          ]}
          value={status}
          onChange={next => {
            haptic("selection");
            setStatus(next);
          }}
        />
        {isSeen && (
          <FormField label="같이 본 날" note={item?.seenOn ? checkedBy : "캘린더에도 등록해요."} action={showScheduleButton}>
            <DayTimeFields
              dayLabel="같이 본 날"
              timeLabel="같이 본 시각"
              day={seenOn}
              time={seenTime}
              max={today}
              onChange={next => {
                if (next.day !== undefined) setSeenOn(next.day);
                if (next.time !== undefined) setSeenTime(next.time);
              }}
            />
            <KoreanTimeNote />
          </FormField>
        )}
        {otherSchedules.length > 0 && (
          <div className="flex flex-col gap-1.5">
            {otherSchedules.map(schedule => (
              <LinkedNote
                key={schedule.id}
                icon={<ScheduleDoodleIcon className="size-[1.15rem]" />}
                kind={schedule.repeats ? "반복 일정" : [formatEatenDay(schedule.startsOn, today), schedule.startTime && formatClock(schedule.startTime)].filter(Boolean).join(" ")}
                name={schedule.title}
                onOpen={() => openSchedule(schedule)}
              />
            ))}
          </div>
        )}
        <AddBoxes>
          {!isSeen &&
            (watch ? (
              <FormField
                label="보러 갈 날"
                note={initial.watching ? `캘린더의 “${initial.watching.title}” 일정도 같이 바뀌어요.` : "캘린더에 함께하는 일정으로 등록해요."}
                action={showScheduleButton}
                takesFocus={isWatchTouched}
                // 이미 등록한 일정은 여기서 지우지 않고 일정 창에서 지운다.
                onRemove={initial.watching ? undefined : () => setWatch(undefined)}
              >
                <DayTimeFields
                  dayLabel="보러 갈 날"
                  timeLabel="보러 갈 시각"
                  day={watch.day}
                  time={watch.time}
                  min={today}
                  onChange={next => setWatch({ ...watch, ...next })}
                />
                <KoreanTimeNote />
              </FormField>
            ) : (
              <AddBox
                label="보러 갈 날"
                autoFocus={isWatchTouched}
                onClick={() => {
                  setIsWatchTouched(true);
                  setWatch({ day: today, time: "" });
                }}
              />
            ))}
          <PlaceField
            label={isSeen ? "본 곳" : "보러 갈 곳"}
            place={place}
            replant={
              item?.mapHidden && place === initial.place && !showOnMapMutation.isSuccess
                ? {
                    isPending: showOnMapMutation.isPending,
                    onClick: () =>
                      showOnMapMutation.mutate(item.id, {
                        onSuccess: () => toast("지도에 다시 꽂았어요"),
                        onError: reason => setError(errorText(reason)),
                      }),
                  }
                : undefined
            }
            // 저장한 장소만 지도에 있어서, 고치는 중인 장소는 저장해야 지도에서 볼 수 있다.
            onShowOnMap={
              item && place === initial.place
                ? () =>
                    askDiscard(() => {
                      // 놀도감 화면은 지도 밑에 살아 있어서, 이 창을 열어 둔 채 가면 앱이 팝업이 떠 있다고 보고 지도 손짓을 막는다.
                      onClose();
                      onShowPlace(item);
                    })
                : undefined
            }
            pending={pendingPlace.field}
            pendingNote={place ? "안 고르면 원래 장소로 둬요." : `안 고르면 장소 없이 ${item ? "수정해요" : "추가해요"}.`}
            onChange={setPlace}
          />
          {!isPosterFirst && posterField}
          {isMemoOpen ? (
            <FormField label="한 줄 메모">
              <input
                autoFocus={initial.memo === ""}
                value={memo}
                maxLength={MEMO_MAX}
                enterKeyHint="next"
                aria-label="한 줄 메모"
                placeholder="예: 쿠키 영상 두 개 다 보고 나옴"
                onChange={event => setMemo(event.target.value)}
                onKeyDown={focusNextOnEnter}
                className={cx(FIELD, "h-12")}
              />
            </FormField>
          ) : (
            <AddBox label="한 줄 메모" onClick={() => setIsMemoOpen(true)} />
          )}
        </AddBoxes>
        {isChangedByOther ? <ChangedNote what="이 기록을" /> : error && <p className="text-[0.85rem] break-keep text-thread">{error}</p>}
        <div className="flex items-center justify-end gap-1">
          {item && (
            <Button variant="ghost" className="mr-auto" onClick={() => setIsConfirming(true)}>
              지우기
            </Button>
          )}
          <Button type="submit" variant="primary" disabled={!canSave}>
            {isBusy ? (item ? "수정하는 중" : "추가하는 중") : item ? "수정하기" : "추가"}
          </Button>
        </div>
      </form>
      {isConfirming && item && (
        <ConfirmDialog
          title="이 기록을 놀도감에서 지울까요?"
          description={removalText([item.seenOn !== null && "본 날", item.poster !== null && "포스터", item.memo !== "" && "메모", Boolean(item.place) && "장소", item.schedules?.some(each => each.fromSeen) === true && "본 날의 일정"])}
          confirmLabel="지우기"
          workingLabel="지우는 중"
          onConfirm={() => remove(item.id)}
          onClose={() => setIsConfirming(false)}
        />
      )}
      {discardDialog}
    </Modal>
  );
};

/** TMDB 검색 결과. 고르면 제목과 포스터를 채운다. TMDB 약관이 요구하는 출처 문구를 아래에 둔다 */
const MovieResults = ({
  query,
  kind,
  label,
  onPick,
  onClose,
}: {
  query: string;
  kind: TMovieKind;
  label: string;
  onPick: (movie: IMovie) => void;
  onClose: () => void;
}) => {
  const search = useMovieSearch(query, kind);
  const movies = search.data?.movies;
  return (
    <section aria-label={`${label} 찾기 결과`} className="-mt-2 rounded-2xl border border-line bg-card">
      <div className="flex items-center justify-between px-3 pt-2 text-[0.8rem] text-muted">
        <span className="min-w-0 truncate">
          “{query}” 찾은 {label}
        </span>
        <Button size="sm" variant="ghost" className="-my-1 -mr-2" onClick={onClose}>
          닫기
        </Button>
      </div>
      {!movies && <LoadState query={search} loadingText="찾는 중" className="px-3 py-4 text-[0.9rem]" />}
      {movies?.length === 0 && <p className="px-3 py-4 text-center text-[0.9rem] text-muted">찾은 {label}가 없어요</p>}
      {movies && movies.length > 0 && (
        <ul className="max-h-64 overflow-y-auto px-1.5 py-1">
          {movies.map(movie => (
            <li key={movie.id}>
              <button type="button" onClick={() => onPick(movie)} className="flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left hover:bg-line/40 active:opacity-60">
                {movie.posterUrl ? (
                  <img src={movie.posterUrl} alt="" loading="lazy" className="aspect-[2/3] w-10 shrink-0 rounded-md bg-line object-cover" />
                ) : (
                  <span aria-hidden className="aspect-[2/3] w-10 shrink-0 rounded-md bg-line" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.9rem] font-bold">{movie.title}</span>
                  <span className="block truncate text-[0.75rem] text-muted">
                    {[movie.releaseDate.slice(0, 4), movie.originalTitle !== movie.title && movie.originalTitle].filter(Boolean).join(" · ") || (kind === "tv" ? "방영 정보 없음" : "개봉 정보 없음")}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="border-t border-line px-3 py-1.5 text-[0.7rem] break-keep text-muted">
        {label} 정보와 포스터는 TMDB에서 가져와요. This product uses the TMDB API but is not endorsed or certified by TMDB.
      </p>
    </section>
  );
};
