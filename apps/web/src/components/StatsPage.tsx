import { useEffect, useRef, useState, type ReactNode } from "react";
import type { IGalleryPhoto, IMe, IPersonStats } from "../api";
import { inkOf } from "../colors";
import { daysTogether, formatDayLabel, formatMonthLabel, monthOf } from "../dates";
import { useStats, useStatsPhotos } from "../queries";
import { BackTitle, goBackOr, PageHeader } from "./PageHeader";
import { ImageViewer } from "./ImageViewer";
import { toViewerImage } from "./Photos";
import { Avatar, Button, cx } from "./ui";

const goBack = goBackOr("/settings");

type TCountKey = Exclude<keyof IPersonStats, "firstDay">;

const COUNT_ROWS: { key: TCountKey; label: string; unit: string }[] = [
  { key: "entries", label: "일상 기록", unit: "편" },
  { key: "chars", label: "쓴 글자", unit: "자" },
  { key: "comments", label: "댓글", unit: "개" },
  { key: "photos", label: "올린 사진", unit: "장" },
  { key: "likesReceived", label: "받은 하트", unit: "개" },
  { key: "questions", label: "만든 질문", unit: "개" },
  { key: "schedules", label: "등록한 일정", unit: "개" },
  { key: "pokes", label: "콕 찌른 횟수", unit: "번" },
];

const formatNumber = (n: number) => n.toLocaleString("ko-KR");

interface IColors {
  mine: string;
  partner: string;
}

/** 지금까지 두 사람이 남긴 기록 수와 올린 사진을 모아 보여 준다 */
export const StatsPage = ({ me, colors }: { me: IMe; colors: IColors }) => {
  const statsQuery = useStats();
  const stats = statsQuery.data;
  const { user, partner, couple, today } = me;
  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader>
        <BackTitle title="통계" onBack={goBack} />
      </PageHeader>
      {!stats ? (
        <p className={cx("py-16 text-center", statsQuery.error ? "text-thread" : "text-muted")}>{statsQuery.error?.message ?? "불러오는 중"}</p>
      ) : (
        <>
          <section className="mt-2 grid grid-cols-2 gap-3">
            {couple && <SummaryTile label="함께한 날" value={`${formatNumber(daysTogether(couple.startedOn, today))}일`} />}
            <SummaryTile label="둘 다 쓴 날" value={`${formatNumber(stats.bothDays)}일`} />
          </section>
          <section className="mt-3 rounded-3xl border border-line bg-card px-5 py-2">
            <div className="flex items-center justify-between gap-3 border-b border-line py-3">
              <PersonLabel name={user.nickname} avatar={<Avatar user={user} color={colors.mine} size={32} />} />
              {partner && <PersonLabel name={partner.nickname} avatar={<Avatar user={partner} color={colors.partner} size={32} />} reverse />}
            </div>
            {COUNT_ROWS.map(({ key, label, unit }) => (
              <CompareRow key={key} label={label} unit={unit} mine={stats.mine[key]} partner={stats.partner[key]} colors={colors} />
            ))}
            <div className="flex items-center justify-between gap-3 py-3 text-[0.85rem]">
              <span className="min-w-0 flex-1">{stats.mine.firstDay ? formatDayLabel(stats.mine.firstDay, today) : "-"}</span>
              <span className="shrink-0 text-muted">처음 쓴 날</span>
              <span className="min-w-0 flex-1 text-right">{stats.partner.firstDay ? formatDayLabel(stats.partner.firstDay, today) : "-"}</span>
            </div>
          </section>
          <PhotoGallery total={stats.mine.photos + stats.partner.photos} myId={user.id} colors={colors} />
        </>
      )}
    </main>
  );
};

const SummaryTile = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-3xl border border-line bg-card px-5 py-4">
    <p className="text-[0.85rem] text-muted">{label}</p>
    <p className="mt-1 text-[1.5rem] font-bold tabular-nums">{value}</p>
  </div>
);

const PersonLabel = ({ name, avatar, reverse }: { name: string; avatar: ReactNode; reverse?: boolean }) => (
  <span className={cx("flex min-w-0 items-center gap-2", reverse && "flex-row-reverse")}>
    {avatar}
    <span className="truncate font-bold">{name}</span>
  </span>
);

