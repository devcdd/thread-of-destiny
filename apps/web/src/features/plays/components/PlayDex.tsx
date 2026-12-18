import { useEffect, useMemo, useRef, useState } from "react";
import { type IMovie, type IPlayItem, type TMovieKind, type TPlayCategory } from "@/features/plays/api";
import { type IMe } from "@/shared/api/types";
import {
  arrangePlays,
  cleanPlayTitle,
  countPlays,
  countSeen,
  countThisYear,
  filterPlays,
  togglePlayCategory,
  numberPlays,
  PLAY_CATEGORIES,
  playCategoryOf,
  lastNewPlaySeen,
  rememberNewPlaySeen,
  searchPlays,
  type INumberedPlay,
  type TPlayFilter,
  type TPlaySeenFilter,
} from "@/features/plays/plays";
import { formatEatenDay, formatFoodNo } from "@/features/foods/foods";
import {
  useDeletePlayMutation,
  useDeletePlayPosterMutation,
  usePutPlayTMDBPosterMutation,
  useSavePlayMutation,
  useSetPlaySeenMutation,
  useUploadPlayPosterMutation,
} from "@/features/plays/mutations";
import { useMovieSearch, usePlays } from "@/features/plays/queries";
import { PlayCategoryIcon } from "./PlayCategoryIcon";
import { PlayCategorySelect } from "./PlayCategorySelect";
import { SeenFilterSelect } from "./SeenFilterSelect";
import { isSuperPremium } from "@/shared/lib/premium";
import { haptic } from "@/shared/lib/haptics";
import { heicToJpeg, isHeicFile } from "@/shared/lib/heic";
import { josa } from "@/shared/lib/josa";
import { focusNextOnEnter, isEnterToHandle } from "@/shared/lib/keyboard";
import { POSTER_SIDE, shrinkPhoto } from "@/shared/lib/resizePhoto";
import { BackTitle, goBackOr, PageHeader } from "@/shared/ui/PageHeader";
import { PHOTO_ACCEPT, PHOTO_MAX_BYTES } from "@/features/diary/components/Photos";
import { useToast } from "@/shared/ui/Toast";
import { Button, cx, DateInput, Modal, TAP_AREA, TAP_AREA_ROW } from "@/shared/ui/ui";
import { errorText } from "@/shared/lib/errorText";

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

interface IColors {
  mine: string;
  partner: string;
}

