import { ShareButton } from "@/features/chat/components/ShareButton";
import type { IBalanceGame, TBalanceChoice } from "@/features/balance/api";
import { josa } from "@/shared/lib/josa";
import { Button, cx } from "@/shared/ui/ui";
import { ChoiceTile, type IPerson } from "./ChoiceTile";

const statusOf = (game: IBalanceGame, partnerName: string) => {
  if (game.mine && game.partner) return game.mine === game.partner ? "둘 다 같은 걸 골랐어요!" : "답이 갈렸어요. 왜 골랐는지 이야기해 볼까요?";
  if (game.mine) return `${josa(partnerName, "이", "가")} 고르면 서로의 답이 열려요.`;
  if (game.partnerAnswered) return "고르면 바로 답이 열리고, 그 뒤에는 바꿀 수 없어요.";
  return "둘 다 고르면 서로의 답이 열려요.";
};

/** 지금 고를 게임 한 장 */
export const PlayCard = ({
  game,
  me,
  partner,
  isSkipped,
  progress,
  isPending,
  error,
  onPick,
  onNext,
  onSkip,
}: {
  game: IBalanceGame;
  me: IPerson;
  partner: IPerson;
  /** 전에 건너뛰어서 맨 뒤로 갔던 게임인지 */
  isSkipped: boolean;
  progress: { picked: number; total: number };
  isPending: boolean;
  error: Error | null;
  onPick: (choice: TBalanceChoice) => void;
  onNext: () => void;
  /** 뒤에 남은 게임이 없으면 주지 않는다 */
  onSkip?: () => void;
}) => {
  const isOpened = Boolean(game.mine && game.partner);
  const isSplit = isOpened && game.mine !== game.partner;
  const tile = (choice: TBalanceChoice) => (
    <ChoiceTile game={game} choice={choice} me={me} partner={partner} isDisabled={isPending} onPick={isOpened ? undefined : onPick} />
  );
  return (
    <section aria-label="지금 고를 밸런스게임" className="mt-3 rounded-3xl border border-line bg-card p-4">
      <div className="flex min-h-6 items-center gap-2 text-[0.8rem] text-muted">
        {!game.mine &&
          (game.partnerAnswered ? (
            <span className="min-w-0 truncate rounded-full bg-thread/15 px-2 py-0.5 text-thread-strong">{josa(partner.name, "이", "가")} 먼저 골랐어요</span>
          ) : (
            isSkipped && <span className="min-w-0 truncate rounded-full bg-paper px-2 py-0.5">건너뛴 게임이에요</span>
          ))}
        <span className="ml-auto shrink-0 tabular-nums">
          {progress.total}개 중 {progress.picked}개 고름
        </span>
      </div>
      <div className="mt-3 flex flex-col items-stretch gap-2">
        {tile("a")}
        <span aria-hidden className="self-center text-[0.85rem] font-bold text-thread">
          VS
        </span>
        {tile("b")}
      </div>
      <div className={cx("mt-3 flex items-center gap-2", isSplit && "flex-wrap justify-end")}>
        <p
          role="status"
          className={cx("min-w-0 flex-1 text-[0.85rem] break-keep", isSplit && "basis-full", isOpened && !isSplit ? "font-bold text-thread" : "text-muted")}
        >
          {statusOf(game, partner.name)}
        </p>
        {isSplit && <ShareButton card={{ gameId: game.id }} />}
        {game.mine ? (
          <Button variant="primary" onClick={onNext}>
            다음
          </Button>
        ) : (
          onSkip && (
            <Button variant="ghost" disabled={isPending} onClick={onSkip}>
              건너뛰기
            </Button>
          )
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-[0.85rem] text-thread">
          {error.message}
        </p>
      )}
    </section>
  );
};