/** 가운데 항목 이름을 두고 양옆에 두 사람의 수를, 아래에 둘의 비율 막대를 그린다 */
const CompareRow = ({ label, unit, mine, partner, colors }: { label: string; unit: string; mine: number; partner: number; colors: IColors }) => {
  const total = mine + partner;
  return (
    <div className="border-b border-line py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 flex-1 font-bold tabular-nums" style={{ color: inkOf(colors.mine) }}>
          {formatNumber(mine)}
          <span className="ml-0.5 text-[0.8rem] font-normal text-muted">{unit}</span>
        </span>
        <span className="shrink-0 text-[0.85rem] text-muted">{label}</span>
        <span className="min-w-0 flex-1 text-right font-bold tabular-nums" style={{ color: inkOf(colors.partner) }}>
          {formatNumber(partner)}
          <span className="ml-0.5 text-[0.8rem] font-normal text-muted">{unit}</span>
        </span>
      </div>
      <div aria-hidden className="mt-2 flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-line">
        {total > 0 && (
          <>
            {mine > 0 && <span className="h-full rounded-full" style={{ width: `${(mine / total) * 100}%`, background: colors.mine }} />}
            {partner > 0 && <span className="h-full flex-1 rounded-full" style={{ background: colors.partner }} />}
          </>
        )}
      </div>
    </div>
  );
};

/** 사진을 달별로 묶어 격자로 보여 준다. 끝까지 내리면 다음 쪽을 받는다 */
const PhotoGallery = ({ total, myId, colors }: { total: number; myId: string; colors: IColors }) => {
  const photosQuery = useStatsPhotos();
  const photos = photosQuery.data?.pages.flatMap(page => page.photos) ?? [];
  const [openedIndex, setOpenedIndex] = useState<number>();
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = photosQuery;
  const sentinelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasNextPage) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting && !isFetchingNextPage) void fetchNextPage();
    });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const months: { month: string; items: { photo: IGalleryPhoto; index: number }[] }[] = [];
  photos.forEach((photo, index) => {
    const month = monthOf(photo.day);
    const last = months.at(-1);
    if (last?.month === month) last.items.push({ photo, index });
    else months.push({ month, items: [{ photo, index }] });
  });

  return (
    <section className="mt-6">
      <h2 className="px-1 font-bold">
        사진 모아보기 <span className="font-normal text-muted tabular-nums">{formatNumber(total)}장</span>
      </h2>
      {photosQuery.isPending ? (
        <p className="py-10 text-center text-muted">불러오는 중</p>
      ) : photosQuery.isError && photos.length === 0 ? (
        <p className="py-10 text-center text-thread">{photosQuery.error.message}</p>
      ) : photos.length === 0 ? (
        <p className="py-10 text-center text-muted">아직 올린 사진이 없어요</p>
      ) : (
        months.map(({ month, items }) => (
          <div key={month} className="mt-3">
            <h3 className="mb-1.5 px-1 text-[0.85rem] text-muted">{formatMonthLabel(month)}</h3>
            <div className="grid grid-cols-3 gap-1 sm:grid-cols-4">
              {items.map(({ photo, index }) => (
                <button
                  key={photo.id}
                  type="button"
                  aria-label={`${formatDayLabel(photo.day)} 사진 크게 보기`}
                  onClick={() => setOpenedIndex(index)}
                  className="relative aspect-square overflow-hidden rounded-xl bg-line"
                >
                  <img src={photo.thumbUrl} alt="" loading="lazy" className="size-full object-cover" />
                  <span
                    aria-hidden
                    className="absolute top-1.5 right-1.5 size-2 rounded-full ring-2 ring-white/80"
                    style={{ background: photo.authorId === myId ? colors.mine : colors.partner }}
                  />
                </button>
              ))}
            </div>
          </div>
        ))
      )}
      {hasNextPage && (
        <div ref={sentinelRef} className="mt-4 flex justify-center">
          <Button disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>
            {isFetchingNextPage ? "불러오는 중" : "더 보기"}
          </Button>
        </div>
      )}
      {openedIndex !== undefined && (
        <ImageViewer images={photos.map(toViewerImage)} index={openedIndex} onIndexChange={setOpenedIndex} onClose={() => setOpenedIndex(undefined)} />
      )}
    </section>
  );
};