/** 두 사람이 같이 보고 싶거나 본 영화, 시리즈, 공연, 전시회를 포스터와 함께 모으는 도감. 카드의 체크로 봤는지를 바로 바꾼다 */
export const PlayDex = ({ me, colors }: { me: IMe; colors: IColors }) => {
  const playsQuery = usePlays();
  const items = playsQuery.data?.items;
  const error = playsQuery.error?.message;
  const [filter, setFilter] = useState<TPlayCategory[]>([]);
  const [query, setQuery] = useState("");
  const [seenFilter, setSeenFilter] = useState<TPlaySeenFilter[]>([]);
  // 이 화면에서 체크를 바꾼 카드의 id와 바꾸기 전 본 날. 거르기나 찾는 말을 바꾸면 비워서 그때 다시 정렬한다.
  const [held, setHeld] = useState<ReadonlyMap<string, string | null>>(new Map());
  // undefined면 닫혀 있고, null이면 새로 남기고, 항목이면 그것을 고친다.
  const [editing, setEditing] = useState<IPlayItem | null>();
  const partnerName = me.partner?.nickname ?? "상대";
  const numbered = useMemo(() => items && numberPlays(items), [items]);
  const counts = countPlays(items ?? []);
  const filtered = numbered && filterPlays(numbered, filter);
  const shown = filtered && arrangePlays(searchPlays(filtered, query), seenFilter, held);
  const [askingSeen, setAskingSeen] = useState<{ play: IPlayItem; pick: (seenOn: string) => void }>();
  const hold = (play: IPlayItem) => setHeld(previous => (previous.has(play.id) ? previous : new Map(previous).set(play.id, play.seenOn)));
  const regroup = () => setHeld(new Map());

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
      {error && <p className="mt-4 text-center text-thread">{error}</p>}
      {numbered === undefined && !error && <p className="animate-[fade-in_200ms_400ms_both] py-16 text-center text-muted">불러오는 중</p>}
      {numbered && shown && (
        <>
          <CategoryTags
            counts={counts}
            value={filter}
            onChange={next => {
              regroup();
              setFilter(next);
            }}
          />
          <Summary total={counts.all} seen={countSeen(numbered)} thisYear={countThisYear(numbered, me.today)} partnerName={partnerName} />
          {counts.all > 0 && (
            <div className="mt-3 flex items-center gap-2">
              <input
                type="search"
                value={query}
                enterKeyHint="search"
                placeholder="제목이나 메모로 찾기"
                onChange={event => {
                  regroup();
                  setQuery(event.target.value);
                }}
                className="h-10 min-w-0 flex-1 rounded-full border border-line bg-card px-4 text-[0.95rem] outline-none placeholder:text-muted/70 focus:border-ink/40"
              />
              <SeenFilterSelect
                value={seenFilter}
                onChange={next => {
                  regroup();
                  setSeenFilter(next);
                }}
              />
            </div>
          )}
          {counts.all > 0 && filtered.length === 0 && (
            <p className="py-16 text-center break-keep text-muted">아직 담은 {josa(filter.map(id => playCategoryOf(id).label).join(", "), "이", "가")} 없어요.</p>
          )}
          {filtered.length > 0 && shown.length === 0 && (
            <p className="py-16 text-center break-keep text-muted">
              {query.trim() === "" ? `${seenFilter.includes("seen") ? "본" : "안 본"} 기록이 없어요.` : `“${query.trim()}”에 맞는 기록이 없어요.`}
            </p>
          )}
          <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {shown.map(({ play, isStale }) => (
              <li key={play.id}>
                <PlayCard
                  play={play}
                  isStale={isStale}
                  today={me.today}
                  authorColor={play.authorId === me.user.id ? colors.mine : colors.partner}
                  authorLabel={play.authorId === me.user.id ? "내가 추가함" : `${josa(partnerName, "이", "가")} 추가함`}
                  onOpen={() => setEditing(play)}
                  onHold={() => hold(play)}
                  onAskSeenOn={pick => setAskingSeen({ play, pick })}
                />
              </li>
            ))}
          </ul>
        </>
      )}
      {askingSeen && (
        <SeenOnPrompt
          play={askingSeen.play}
          today={me.today}
          onClose={() => setAskingSeen(undefined)}
          onPick={seenOn => {
            askingSeen.pick(seenOn);
            setAskingSeen(undefined);
          }}
        />
      )}
      {editing !== undefined && (
        <PlayEditor key={editing?.id ?? "new"} item={editing} today={me.today} canSearchMovies={isSuperPremium(me.user)} onClose={() => setEditing(undefined)} />
      )}
    </main>
  );
};

/** 위쪽 태그. 누르면 그 카테고리만 걸러 본다 */
/**
 * 카테고리는 여러 개 켤 수 있고, 아무것도 안 켜면 전체다.
 * 폰 너비에는 태그가 다 들어가지 않아서 옆으로 민다. 더 밀 수 있는 쪽 끝을 흐리게 해서 뒤에 태그가 더 있다고 알린다.
 */
