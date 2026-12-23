import { useEffect, useState } from "react";
import { navigate, type TBalanceView } from "@/app/router";
import { WhisperTabs } from "@/features/decide/components/WhisperTabs";
import type { TBalanceCategory, TBalanceChoice } from "@/features/balance/api";
import { BALANCE_CATEGORIES, inCategories, isUnseenResult, queueOf, resultsOf, waitingOf } from "@/features/balance/balance";
import { useSeenResultAt, useSkippedGames } from "@/features/balance/deviceMemory";
import { useAnswerBalanceGameMutation } from "@/features/balance/mutations";
import { useBalanceGames } from "@/features/balance/queries";
import { haptic } from "@/shared/lib/haptics";
import { FilterTags } from "@/shared/ui/FilterTags";
import { LoadState } from "@/shared/ui/LoadState";
import { PageFooter } from "@/shared/ui/PageFooter";
import { PageHeader } from "@/shared/ui/PageHeader";
import { Button, cx, TAP_AREA_Y } from "@/shared/ui/ui";
import { PlayCard } from "./PlayCard";
import { ResultList } from "./ResultList";
import { WaitingList } from "./WaitingList";

export const BalancePage = ({
  view,
  myName,
  partnerName,
  colors,
}: {
  /** 없으면 고르는 칸이다 */
  view?: TBalanceView;
  myName: string;
  partnerName: string;
  colors: { mine: string; partner: string };
}) => {
  const gamesQuery = useBalanceGames();
  const answerMutation = useAnswerBalanceGameMutation();
  const [categories, setCategories] = useState<TBalanceCategory[]>([]);
  const [skipped, rememberSkipped] = useSkippedGames();
  const [seenAt, rememberSeenAt] = useSeenResultAt();
  const [currentId, setCurrentId] = useState<string>();
  const me = { name: myName, color: colors.mine };
  const partner = { name: partnerName, color: colors.partner };

  const all = gamesQuery.data;
  const games = inCategories(all ?? [], categories);
  const queue = queueOf(games, skipped);
  const current = games.find(game => game.id === currentId) ?? queue[0];
  // 보는 중에 상대가 다른 게임을 고르면 차례가 바뀐다. 누르려던 카드가 바뀌지 않게 처음 보인 것을 붙잡아 둔다.
  if (!view && current && current.id !== currentId) setCurrentId(current.id);

  const results = resultsOf(all ?? []);
  const waiting = waitingOf(all ?? []);
  const isLoaded = all !== undefined;
  const latestOpenedAt = results[0]?.openedAt ?? "";
  // 처음 여는 기기에서는 지금까지 쌓인 결과를 본 것으로 치고, 그 뒤에 열린 것부터 점을 붙인다.
  useEffect(() => {
    if (isLoaded && seenAt === null) rememberSeenAt(latestOpenedAt);
  }, [isLoaded, seenAt, latestOpenedAt, rememberSeenAt]);
  const left = (all ?? []).filter(game => !game.mine);
  const tabs: { view?: TBalanceView; label: string; count?: number; hasNew?: boolean }[] = [
    { label: "고르기" },
    { view: "results", label: "결과", count: results.length, hasNew: results.some(game => isUnseenResult(game, seenAt)) },
    { view: "waiting", label: "기다리는 중", count: waiting.mine.length + waiting.partner.length },
  ];

  const openView = (next: TBalanceView | undefined, gameId?: string) => {
    answerMutation.reset();
    setCurrentId(gameId);
    // 고르는 칸에서 켜 둔 종류에 없는 게임이면 걸러져서 다른 게임이 나온다.
    if (gameId) setCategories([]);
    navigate(next ? `/decide/balance?view=${next}` : "/decide/balance", { replace: true });
    window.scrollTo({ top: 0 });
  };
  const pick = (choice: TBalanceChoice) => {
    if (!current || current.mine === choice) return;
    haptic("medium");
    answerMutation.mutate({ id: current.id, choice }, { onError: () => haptic("error") });
  };
  const goNext = () => {
    answerMutation.reset();
    setCurrentId(queue.find(game => game.id !== current?.id)?.id);
  };
  const skip = () => {
    if (!current) return;
    const next = [...skipped.filter(id => id !== current.id), current.id];
    answerMutation.reset();
    rememberSkipped(next);
    setCurrentId(queueOf(games, next)[0]?.id);
  };

  return (
    <main className="relative mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader hasActions>
        <h1 className="text-[1.3rem] font-bold whitespace-nowrap">소곤소곤</h1>
      </PageHeader>
      <WhisperTabs value="balance" />
      {!all && <LoadState query={gamesQuery} />}
      {all && (
        <>
          <div role="tablist" aria-label="밸런스게임에서 볼 것" className="flex gap-1">
            {tabs.map(tab => (
              <button
                key={tab.label}
                type="button"
                role="tab"
                aria-selected={tab.view === view}
                onClick={() => openView(tab.view)}
                className={cx(
                  "rounded-full px-3.5 py-1.5 text-[0.9rem]",
                  TAP_AREA_Y,
                  tab.view === view ? "bg-ink font-bold text-paper" : "text-muted hover:bg-card hover:text-ink",
                )}
              >
                {tab.label}
                {tab.count !== undefined && <span className="ml-1 tabular-nums opacity-70">{tab.count}</span>}
                {tab.hasNew && tab.view !== view && (
                  <span className="absolute top-1 right-1.5 size-1.5 rounded-full bg-thread">
                    <span className="sr-only">새로 열린 답이 있어요</span>
                  </span>
                )}
              </button>
            ))}
          </div>
          {view === "results" && <ResultList results={results} me={me} partner={partner} seenAt={seenAt} onSeen={rememberSeenAt} onPlay={() => openView(undefined)} />}
          {view === "waiting" && <WaitingList waiting={waiting} me={me} partner={partner} onPlay={id => openView(undefined, id)} />}
          {!view && (
            <div className="mt-2">
              <FilterTags
                label="밸런스게임 종류"
                tags={BALANCE_CATEGORIES}
                total={left.length}
                counts={{ love: inCategories(left, ["love"]).length, fun: inCategories(left, ["fun"]).length }}
                value={categories}
                onChange={next => {
                  answerMutation.reset();
                  setCategories(next);
                  setCurrentId(undefined);
                }}
              />
            </div>
          )}
          {!view &&
            (current ? (
              <PlayCard
                game={current}
                me={me}
                partner={partner}
                isSkipped={skipped.includes(current.id)}
                progress={{ picked: games.filter(game => game.mine).length, total: games.length }}
                isPending={answerMutation.isPending}
                error={answerMutation.error}
                onPick={pick}
                onNext={goNext}
                onSkip={queue.length > 1 ? skip : undefined}
              />
            ) : (
              <div className="mt-2 flex flex-col items-center gap-3 rounded-3xl border border-line bg-card px-4 py-10 text-center">
                <p className="break-keep text-muted">여기 있는 밸런스게임을 다 골랐어요!</p>
                <Button variant="primary" onClick={() => openView("results")}>
                  결과 보기
                </Button>
              </div>
            ))}
        </>
      )}
      <PageFooter />
    </main>
  );
};
