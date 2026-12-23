import type { ReactNode } from "react";
import type { IMe } from "@/shared/api/types";
import { inkOf } from "@/shared/lib/colors";
import { daysTogether, formatDayLabel } from "@/shared/lib/dates";
import { haptic } from "@/shared/lib/haptics";
import { useStats } from "@/features/stats/queries";
import { STAT_GROUPS, totalHearts, totalPokes } from "@/features/stats/statsRows";
import { navigate } from "@/app/router";
import { BackTitle, goBackOr, PageHeader } from "@/shared/ui/PageHeader";
import { LoadState } from "@/shared/ui/LoadState";
import { Avatar, ChevronIcon, cx } from "@/shared/ui/ui";

const goBack = goBackOr("/gifts");

const formatNumber = (n: number) => n.toLocaleString("ko-KR");

interface IColors {
  mine: string;
  partner: string;
}

/** 둘이 함께 쌓은 수와 사진, 음성 댓글을 모아 보는 화면으로 가는 줄을 먼저 두고, 사람마다 남긴 수는 그 아래에 묶음별로 보여 준다 */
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
        <LoadState query={statsQuery} />
      ) : (
        <>
          <section className="mt-2 grid grid-cols-2 gap-3">
            {couple && <SummaryTile label="함께한 날" value={`${formatNumber(daysTogether(couple.startedOn, today))}일`} />}
            <SummaryTile label="둘 다 쓴 날" value={`${formatNumber(stats.bothDays)}일`} />
            <SummaryTile label="둘 다 가장 길게 이어 쓴 날" value={`${formatNumber(stats.bothStreak ?? 0)}일`} />
            <SummaryTile label="둘 다 답한 오늘의 질문" value={`${formatNumber(stats.bothAnswerDays ?? 0)}개`} />
            <SummaryTile label="주고받은 하트" value={`${formatNumber(totalHearts(stats))}개`} />
            <SummaryTile label="서로 콕 찌른 횟수" value={`${formatNumber(totalPokes(stats))}번`} />
          </section>
          <section className="mt-4 rounded-3xl border border-line bg-card px-5">
            <CollectionLink
              label="글 모아보기"
              count={`${formatNumber(stats.mine.entries + stats.partner.entries)}편`}
              path="/settings/stats/entries"
            />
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
            <CollectionLink
              label="오늘의 질문 모아보기"
              count={`${formatNumber(stats.answerDays ?? 0)}개`}
              path="/settings/stats/answers"
            />
          </section>
          {STAT_GROUPS.map(({ title, rows }, index) => (
            <section key={title} className="mt-4">
              <h2 className="mb-1.5 px-1 text-[0.85rem] font-bold text-muted">{title}</h2>
              <div className="rounded-3xl border border-line bg-card px-5 py-2">
                <div className="flex items-center justify-between gap-3 border-b border-line py-3">
                  <PersonLabel name={user.nickname} avatar={<Avatar user={user} color={colors.mine} size={28} />} />
                  {partner && <PersonLabel name={partner.nickname} avatar={<Avatar user={partner} color={colors.partner} size={28} />} reverse />}
                </div>
                {rows.map(({ label, unit, valueOf, hasBar }) => (
                  <CompareRow
                    key={label}
                    label={label}
                    unit={unit}
                    mine={valueOf(stats.mine)}
                    partner={valueOf(stats.partner)}
                    hasBar={hasBar}
                    colors={colors}
                  />
                ))}
                {index === 0 && (
                  <div className="flex items-center justify-between gap-3 py-3 text-[0.85rem]">
                    <span className="min-w-0 flex-1">{stats.mine.firstDay ? formatDayLabel(stats.mine.firstDay, today) : "-"}</span>
                    <span className="shrink-0 text-muted">처음 쓴 날</span>
                    <span className="min-w-0 flex-1 text-right">{stats.partner.firstDay ? formatDayLabel(stats.partner.firstDay, today) : "-"}</span>
                  </div>
                )}
              </div>
            </section>
          ))}
        </>
      )}
    </main>
  );
};

const SummaryTile = ({ label, value }: { label: string; value: string }) => (
  // 이름이 한 칸만 두 줄로 접혀도 옆 칸과 숫자 높이가 맞게 아래에 붙인다.
  <div className="flex flex-col justify-between rounded-3xl border border-line bg-card px-5 py-4">
    <p className="text-[0.85rem] break-keep text-muted">{label}</p>
    <p className="mt-1 text-[1.5rem] font-bold tabular-nums">{value}</p>
  </div>
);

const PersonLabel = ({ name, avatar, reverse }: { name: string; avatar: ReactNode; reverse?: boolean }) => (
  <span className={cx("flex min-w-0 items-center gap-2", reverse && "flex-row-reverse")}>
    {avatar}
    <span className="truncate font-bold">{name}</span>
  </span>
);

/** 가운데 항목 이름을 두고 양옆에 두 사람의 수를 보여 준다. 같이 쌓은 수면 아래에 각자의 몫을 막대로 그린다 */
const CompareRow = ({
  label,
  unit,
  mine,
  partner,
  hasBar,
  colors,
}: {
  label: string;
  unit: string;
  mine: number;
  partner: number;
  hasBar: boolean;
  colors: IColors;
}) => {
  const total = mine + partner;
  return (
    <div className="border-b border-line py-3 last:border-b-0">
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
      {hasBar && (
        <div aria-hidden className="mt-2 flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-line">
          {total > 0 && (
            <>
              {mine > 0 && <span className="h-full rounded-full" style={{ width: `${(mine / total) * 100}%`, background: colors.mine }} />}
              {partner > 0 && <span className="h-full flex-1 rounded-full" style={{ background: colors.partner }} />}
            </>
          )}
        </div>
      )}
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