const CategoryTags = ({
  counts,
  value,
  onChange,
}: {
  counts: Record<TPlayFilter, number>;
  value: TPlayCategory[];
  onChange: (next: TPlayCategory[]) => void;
}) => {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const measure = () => {
      const left = scroller.scrollLeft;
      setEdges({ start: left > 1, end: left + scroller.clientWidth < scroller.scrollWidth - 1 });
    };
    measure();
    scroller.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    return () => {
      scroller.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, []);

  const mask = `linear-gradient(to right, ${edges.start ? "transparent, black 1.5rem" : "black, black"}, ${edges.end ? "black calc(100% - 2.5rem), transparent" : "black, black"})`;

  return (
    <div
      ref={scrollerRef}
      role="group"
      aria-label="카테고리로 걸러 보기, 여러 개 고를 수 있음"
      style={{ maskImage: mask, WebkitMaskImage: mask }}
      className="mt-1 -mx-3 flex gap-1.5 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
    >
      {[{ id: "all" as const, label: "전체" }, ...PLAY_CATEGORIES].map(tag => {
        const isOn = tag.id === "all" ? value.length === 0 : value.includes(tag.id);
        return (
          <button
            key={tag.id}
            type="button"
            aria-pressed={isOn}
            onClick={event => {
              haptic("selection");
              onChange(tag.id === "all" ? [] : togglePlayCategory(value, tag.id));
              event.currentTarget.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
            }}
            className={cx(
              "flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[0.9rem] transition-colors",
              isOn ? "border-ink bg-ink text-paper" : "border-line bg-card text-muted hover:text-ink",
            )}
          >
            {tag.id !== "all" && <PlayCategoryIcon category={tag.id} className="-ml-0.5 size-[1.1rem]" />}
            {tag.label}
            <span className="tabular-nums opacity-70">{counts[tag.id]}</span>
          </button>
        );
      })}
    </div>
  );
};

const Summary = ({ total, seen, thisYear, partnerName }: { total: number; seen: number; thisYear: number; partnerName: string }) => {
  const caption =
    total === 0
      ? `${josa(partnerName, "과", "와")} 보고 싶거나 본 영화, 시리즈, 공연, 전시회를 하나씩 담아 봐요.`
      : seen === total
        ? `올해는 ${thisYear}개를 같이 봤어요.`
        : `올해는 ${thisYear}개를 같이 봤고, 볼 것이 ${total - seen}개 남았어요.`;
  return (
    <section className="mt-2 rounded-3xl border border-line bg-card px-5 py-4">
      <p className="flex items-baseline gap-1.5">
        <span className="font-bold">같이 본 것</span>
        <span className="ml-auto text-[1.4rem] leading-none font-bold tabular-nums">{seen}</span>
        <span className="text-muted tabular-nums">/ {total}</span>
      </p>
      <p className="mt-1.5 text-[0.85rem] break-keep text-muted">{caption}</p>
    </section>
  );
};

/**
 * 놀도감 카드 하나. 체크를 켜면 onAskSeenOn으로 본 날을 물은 뒤 바꾸고, 끄면 바로 바꾸며 되돌리기 토스트를 띄운다.
 * 체크를 바꾸기 전에 onHold를 불러서 화면이 이 카드의 자리를 지키게 한다
 */
