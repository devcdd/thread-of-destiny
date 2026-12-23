import { useEffect, useState, type ReactNode } from "react";
import type { IAnsweredDay, ICollectedEntry, IGalleryPhoto, IGalleryVoice, IStats, TStatsWho } from "@/features/stats/api";
import type { IMe } from "@/shared/api/types";
import { formatDayLabel, formatMonthLabel, monthOf } from "@/shared/lib/dates";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { splitByQuery } from "@/features/stats/highlight";
import { useStats, useStatsAnswers, useStatsEntries, useStatsPhotos, useStatsVoices } from "@/features/stats/queries";
import { navigate } from "@/app/router";
import { ImageViewer } from "@/shared/ui/ImageViewer";
import { BackTitle, goBackOr, PageHeader } from "@/shared/ui/PageHeader";
import { LoadMore } from "@/shared/ui/LoadMore";
import { LoadState } from "@/shared/ui/LoadState";
import { toViewerImage } from "@/features/diary/components/Photos";
import { fillQuestion } from "@/features/diary/dailyQuestion";
import { Avatar, Button, ChevronIcon, cx, TAP_AREA_Y } from "@/shared/ui/ui";
import { VoicePlayer } from "@/features/diary/components/VoiceComment";

const goBack = goBackOr("/settings/stats");

interface IColors {
  mine: string;
  partner: string;
}

const formatNumber = (n: number) => n.toLocaleString("ko-KR");

/** 끄적끄적 날짜의 달로 묶는다. 목록이 이미 날짜가 최근인 것부터 와서 이어진 것끼리만 묶으면 된다 */
const groupByMonth = <T extends { day: string }>(list: T[]) => {
  const months: { month: string; items: { item: T; index: number }[] }[] = [];
  list.forEach((item, index) => {
    const month = monthOf(item.day);
    const last = months.at(-1);
    if (last?.month === month) last.items.push({ item, index });
    else months.push({ month, items: [{ item, index }] });
  });
  return months;
};

/** 끄적끄적에서 그 글이 있는 날과 사람 칸을 연다. comment를 주면 그 댓글까지 내려가 강조한다 */
const openEntry = (myId: string, { day, entryAuthorId, comment }: { day: string; entryAuthorId: string; comment?: string }) => {
  haptic("selection");
  const side = entryAuthorId === myId ? "mine" : "partner";
  navigate(`/?${new URLSearchParams({ day, side, ...(comment && { comment }) })}`);
};

/** 필터에 맞는 수. 통계를 아직 못 받았으면 undefined다 */
const countOf = (stats: IStats | undefined, key: "photos" | "voices", who: TStatsWho | undefined) =>
  stats && (who ? stats[who][key] : stats.mine[key] + stats.partner[key]);

/** 버킷리스트 카테고리처럼 둥근 뱃지로 누구 것만 볼지 고른다. 글로 갔다가 돌아와도 남게 주소의 ?who=에 둔다 */
const WhoTabs = ({ path, who, me, colors }: { path: string; who: TStatsWho | undefined; me: IMe; colors: IColors }) => {
  const tabs: { id: TStatsWho | undefined; label: string; color?: string }[] = [
    { id: undefined, label: "전체" },
    { id: "mine", label: "나", color: colors.mine },
    ...(me.partner ? [{ id: "partner" as const, label: me.partner.nickname, color: colors.partner }] : []),
  ];
  return (
    <div role="tablist" aria-label="누구 것" className="flex min-w-0 flex-wrap gap-1">
      {tabs.map(tab => (
        <button
          key={tab.id ?? "all"}
          type="button"
          role="tab"
          aria-selected={tab.id === who}
          onClick={() => {
            if (tab.id === who) return;
            haptic("selection");
            navigate(tab.id ? `${path}?who=${tab.id}` : path, { replace: true });
          }}
          className={cx(
            "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[0.85rem] whitespace-nowrap",
            TAP_AREA_Y,
            tab.id === who ? "bg-ink font-bold text-paper" : "text-muted hover:bg-card hover:text-ink",
          )}
        >
          {tab.color && <span aria-hidden className="size-2 rounded-full" style={{ background: tab.color }} />}
          {tab.label}
        </button>
      ))}
    </div>
  );
};

const emptyText = (me: IMe, who: TStatsWho | undefined, did: string) =>
  who === "mine" ? `아직 내가 ${did}` : who === "partner" && me.partner ? `아직 ${josa(me.partner.nickname, "이", "가")} ${did}` : `아직 ${did}`;

