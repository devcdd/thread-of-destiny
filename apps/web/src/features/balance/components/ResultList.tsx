import { useEffect, useState } from "react";
import { useIsScreenActive } from "@/app/screenStack";
import type { IBalanceGame } from "@/features/balance/api";
import { isMatched, isUnseenResult, matchPercentOf } from "@/features/balance/balance";
import { Button, Segmented } from "@/shared/ui/ui";
import { ChoiceTile, type IPerson } from "./ChoiceTile";
import { TalkButton } from "./TalkButton";

type TMatchFilter = "all" | "same" | "different";

/** 답이 몇 개 안 열렸을 때는 하나만 갈려도 0%와 100%를 오가서, 이만큼 열린 뒤부터 비율을 보여 준다 */
const PERCENT_FROM = 10;

/** 둘 다 골라 답이 열린 게임. 같은 답의 비율을 위에 두고, 같은 답과 갈린 답을 나눠 본다 */
export const ResultList = ({
  results,
  me,
  partner,
  seenAt,
  onSeen,
  onPlay,
}: {
  /** 최근에 열린 것부터 */
  results: IBalanceGame[];
  me: IPerson;
  partner: IPerson;
  seenAt: string | null;
  onSeen: (openedAt: string) => void;
  onPlay: () => void;
}) => {
  const [filter, setFilter] = useState<TMatchFilter>("all");
  // 보는 동안 seenAt이 바로 따라 올라와서, 들어올 때 값을 붙잡아 둬야 새로 열린 점이 남는다.
  const [seenBefore] = useState(seenAt);
  const isActive = useIsScreenActive();
  const latest = results[0]?.openedAt;
  useEffect(() => {
    if (isActive && latest && latest !== seenAt) onSeen(latest);
  }, [isActive, latest, seenAt, onSeen]);
  if (results.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-14 text-center text-muted">
        <p className="break-keep">
          아직 열린 답이 없어요.
          <br />둘 다 고르면 여기에 서로의 답이 모여요.
        </p>
        <Button variant="primary" onClick={onPlay}>
          고르러 가기
        </Button>
      </div>
    );
  }
  const same = results.filter(isMatched);
  const different = results.filter(game => !isMatched(game));
  const percent = results.length >= PERCENT_FROM ? matchPercentOf(results) : undefined;
  const shown = { all: results, same, different }[filter];
  return (
    <>
      <section aria-label="같은 답의 비율" className="mt-3 rounded-3xl border border-line bg-card p-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="min-w-0 break-keep">
            {results.length}개 중 <b>{same.length}개</b>가 같아요
          </p>
          {percent !== undefined && <b className="shrink-0 text-[1.5rem] leading-none text-thread tabular-nums">{percent}%</b>}
        </div>
        {percent === undefined ? (
          <p className="mt-0.5 mb-3 text-[0.85rem] break-keep text-muted">{PERCENT_FROM}개가 열리면 몇 %가 같은지 나와요</p>
        ) : (
          <div aria-hidden className="mt-2.5 mb-3.5 h-2 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-thread" style={{ width: `${percent}%` }} />
          </div>
        )}
        <Segmented
          isWide
          label="볼 답"
          options={[
            { id: "all", label: `전체 ${results.length}` },
            { id: "same", label: `같아요 ${same.length}` },
            { id: "different", label: `달라요 ${different.length}` },
          ]}
          value={filter}
          onChange={setFilter}
        />
      </section>
      {shown.length === 0 && <p className="py-12 text-center text-muted">{filter === "same" ? "아직 같은 답이 없어요" : "아직 갈린 답이 없어요"}</p>}
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {shown.map(game => (
          <li key={game.id} className="relative grid grid-cols-2 gap-1 rounded-2xl border border-line bg-card p-1">
            <ChoiceTile isCompact game={game} choice="a" me={me} partner={partner} />
            <ChoiceTile isCompact game={game} choice="b" me={me} partner={partner} />
            {!isMatched(game) && (
              <div className="col-span-2 flex justify-end">
                <TalkButton isSmall gameId={game.id} />
              </div>
            )}
            {isUnseenResult(game, seenBefore) && (
              <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-paper bg-thread box-content">
                <span className="sr-only">새로 열린 답</span>
              </span>
            )}
          </li>
        ))}
      </ul>
    </>
  );
};