const PlayCard = ({
  play,
  isStale,
  today,
  authorColor,
  authorLabel,
  onOpen,
  onHold,
  onAskSeenOn,
}: {
  play: INumberedPlay;
  isStale: boolean;
  today: string;
  authorColor: string;
  authorLabel: string;
  onOpen: () => void;
  onHold: () => void;
  onAskSeenOn: (pick: (seenOn: string) => void) => void;
}) => {
  const toast = useToast();
  const seenMutation = useSetPlaySeenMutation();
  const category = playCategoryOf(play.category);
  const isSeen = play.seenOn !== null;

  const setSeen = (seenOn: string | null) => {
    onHold();
    seenMutation.mutate({ id: play.id, seenOn }, { onError: reason => toast(errorText(reason), "error") });
  };

  const toggleSeen = () => {
    if (play.seenOn === null) {
      onAskSeenOn(seenOn => {
        haptic("success");
        setSeen(seenOn);
      });
      return;
    }
    const before = play.seenOn;
    setSeen(null);
    toast("본 날을 지웠어요. 누르면 되돌려요", "soft", undefined, () => setSeen(before));
  };

  return (
    // 체크는 카드를 여는 버튼 안에 넣을 수 없어서 카드 위에 겹쳐 둔다.
    <div className={cx("relative size-full transition-opacity", isStale && "opacity-40")}>
      <button
        type="button"
        onClick={onOpen}
        className={cx(
          "flex size-full flex-col rounded-2xl border p-1.5 text-left hover:border-ink/30 active:opacity-60",
          isSeen ? "border-line bg-card" : "border-dashed border-ink/20",
        )}
      >
        <span className="px-1 pb-1">
          <span className="font-sans text-[0.7rem] font-bold tabular-nums" style={{ color: authorColor }}>
            {formatFoodNo(play.no)}
          </span>
          <span className="sr-only">{authorLabel}</span>
        </span>
        <span className="relative flex aspect-[2/3] items-center justify-center overflow-hidden rounded-xl" style={{ background: `${category.color}26` }}>
          {play.poster ? (
            // 아직 안 본 것은 포스터를 흐리게 두어 빈칸처럼 보이게 한다.
            <img src={play.poster.thumbUrl} alt="" loading="lazy" className={cx("size-full object-cover", !isSeen && "opacity-40 grayscale")} />
          ) : (
            <span aria-hidden className="px-2 text-center text-[0.85rem] leading-snug font-bold break-keep" style={{ color: category.color }}>
              {play.title}
            </span>
          )}
          <span className="absolute top-1 left-1 rounded-full px-1.5 py-px text-[0.65rem] font-bold text-white" style={{ background: category.color }}>
            {category.label}
          </span>
        </span>
        <span className={cx("mt-1.5 line-clamp-2 px-1 text-[0.85rem] leading-snug font-bold break-keep", !isSeen && "text-muted")}>{play.title}</span>
        {/* 오른쪽 아래 체크 자리를 비워 둔다. */}
        <span className="mt-auto truncate px-1 pt-0.5 pr-8 pb-0.5 text-[0.72rem] text-muted">{play.seenOn ? formatEatenDay(play.seenOn, today) : "아직 안 봄"}</span>
      </button>
      <span className="absolute right-1 bottom-1">
        <button
          type="button"
          aria-pressed={isSeen}
          aria-label={`${play.title} 봤어요`}
          disabled={seenMutation.isPending}
          onClick={toggleSeen}
          className={cx("flex size-8 items-center justify-center rounded-full enabled:active:scale-90 disabled:opacity-60", TAP_AREA)}
        >
          <SeenCheck isOn={isSeen} />
        </button>
      </span>
    </div>
  );
};

/** 카드의 봤다/안 봤다 체크. 켜지면 초록 바탕에 흰 체크, 꺼지면 점선 동그라미다 */
const SeenCheck = ({ isOn }: { isOn: boolean }) => (
  <svg viewBox="0 0 24 24" className="size-6 transition-transform" aria-hidden>
    {isOn ? (
      <>
        <circle cx="12" cy="12" r="10" fill="#4a9a52" />
        <path d="m7.4 12.4 3.1 3.1 6.1-6.6" fill="none" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
      </>
    ) : (
      <>
        <circle cx="12" cy="12" r="9.4" fill="var(--color-card)" stroke="currentColor" strokeWidth={1.6} strokeDasharray="3 2.4" className="text-muted/60" />
        <path d="m7.4 12.4 3.1 3.1 6.1-6.6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="text-muted/40" />
      </>
    )}
  </svg>
);

const FIELD = "h-12 rounded-xl border border-line bg-card px-4 outline-none placeholder:text-muted/70 focus:border-ink/40";

/** 안 본 것을 체크하면 본 날을 묻는다. 처음 값은 오늘이다 */
const SeenOnPrompt = ({ play, today, onClose, onPick }: { play: IPlayItem; today: string; onClose: () => void; onPick: (seenOn: string) => void }) => {
  const [seenOn, setSeenOn] = useState(today);
  return (
    <Modal label="언제 보셨어요?" title="언제 보셨어요?" isDirty={seenOn !== today} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={event => {
          event.preventDefault();
          if (seenOn !== "") onPick(seenOn);
        }}
      >
        <p className="break-keep text-muted">“{play.title}”{josa(play.title, "을", "를").slice(play.title.length)} 같이 본 날을 골라 주세요.</p>
        <DateInput aria-label="같이 본 날" value={seenOn} max={today} onChange={event => setSeenOn(event.target.value)} />
        <div className="flex justify-end gap-2">
          <Button variant="line" type="button" onClick={onClose}>
            취소
          </Button>
          <Button variant="primary" type="submit" disabled={seenOn === ""}>
            봤어요
          </Button>
        </div>
      </form>
    </Modal>
  );
};

