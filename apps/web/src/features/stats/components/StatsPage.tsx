import type { ReactNode } from "react";
import type { IMe } from "@/shared/api/types";
import type { IPersonStats } from "@/features/stats/api";
import { inkOf } from "@/shared/lib/colors";
import { daysTogether, formatDayLabel } from "@/shared/lib/dates";
import { haptic } from "@/shared/lib/haptics";
import { useStats } from "@/features/stats/queries";
import { navigate } from "@/app/router";
import { BackTitle, goBackOr, PageHeader } from "@/shared/ui/PageHeader";
import { Avatar, ChevronIcon, cx } from "@/shared/ui/ui";

const goBack = goBackOr("/gifts");

type TCountKey = Exclude<keyof IPersonStats, "firstDay" | "voices">;

const COUNT_ROWS: { key: TCountKey; label: string; unit: string }[] = [
  { key: "entries", label: "끄적끄적", unit: "편" },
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

/** 지금까지 두 사람이 남긴 기록 수를 보여 주고, 사진과 음성 댓글을 모아 보는 화면으로 데려간다 */
export const StatsPage = ({ me, colors }: { me: IMe; colors: IColors }) => {
  const statsQuery = useStats();
  const stats = statsQuery.data;
  const { user, partner, couple, today } = me;
  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader>
        <BackTitle title="우리 기록" onBack={goBack} />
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
          <section className="mt-3 rounded-3xl border border-line bg-card px-5">
            <CollectionLink
              label="사진 모아보기"
              count={`${formatNumber(stats.mine.photos + stats.partner.photos)}장`}
              path="/settings/stats/photos"
            />
            <CollectionLink
              label="음성 댓글 모아보기"
              count={`${formatNumber(stats.mine.voices + stats.partner.voices)}개`}
              path="/settings/stats/voices"
            />
          </section>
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

const CollectionLink = ({ label, count, path }: { label: string; count: string; path: string }) => (
  <button
    type="button"
    onClick={() => {
      haptic("selection");
      navigate(path);
    }}
    className="flex w-full items-center gap-2 border-b border-line py-4 text-left last:border-b-0 active:opacity-60"
  >
    <span className="min-w-0 flex-1 font-bold">{label}</span>
    <span className="text-[0.9rem] text-muted tabular-nums">{count}</span>
    <span className="text-muted">
      <ChevronIcon direction="right" />
    </span>
  </button>
);
