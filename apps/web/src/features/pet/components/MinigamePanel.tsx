import { useState, type CSSProperties } from "react";
import { isMyTurn, MINIGAME_LABELS, outcomeOf, pairsOf, type IMinigame, type TMinigame, type TOutcome } from "@/features/pet/meet/minigame";
import { isPickGame, matchesOf, SAME_ROUNDS, sameEndingOf, shownGameOf, type IPicks } from "@/features/pet/meet/pickGame";
import { usePickPhase } from "@/features/pet/meet/usePickPhase";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { OWN_SOUND } from "@/features/pet/sound/usePetSound";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { cx } from "@/shared/ui/ui";
import { CharacterFace } from "./Character";
import { CardsBoard, FourBoard, OmokBoard, stoneStyleOf } from "./MinigameBoards";
import { RpsBoard, RpsPips, SameBoard } from "./MinigamePickBoards";
import { ResultSplash } from "./Splash";

const OUTCOMES: Record<Exclude<TOutcome, "together">, string> = { win: "이겼어요!", lose: "졌어요", draw: "비겼어요" };
/** 오목은 이 자리에 두기 버튼이 있다 */
const RULES: Record<Exclude<TMinigame, "omok">, string> = { cards: "맞히면 한 번 더 해요", four: "네 개를 이으면 이겨요", rps: "세 번 먼저 이기면 끝나요", same: "같은 것을 고르면 통해요" };
const FACE_COLORS = { me: "#f7b2c4", mate: "#8fb4e3" };

const hasPicks = (game: IMinigame): game is IMinigame & { picks: IPicks } => !!game.picks;

const Player = ({ name, spec, game, isMine, isTurn }: { name: string; spec?: ICharacterSpec; game: IMinigame; isMine: boolean; isTurn: boolean }) => {
  const player = isMine ? game.me : 3 - game.me;
  return (
    <div
      className={cx("flex min-w-0 flex-1 items-center gap-1.5 rounded-full p-1", isMine ? "pr-2.5" : "flex-row-reverse pl-2.5 text-right", isTurn && "game-tile")}
      style={isTurn ? ({ "--tile": "color-mix(in oklab, #ffc24f 52%, var(--color-card))" } as CSSProperties) : undefined}
    >
      <CharacterFace character={spec} label="" color={isMine ? FACE_COLORS.me : FACE_COLORS.mate} size={34} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.8rem] leading-tight font-bold">{name}</span>
        <span className={cx("flex items-center gap-1 text-[0.72rem] leading-tight text-ink/75 tabular-nums", !isMine && "justify-end")}>
          {game.kind === "cards" ? (
            `${pairsOf(game, player)}쌍`
          ) : game.kind === "rps" ? (
            <RpsPips game={game} player={player} />
          ) : game.kind === "same" ? (
            game.status === "playing" && (isTurn ? "고르는 중" : "골랐어요")
          ) : (
            <>
              <span className="size-3.5 shrink-0 rounded-full" style={stoneStyleOf(game.kind, player)} />
              {game.kind === "omok" ? (player === 1 ? "흑돌" : "백돌") : player === 1 ? "빨강" : "노랑"}
            </>
          )}
        </span>
      </span>
    </div>
  );
};

const PLAIN = "h-11 shrink-0 rounded-full px-3.5 text-[0.88rem] font-bold text-ink/80 active:bg-ink/10";
const STRONG = "game-key h-11 min-w-28 shrink-0 rounded-full px-5 text-[1rem] font-bold [--key:#ffb65c] disabled:opacity-45";

/**
 * 미니게임의 판. 만나기 화면을 위아래로 나눠 아래쪽에 두어서, 위에 두 캐릭터가 계속 보인다.
 * 접으면 판은 그대로 두고 만나기로 돌아간다
 */