/** item이 null이면 새로 남기고, 있으면 고치거나 지운다. 포스터는 저장을 눌러야 올라가거나 빠진다. 슈퍼 프리미엄은 영화와 시리즈를 TMDB에서 찾는다 */
const PlayEditor = ({ item, today, canSearchMovies, onClose }: { item: IPlayItem | null; today: string; canSearchMovies: boolean; onClose: () => void }) => {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [initial] = useState(() => ({
    category: item?.category ?? ("movie" as const),
    title: item?.title ?? "",
    memo: item?.memo ?? "",
    status: (item ? item.seenOn !== null : lastNewPlaySeen()) ? ("seen" as const) : ("wish" as const),
    seenOn: item?.seenOn ?? today,
  }));
  const [category, setCategory] = useState<TPlayCategory>(initial.category);
  const [title, setTitle] = useState(initial.title);
  const [memo, setMemo] = useState(initial.memo);
  const [status, setStatus] = useState<"wish" | "seen">(initial.status);
  const [seenOn, setSeenOn] = useState(initial.seenOn);
  const [picked, setPicked] = useState<{ file: File; url: string }>();
  // TMDB 검색에서 고른 영화나 시리즈의 포스터. 저장할 때 서버가 TMDB에서 받아 저장한다.
  const [tmdbPoster, setTmdbPoster] = useState<{ path: string; url: string }>();
  const [movieQuery, setMovieQuery] = useState<string>();
  const [isPosterRemoved, setIsPosterRemoved] = useState(false);
  // 기록은 저장됐는데 포스터만 실패했을 때, 다시 저장하면 새로 남기지 않고 그 기록을 고친다.
  const [savedId, setSavedId] = useState(item?.id);
  const saveMutation = useSavePlayMutation();
  const uploadPosterMutation = useUploadPlayPosterMutation();
  const deletePosterMutation = useDeletePlayPosterMutation();
  const tmdbPosterMutation = usePutPlayTMDBPosterMutation();
  const deleteMutation = useDeletePlayMutation();
  const isBusy =
    saveMutation.isPending || uploadPosterMutation.isPending || tmdbPosterMutation.isPending || deletePosterMutation.isPending || deleteMutation.isPending;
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
  const canSave = cleanPlayTitle(title) !== "" && (!isSeen || seenOn !== "") && !isBusy && !isConverting;
  const isDirty =
    category !== initial.category ||
    title !== initial.title ||
    memo !== initial.memo ||
    status !== initial.status ||
    seenOn !== initial.seenOn ||
    picked !== undefined ||
    tmdbPoster !== undefined ||
    isPosterRemoved;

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

  const save = async () => {
    if (!canSave) return;
    setError(undefined);
    const input = { title: cleanPlayTitle(title), category, memo: memo.trim(), seenOn: isSeen ? seenOn : null };
    try {
      const saved = await saveMutation.mutateAsync({ id: savedId, input });
      setSavedId(saved.id);
      try {
        if (picked) await uploadPosterMutation.mutateAsync({ id: saved.id, file: picked.file });
        else if (tmdbPoster) await tmdbPosterMutation.mutateAsync({ id: saved.id, posterPath: tmdbPoster.path });
        else if (isPosterRemoved && saved.poster) await deletePosterMutation.mutateAsync(saved.id);
      } catch (reason) {
        throw new Error(`기록은 저장했는데 포스터를 ${picked || tmdbPoster ? "올리지" : "빼지"} 못했어요. ${errorText(reason)}`);
      }
      if (!item) rememberNewPlaySeen(isSeen);
      toast(item ? "고쳤어요" : "놀도감에 추가했어요");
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

  const remove = async () => {
    if (!item) return;
    setError(undefined);
    try {
      await deleteMutation.mutateAsync(item.id);
      toast("지웠어요");
      onClose();
    } catch (reason) {
      haptic("error");
      setError(errorText(reason));
    }
  };

  return (
    <Modal label={item ? "놀도감 고치기" : "놀도감에 추가"} title={item ? "놀도감 고치기" : "놀도감에 추가"} isDirty={isDirty} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={event => {
          event.preventDefault();
          void save();
        }}
      >
        <PlayCategorySelect
          value={category}
          onChange={next => {
            setCategory(next);
            setMovieQuery(undefined);
          }}
        />
        <div className="flex flex-col gap-3">
          <label className={cx("flex items-center gap-2 text-[0.9rem]", TAP_AREA_ROW)}>
            <input
              type="checkbox"
              checked={isSeen}
              onChange={event => {
                haptic("selection");
                setStatus(event.target.checked ? "seen" : "wish");
              }}
              className="size-4 accent-ink"
            />
            봤어요
          </label>
          {isSeen && (
            <label className="flex flex-col gap-1.5">
              <span className="text-[0.9rem] font-bold">같이 본 날</span>
              <DateInput value={seenOn} max={today} onChange={event => setSeenOn(event.target.value)} />
            </label>
          )}
        </div>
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
              className={FIELD}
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
        <label className="flex flex-col gap-1.5">
          <span className="text-[0.9rem] font-bold">
            한 줄 메모 <span className="font-normal text-muted">안 적어도 돼요</span>
          </span>
          <input
            value={memo}
            maxLength={MEMO_MAX}
            enterKeyHint="next"
            placeholder="예: 쿠키 영상 두 개 다 보고 나옴"
            onChange={event => setMemo(event.target.value)}
            onKeyDown={focusNextOnEnter}
            className={FIELD}
          />
        </label>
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
          <button
            type="button"
            disabled={isConverting}
            onClick={() => fileRef.current?.click()}
            className="flex h-20 items-center justify-center gap-1.5 rounded-2xl border border-dashed border-line text-[0.9rem] text-muted hover:border-ink/40 hover:text-ink disabled:opacity-60"
          >
            {isConverting ? (
              "포스터 바꾸는 중"
            ) : (
              <>
                <span className="text-[1.2rem] leading-none">+</span>
                포스터 한 장
              </>
            )}
          </button>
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
        {error && <p className="text-[0.85rem] break-keep text-thread">{error}</p>}
        {isConfirming && item ? (
          <div className="flex items-center justify-end gap-1">
            <span className="mr-auto text-[0.9rem] break-keep">놀도감에서 지울까요?</span>
            <Button variant="ghost" onClick={() => setIsConfirming(false)}>
              취소
            </Button>
            <Button variant="primary" disabled={isBusy} className="bg-thread hover:bg-thread/85 disabled:bg-thread/40" onClick={() => void remove()}>
              {isBusy ? "지우는 중" : "지우기"}
            </Button>
          </div>
        ) : (
          <div className="flex items-center justify-end gap-1">
            {item && (
              <Button variant="ghost" className="mr-auto" onClick={() => setIsConfirming(true)}>
                지우기
              </Button>
            )}
            <Button type="submit" variant="primary" disabled={!canSave}>
              {isBusy ? "저장하는 중" : item ? "저장" : "추가"}
            </Button>
          </div>
        )}
      </form>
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
        <button type="button" onClick={onClose} className="shrink-0 px-1 hover:text-ink">
          닫기
        </button>
      </div>
      {search.isPending && <p className="px-3 py-4 text-center text-[0.9rem] text-muted">찾는 중</p>}
      {search.isError && <p className="px-3 py-4 text-center text-[0.9rem] break-keep text-thread">{errorText(search.error)}</p>}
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