const CollectionPage = ({ title, count, children }: { title: string; count?: string; children: ReactNode }) => (
  <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
    <PageHeader>
      <BackTitle title={title} onBack={goBack} />
      {count && <span className="ml-1.5 shrink-0 whitespace-nowrap text-muted tabular-nums">{count}</span>}
    </PageHeader>
    {children}
  </main>
);

const EmptyText = ({ text }: { text: string }) => <p className="py-16 text-center text-muted">{text}</p>;

const personOf = ({ user, partner }: IMe, colors: IColors, id: string) =>
  id === user.id ? { who: user, color: colors.mine } : partner && { who: partner, color: colors.partner };

/** 글자를 칠 때마다 부르지 않게 잠깐 기다렸다가 searched로 옮긴다 */
const useSearchText = () => {
  const [text, setText] = useState("");
  const [searched, setSearched] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearched(text.trim()), 200);
    return () => clearTimeout(timer);
  }, [text]);
  return { text, setText, searched };
};

const SearchInput = ({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) => (
  <input
    type="search"
    value={value}
    enterKeyHint="search"
    placeholder={label}
    aria-label={label}
    onChange={event => onChange(event.target.value)}
    className="mt-1 h-11 w-full min-w-0 rounded-full border border-line bg-card px-4 outline-none placeholder:text-muted focus:border-ink/40"
  />
);

/** 찾는 낱말에 형광펜을 칠한다 */
const Highlighted = ({ text, query }: { text: string; query: string }) =>
  splitByQuery(text, query).map((part, index) =>
    part.isMatch ? (
      <mark key={index} className="rounded-sm bg-thread/20 text-inherit">
        {part.text}
      </mark>
    ) : (
      part.text
    ),
  );

/** 두 사람이 남긴 글을 달별로 묶어 첫 줄을 보여 준다. 낱말로 찾으면 그 낱말이 든 줄을 보여 준다 */
export const StatsEntriesPage = ({ me, colors, who }: { me: IMe; colors: IColors; who?: TStatsWho }) => {
  const { text, setText, searched } = useSearchText();
  const query = useStatsEntries(who, searched);
  const entries = query.data?.pages.flatMap(page => page.entries) ?? [];
  const total = query.data?.pages[0]?.total;

  return (
    <CollectionPage title="글 모아보기" count={total === undefined ? undefined : `${formatNumber(total)}편`}>
      <SearchInput label="글에 쓴 낱말로 찾기" value={text} onChange={setText} />
      <div className="mt-2">
        <WhoTabs path="/settings/stats/entries" who={who} me={me} colors={colors} />
      </div>
      {!query.data ? (
        <LoadState query={query} />
      ) : entries.length === 0 ? (
        <EmptyText text={searched ? "찾는 글이 없어요" : emptyText(me, who, "쓴 글이 없어요")} />
      ) : (
        groupByMonth<ICollectedEntry>(entries).map(({ month, items }) => (
          <section key={month} className="mt-3">
            <h2 className="mb-1.5 px-1 text-[0.85rem] text-muted">{formatMonthLabel(month)}</h2>
            <ul className="overflow-hidden rounded-3xl border border-line bg-card">
              {items.map(({ item: entry }) => {
                const author = personOf(me, colors, entry.authorId);
                return (
                  <li key={entry.id} className="border-b border-line last:border-b-0">
                    <button
                      type="button"
                      onClick={() => openEntry(me.user.id, { day: entry.day, entryAuthorId: entry.authorId })}
                      className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-paper active:opacity-60"
                    >
                      {author && <Avatar user={author.who} color={author.color} size={28} />}
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-baseline gap-x-2 text-[0.85rem] text-muted">
                          <span className="sr-only">{author?.who.nickname}</span>
                          <span>{formatDayLabel(entry.day, me.today)}</span>
                          {entry.photos > 0 && <span>사진 {entry.photos}장</span>}
                        </span>
                        <span className="mt-0.5 line-clamp-2 break-words">
                          <Highlighted text={entry.excerpt} query={searched} />
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
      <LoadMore query={query} />
    </CollectionPage>
  );
};

const openAnswers = (day: string) => {
  haptic("selection");
  navigate(`/?${new URLSearchParams({ day, answers: "1" })}`);
};

/** 답이 있는 오늘의 질문을 달별로 묶어 두 사람의 답과 함께 보여 준다. 누르면 그날의 답 창을 연다 */
export const StatsAnswersPage = ({ me, colors, who }: { me: IMe; colors: IColors; who?: TStatsWho }) => {
  const { text, setText, searched } = useSearchText();
  const query = useStatsAnswers(who, searched);
  const days = query.data?.pages.flatMap(page => page.days) ?? [];
  const total = query.data?.pages[0]?.total;
  const partnerName = me.partner?.nickname ?? "상대";

  return (
    <CollectionPage title="오늘의 질문 모아보기" count={total === undefined ? undefined : `${formatNumber(total)}개`}>
      <SearchInput label="질문이나 답으로 찾기" value={text} onChange={setText} />
      <div className="mt-2">
        <WhoTabs path="/settings/stats/answers" who={who} me={me} colors={colors} />
      </div>
      {!query.data ? (
        <LoadState query={query} />
      ) : days.length === 0 ? (
        <EmptyText text={searched ? "찾는 질문이나 답이 없어요" : emptyText(me, who, "답한 질문이 없어요")} />
      ) : (
        groupByMonth<IAnsweredDay>(days).map(({ month, items }) => (
          <section key={month} className="mt-3">
            <h2 className="mb-1.5 px-1 text-[0.85rem] text-muted">{formatMonthLabel(month)}</h2>
            <ul className="flex flex-col gap-2">
              {items.map(({ item: { day, question, answers } }) => (
                <li key={day}>
                  <button
                    type="button"
                    onClick={() => openAnswers(day)}
                    className="w-full rounded-3xl border border-line bg-card px-4 py-3 text-left hover:border-ink/30 active:opacity-60"
                  >
                    <span className="block text-[0.85rem] text-muted">{formatDayLabel(day, me.today)}</span>
                    {question && (
                      <span className="mt-0.5 block leading-snug font-bold break-keep">
                        <Highlighted text={fillQuestion(question, partnerName)} query={searched} />
                      </span>
                    )}
                    {answers.map(answer => {
                      const author = personOf(me, colors, answer.authorId);
                      return (
                        <span key={answer.id} className="mt-2 flex items-start gap-2 leading-snug">
                          {author && <Avatar user={author.who} color={author.color} size={24} />}
                          <span className="line-clamp-3 min-w-0 flex-1 break-words">
                            <span className="sr-only">{author?.who.nickname} </span>
                            <Highlighted text={answer.excerpt} query={searched} />
                          </span>
                        </span>
                      );
                    })}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      <LoadMore query={query} />
    </CollectionPage>
  );
};

// 크게 보며 넘기다 받은 끝에 닿기 전에 다음 쪽을 받아 둔다.
const PREFETCH_PHOTOS = 10;

/** 두 사람이 올린 사진을 달별로 묶어 격자로 보여 준다 */
export const StatsPhotosPage = ({ me, colors, who }: { me: IMe; colors: IColors; who?: TStatsWho }) => {
  const stats = useStats().data;
  const query = useStatsPhotos(who);
  const photos = query.data?.pages.flatMap(page => page.photos) ?? [];
  const [openedIndex, setOpenedIndex] = useState<number>();
  const total = countOf(stats, "photos", who);
  const view = (index: number) => {
    setOpenedIndex(index);
    if (index >= photos.length - PREFETCH_PHOTOS && query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
  };

  return (
    <CollectionPage title="사진 모아보기" count={total === undefined ? undefined : `${formatNumber(total)}장`}>
      <div className="mt-1">
        <WhoTabs path="/settings/stats/photos" who={who} me={me} colors={colors} />
      </div>
      {!query.data ? (
        <LoadState query={query} />
      ) : photos.length === 0 ? (
        <EmptyText text={emptyText(me, who, "올린 사진이 없어요")} />
      ) : (
        groupByMonth<IGalleryPhoto>(photos).map(({ month, items }) => (
          <section key={month} className="mt-3">
            <h2 className="mb-1.5 px-1 text-[0.85rem] text-muted">{formatMonthLabel(month)}</h2>
            <div className="grid grid-cols-3 gap-1 sm:grid-cols-4">
              {items.map(({ item: photo, index }) => (
                <button
                  key={photo.id}
                  type="button"
                  aria-label={`${formatDayLabel(photo.day)} 사진 크게 보기`}
                  onClick={() => view(index)}
                  className="relative aspect-square overflow-hidden rounded-xl bg-line"
                >
                  <img src={photo.thumbUrl} alt="" loading="lazy" className="size-full object-cover" />
                  <span
                    aria-hidden
                    className="absolute top-1.5 right-1.5 size-2 rounded-full ring-2 ring-white/80"
                    style={{ background: photo.authorId === me.user.id ? colors.mine : colors.partner }}
                  />
                </button>
              ))}
            </div>
          </section>
        ))
      )}
      <LoadMore query={query} />
      {openedIndex !== undefined && (
        <ImageViewer
          images={photos.map(toViewerImage)}
          index={openedIndex}
          total={query.hasNextPage ? total : undefined}
          title={photos[openedIndex] && formatDayLabel(photos[openedIndex].day, me.today)}
          action={{
            label: "글 보기",
            onClick: index => {
              const photo = photos[index];
              if (photo) openEntry(me.user.id, { day: photo.day, entryAuthorId: photo.authorId });
            },
          }}
          onIndexChange={view}
          onClose={() => setOpenedIndex(undefined)}
        />
      )}
    </CollectionPage>
  );
};

/** 두 사람이 남긴 음성 댓글을 달별로 늘어놓는다. 하나가 끝나면 다음 녹음을 이어 튼다 */
export const StatsVoicesPage = ({ me, colors, who }: { me: IMe; colors: IColors; who?: TStatsWho }) => {
  const stats = useStats().data;
  const query = useStatsVoices(who);
  const voices = query.data?.pages.flatMap(page => page.voices) ?? [];
  // 지금 듣는 녹음. 직접 누른 녹음도 여기로 옮겨 와서, 끝나면 그 다음 것이 이어진다.
  const [playingId, setPlayingId] = useState<string>();
  // 틀라고 보낸 녹음. 같은 녹음을 다시 틀 때도 신호가 바뀌도록 n을 올린다.
  const [cue, setCue] = useState<{ id: string; n: number }>();
  const play = (id: string) => setCue(old => ({ id, n: (old?.n ?? 0) + 1 }));
  const total = countOf(stats, "voices", who);

  const playNext = (index: number) => {
    const next = voices[index + 1];
    if (next) {
      play(next.id);
      return;
    }
    setPlayingId(undefined);
    if (!query.hasNextPage) return;
    void query.fetchNextPage().then(result => {
      const fetched = result.data?.pages.flatMap(page => page.voices)[index + 1];
      if (fetched) play(fetched.id);
    });
  };

  return (
    <CollectionPage title="음성 댓글 모아보기" count={total === undefined ? undefined : `${formatNumber(total)}개`}>
      <div className="mt-1 flex items-center justify-between gap-2">
        <WhoTabs path="/settings/stats/voices" who={who} me={me} colors={colors} />
        {voices.length > 0 && (
          <Button size="sm" className="shrink-0" onClick={() => voices[0] && play(voices[0].id)}>
            이어 듣기
          </Button>
        )}
      </div>
      {!query.data ? (
        <LoadState query={query} />
      ) : voices.length === 0 ? (
        <EmptyText text={emptyText(me, who, "남긴 음성 댓글이 없어요")} />
      ) : (
        <>
          {groupByMonth<IGalleryVoice>(voices).map(({ month, items }) => (
            <section key={month} className="mt-3">
              <h2 className="mb-1.5 px-1 text-[0.85rem] text-muted">{formatMonthLabel(month)}</h2>
              <ul className="flex flex-col gap-2">
                {items.map(({ item: voice, index }) => {
                  const author = personOf(me, colors, voice.authorId);
                  const owner = personOf(me, colors, voice.entryAuthorId);
                  const color = author?.color ?? colors.partner;
                  return (
                    <li
                      key={voice.id}
                      className={cx(
                        "rounded-3xl border bg-card px-4 py-3 transition-colors",
                        playingId === voice.id ? "border-ink/40" : "border-line",
                      )}
                    >
                      <div className="flex items-center gap-2 text-[0.85rem]">
                        {author && <Avatar user={author.who} color={author.color} size={24} />}
                        <span className="min-w-0 truncate font-bold">{author?.who.nickname ?? "떠난 사람"}</span>
                        <button
                          type="button"
                          aria-label={`${formatDayLabel(voice.day, me.today)} ${owner ? `${owner.who.nickname}의 글` : "글"}에서 이 댓글 보기`}
                          onClick={() => openEntry(me.user.id, { day: voice.day, entryAuthorId: voice.entryAuthorId, comment: voice.id })}
                          className={cx(
                            "-my-1 -mr-2 ml-auto flex shrink-0 items-center rounded-full py-1 pr-0.5 pl-2.5 text-muted hover:bg-line/60 hover:text-ink active:opacity-60 [&_svg]:size-4",
                            TAP_AREA_Y,
                          )}
                        >
                          {formatDayLabel(voice.day, me.today)} {owner ? `${owner.who.nickname}의 글` : "글"}
                          <ChevronIcon direction="right" />
                        </button>
                      </div>
                      <VoicePlayer
                        url={voice.voice.url}
                        durationMs={voice.voice.durationMs}
                        wave={voice.voice.wave}
                        color={color}
                        className="mt-2"
                        playSignal={cue?.id === voice.id ? cue.n : undefined}
                        onPlay={() => setPlayingId(voice.id)}
                        onEnded={() => playNext(index)}
                      />
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </>
      )}
      <LoadMore query={query} />
    </CollectionPage>
  );
};