export const MinigamePanel = ({
  game: board,
  rev,
  invite,
  names,
  specs,
  isMateIn,
  isPending,
  onPlace,
  onAgain,
  onAccept,
  onFold,
  onClose,
  onQuit,
}: {
  game: IMinigame;
  rev: number;
  /** 끝난 판을 두고 한 판 더 하자고 묻는 중인 게임 */
  invite?: IMinigame;
  names: { me: string; mate: string };
  specs: { me?: ICharacterSpec; mate?: ICharacterSpec };
  /** 상대가 만나기에 들어와 있는지 */
  isMateIn: boolean;
  isPending: boolean;
  onPlace: (at: number) => void;
  onAgain: () => void;
  onAccept: () => void;
  onFold: () => void;
  /** 끝난 판을 치운다 */
  onClose: () => void;
  onQuit: () => void;
}) => {
  const [spot, setSpot] = useState<number>();
  const [isQuitting, setIsQuitting] = useState(false);
  const phase = usePickPhase(board);
  const game = shownGameOf(board, phase);
  const outcome = outcomeOf(game);
  // 접었다 편 끝난 판에서는 결과를 다시 터뜨리지 않는다.
  const [playedId, setPlayedId] = useState<number>();
  if (game.status === "playing" && playedId !== game.id) setPlayedId(game.id);
  // 받는 곳이 없으면 Android의 뒤로 가기가 판을 둔 채 만나기에서 나가 버린다.
  useEscapeKey(outcome && !invite ? onClose : onFold);
  const isMine = isMyTurn(game) && phase === "pick";
  const isMateTurn = game.status === "playing" && phase === "pick" && (game.picks ? !game.picks.isMateReady : !isMine);
  const isPick = isPickGame(game.kind);
  const matches = matchesOf(game);
  // 상대가 두고 나면 잡아 둔 자리에 이미 돌이 있을 수 있다.
  const aim = isMine && spot !== undefined && game.cells[spot] === 0 ? spot : undefined;
  const [mine, theirs] = game.wins;
  const [mineLine, waitLine] = isPick ? ["골라 주세요", "기다려요"] : ["내 차례", "상대 차례"];
  const resultOf = (result: TOutcome, together: string) => (result === "together" ? together : OUTCOMES[result]);

  return (
    <section
      aria-label={MINIGAME_LABELS[game.kind]}
      className={cx(
        // 둥근 모서리 뒤로 바탕색이 비치지 않게 장면 위로 조금 겹친다.
        "relative z-10 -mt-5 flex shrink-0 flex-col items-center gap-2 rounded-t-[1.75rem] bg-paper px-3 pt-2.5 pb-[max(0.6rem,env(safe-area-inset-bottom))] text-ink shadow-[0_0_0_var(--game-line-width)_var(--game-line-day)]",
        "lying:mt-0 lying:w-76 lying:justify-center lying:rounded-none",
      )}
    >
      <div className="flex w-full max-w-[30rem] items-center gap-1">
        <Player name={names.me} spec={specs.me} game={game} isMine isTurn={isMine} />
        <p aria-live="polite" className="shrink-0 px-1 text-center">
          <span className={cx("block text-[0.95rem] leading-tight font-bold", outcome && "text-[1.05rem] motion-safe:animate-[combo-pop_300ms_ease-out]")}>
            {outcome ? resultOf(outcome, matches > 0 ? `${matches}개 통했어요` : "모두 달라요") : phase !== "pick" ? "공개해요" : !isMateIn && !game.solo ? "자리 비움" : isMine ? mineLine : waitLine}
          </span>
          {mine + theirs > 0 && game.kind !== "same" && (
            <span className="block text-[0.72rem] leading-tight text-ink/75 tabular-nums">
              {mine} : {theirs}
            </span>
          )}
        </p>
        <Player name={names.mate} spec={specs.mate} game={game} isMine={false} isTurn={isMateTurn} />
      </div>

      <div
        className={cx(
          "relative",
          // 동시에 고르는 판은 정사각형이 아니라서, 폭을 다 쓰고 높이를 정한다.
          isPick ? "h-[min(14rem,calc(100dvh-19rem))] w-full max-w-[30rem] lying:h-[min(14rem,calc(100dvh-8.5rem))]" : "w-[min(100%,calc(100dvh-19rem),30rem)] lying:w-[calc(100dvh-8.5rem)]",
        )}
      >
        {game.kind === "omok" && (
          <OmokBoard
            game={game}
            spot={aim}
            onSpot={at => {
              haptic("selection");
              setSpot(at);
            }}
            onPlace={onPlace}
          />
        )}
        {game.kind === "four" && <FourBoard game={game} onPlace={onPlace} />}
        {game.kind === "cards" && <CardsBoard game={game} rev={rev} onPlace={onPlace} />}
        {game.kind === "rps" && hasPicks(game) && <RpsBoard game={game} phase={phase} onPick={onPlace} />}
        {game.kind === "same" && hasPicks(game) && (
          <SameBoard
            game={game}
            phase={phase}
            onPick={onPlace}
            faces={{ me: <CharacterFace character={specs.me} label={names.me} color={FACE_COLORS.me} size={36} />, mate: <CharacterFace character={specs.mate} label={names.mate} color={FACE_COLORS.mate} size={36} /> }}
          />
        )}
        {outcome && playedId === game.id && (
          <ResultSplash key={game.id} outcome={outcome} text={resultOf(outcome, sameEndingOf(matches).word)} hasConfetti={outcome === "win" || matches === SAME_ROUNDS} />
        )}
      </div>

      <div className="flex min-h-11 w-full max-w-[30rem] items-center justify-between">
        {invite ? (
          <>
            <button type="button" className={PLAIN} disabled={isPending} onClick={onQuit}>
              {invite.me === 1 ? "그만두기" : "다음에"}
            </button>
            {invite.me === 1 ? (
              <span className="pr-2 text-[0.85rem] text-muted">대답을 기다려요</span>
            ) : (
              <span className="flex min-w-0 items-center gap-2">
                <span className="text-right text-[0.85rem] leading-tight font-bold break-keep">{josa(MINIGAME_LABELS[invite.kind], "을", "를")} {game.solo ? "하재요" : "또 하재요"}</span>
                <button type="button" {...OWN_SOUND} className={STRONG} disabled={isPending} onClick={onAccept}>
                  좋아요
                </button>
              </span>
            )}
          </>
        ) : outcome ? (
          <>
            <button type="button" className={PLAIN} onClick={onClose}>
              닫기
            </button>
            <button type="button" {...(game.solo && OWN_SOUND)} className={STRONG} disabled={isPending} onClick={onAgain}>
              한 판 더
            </button>
          </>
        ) : (
          <>
            <span className="flex">
              <button type="button" className={PLAIN} onClick={onFold}>
                접기
              </button>
              <button type="button" className={PLAIN} onClick={() => setIsQuitting(true)}>
                그만하기
              </button>
            </span>
            {game.kind === "omok" ? (
              <button type="button" {...OWN_SOUND} className={STRONG} disabled={aim === undefined || isPending} onClick={() => aim !== undefined && onPlace(aim)}>
                두기
              </button>
            ) : (
              <span className="pr-2 text-right text-[0.8rem] break-keep text-muted">{RULES[game.kind]}</span>
            )}
          </>
        )}
      </div>

      {isQuitting && (
        <ConfirmDialog
          title="게임을 그만할까요?"
          description={game.solo ? "지금 하던 판이 사라져요." : "지금 하던 판이 두 사람 모두에게서 사라져요."}
          confirmLabel="그만하기"
          cancelLabel="계속하기"
          tone="neutral"
          onConfirm={() => {
            setIsQuitting(false);
            onQuit();
          }}
          onClose={() => setIsQuitting(false)}
        />
      )}
    </section>
  );
};
