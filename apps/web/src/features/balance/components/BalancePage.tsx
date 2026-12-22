import { useState } from "react";
import { WhisperTabs } from "@/features/decide/components/WhisperTabs";
import type { IBalanceGame, TBalanceCategory, TBalanceChoice } from "@/features/balance/api";
import { BALANCE_CATEGORIES, inCategories, matchOf, playedOf, queueOf } from "@/features/balance/balance";
import { useAnswerBalanceGameMutation } from "@/features/balance/mutations";
import { useBalanceGames } from "@/features/balance/queries";
import { ANSWERED_BORDER_WIDTH, onColorOf, strokeOf, tintOf } from "@/shared/lib/colors";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { FilterTags } from "@/shared/ui/FilterTags";
import { LoadState } from "@/shared/ui/LoadState";
import { PageFooter } from "@/shared/ui/PageFooter";
import { PageHeader } from "@/shared/ui/PageHeader";
import { Button, cx, smoothScroll } from "@/shared/ui/ui";

interface IPerson {
  name: string;
  color: string;
}

const NameTag = ({ person }: { person: IPerson }) => (
  <span className="max-w-24 truncate rounded-full px-2 py-0.5 text-[0.8rem]" style={{ background: person.color, color: onColorOf(person.color) }}>
    {person.name}
  </span>
);

const pickersOf = (game: IBalanceGame, choice: TBalanceChoice, me: IPerson, partner: IPerson) => [
  ...(game.mine === choice ? [me] : []),
  ...(game.partner === choice ? [partner] : []),
];

const statusOf = (game: IBalanceGame, partnerName: string) => {
  if (game.mine && game.partner) return game.mine === game.partner ? "둘 다 같은 걸 골랐어요!" : "답이 갈렸어요. 왜 골랐는지 물어봐요.";
  if (game.mine) return `${josa(partnerName, "이", "가")} 고르면 서로의 답이 열려요.`;
  if (game.partnerAnswered) return `${josa(partnerName, "은", "는")} 골랐어요. 고르면 바로 열리고, 그 뒤에는 바꿀 수 없어요.`;
  return "둘 다 고르면 서로의 답이 열려요.";
};

export const BalancePage = ({
  myName,
  partnerName,
  colors,
}: {
  myName: string;
  partnerName: string;
  colors: { mine: string; partner: string };
}) => {
  const gamesQuery = useBalanceGames();
  const answerMutation = useAnswerBalanceGameMutation();
  const [categories, setCategories] = useState<TBalanceCategory[]>([]);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [currentId, setCurrentId] = useState<string>();
  const me = { name: myName, color: colors.mine };
  const partner = { name: partnerName, color: colors.partner };

  const all = gamesQuery.data;
  const games = inCategories(all ?? [], categories);
  const queue = queueOf(games, skipped);
  const current = games.find(game => game.id === currentId) ?? queue[0];
  // 보는 중에 상대가 다른 게임을 고르면 차례가 바뀐다. 누르려던 카드가 바뀌지 않게 처음 보인 것을 붙잡아 둔다.
  if (current && current.id !== currentId) setCurrentId(current.id);
  const played = playedOf(games);
  const match = matchOf(games);
  const isOpened = Boolean(current?.mine && current.partner);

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
    setSkipped(next);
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
          <FilterTags
            label="밸런스게임 종류"
            tags={BALANCE_CATEGORIES}
            total={all.length}
            counts={{ love: inCategories(all, ["love"]).length, fun: inCategories(all, ["fun"]).length }}
            value={categories}
            onChange={next => {
              answerMutation.reset();
              setCategories(next);
              setCurrentId(undefined);
            }}
          />

          <section aria-label="지금 고를 밸런스게임" className="mt-3 rounded-3xl border border-line bg-card p-4">
            {current ? (
              <>
                <div className="flex items-center justify-between text-[0.8rem] text-muted">
                  <span>{BALANCE_CATEGORIES.find(({ id }) => id === current.category)?.label}</span>
                  <span className="tabular-nums">
                    {played.length} / {games.length}
                  </span>
                </div>
                <div className="mt-3 flex flex-col items-stretch gap-2">
                  {(["a", "b"] as const).map(choice => {
                    const pickers = pickersOf(current, choice, me, partner);
                    const color = pickers[0]?.color;
                    return (
                      <div key={choice} className="contents">
                        {choice === "b" && (
                          <span aria-hidden className="self-center text-[0.85rem] font-bold text-thread">
                            VS
                          </span>
                        )}
                        <button
                          type="button"
                          aria-pressed={current.mine === choice}
                          disabled={isOpened || answerMutation.isPending}
                          onClick={() => pick(choice)}
                          className={cx(
                            "flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border border-line px-4 py-3 text-center transition-colors",
                            isOpened ? "cursor-default" : "hover:border-ink/40",
                          )}
                          style={color ? { borderWidth: ANSWERED_BORDER_WIDTH, borderColor: strokeOf(color), backgroundColor: tintOf(color) } : undefined}
                        >
                          <span className="text-[1.1rem] leading-snug font-bold break-keep">{choice === "a" ? current.a : current.b}</span>
                          {pickers.length > 0 && (
                            <span className="flex gap-1">
                              {pickers.map(person => (
                                <NameTag key={person.color + person.name} person={person} />
                              ))}
                            </span>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <p role="status" className={cx("min-w-0 flex-1 text-[0.85rem] break-keep", isOpened && current.mine === current.partner ? "font-bold text-thread" : "text-muted")}>
                    {statusOf(current, partnerName)}
                  </p>
                  {current.mine ? (
                    <Button variant="primary" onClick={goNext}>
                      다음
                    </Button>
                  ) : (
                    queue.length > 1 && (
                      <Button variant="ghost" disabled={answerMutation.isPending} onClick={skip}>
                        건너뛰기
                      </Button>
                    )
                  )}
                </div>
                {answerMutation.error && (
                  <p role="alert" className="mt-2 text-[0.85rem] text-thread">
                    {answerMutation.error.message}
                  </p>
                )}
              </>
            ) : (
              <p className="py-10 text-center text-muted">여기 있는 밸런스게임을 다 골랐어요!</p>
            )}
          </section>

          {played.length > 0 && (
            <section className="mt-6">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-1">
                <h2 className="font-bold">고른 게임 {played.length}</h2>
                {match.opened > 0 && (
                  <p className="text-[0.85rem] text-muted">
                    둘 다 고른 {match.opened}개 중 {match.matched}개가 같아요 <b className="text-thread">{match.percent}%</b>
                  </p>
                )}
              </div>
              <ul className="mt-2 flex flex-col gap-2">
                {played.map(game => (
                  <li key={game.id} className="rounded-2xl border border-line bg-card px-3.5 py-3">
                    {(["a", "b"] as const).map(choice => {
                      const pickers = pickersOf(game, choice, me, partner);
                      return (
                        <div key={choice} className="flex min-h-7 items-center gap-1.5">
                          <span className={cx("min-w-0 flex-1 break-keep", pickers.length === 0 && "text-muted")}>{choice === "a" ? game.a : game.b}</span>
                          {pickers.map(person => (
                            <NameTag key={person.color + person.name} person={person} />
                          ))}
                        </div>
                      );
                    })}
                    {!game.partner && (
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <span className="text-[0.8rem] text-muted">{partnerName}의 답을 기다려요</span>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            answerMutation.reset();
                            setCurrentId(game.id);
                            window.scrollTo({ top: 0, behavior: smoothScroll() });
                          }}
                        >
                          수정하기
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      <PageFooter />
    </main>
  );
};
