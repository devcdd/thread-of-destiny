import { useState } from "react";
import { isMyTurn, MINIGAME_LABELS, outcomeOf, pairsOf, type IMinigame, type TOutcome } from "@/features/pet/meet/minigame";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { cx } from "@/shared/ui/ui";
import { CharacterFace } from "./Character";
import { CardsBoard, FourBoard, OmokBoard, STONE_FILLS } from "./MinigameBoards";

const OUTCOMES: Record<TOutcome, string> = { win: "이겼어요!", lose: "졌어요", draw: "비겼어요" };

const Player = ({ name, spec, game, isMine }: { name: string; spec?: ICharacterSpec; game: IMinigame; isMine: boolean }) => {
  const player = isMine ? game.me : 3 - game.me;
  const isTurn = game.status === "playing" && game.turn === player;
  return (
    <div className={cx("flex min-w-0 flex-1 items-center gap-1.5 rounded-full border-2 p-0.5", isMine ? "pr-2.5" : "flex-row-reverse pl-2.5 text-right", isTurn ? "border-[#2d2b28] bg-[#fff0c2]" : "border-transparent")}>
      <CharacterFace character={spec} label="" color={isMine ? "#f7b2c4" : "#8fb4e3"} size={34} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.8rem] leading-tight font-bold">{name}</span>
        <span className={cx("flex items-center gap-1 text-[0.72rem] leading-tight text-[#2d2b28]/65 tabular-nums", !isMine && "justify-end")}>
          {game.kind === "cards" ? (
            `${pairsOf(game, player)}쌍`
          ) : (
            <>
              <span className="size-3 shrink-0 rounded-full border border-[#2d2b28]" style={{ background: STONE_FILLS[game.kind][player - 1] }} />
              {game.kind === "omok" ? (player === 1 ? "흑돌" : "백돌") : player === 1 ? "빨강" : "노랑"}
            </>
          )}
        </span>
      </span>
    </div>
  );
};

const PLAIN = "h-11 shrink-0 rounded-full px-3.5 text-[0.88rem] font-bold text-[#2d2b28]/70 active:bg-[#2d2b28]/8";
const STRONG = "h-11 min-w-28 shrink-0 rounded-full border-2 border-[#2d2b28] bg-[#f6cf5f] px-5 text-[0.95rem] font-bold text-[#2d2b28] shadow-sm active:scale-95 disabled:opacity-40";

/**
 * 미니게임의 판. 만나기 화면을 위아래로 나눠 아래쪽에 두어서, 위에 두 캐릭터가 계속 보인다.
 * 접으면 판은 그대로 두고 만나기로 돌아간다
 */
export const MinigamePanel = ({
  game,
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
  const outcome = outcomeOf(game);
  const isMine = isMyTurn(game);
  // 상대가 두고 나면 잡아 둔 자리에 이미 돌이 있을 수 있다.
  const aim = isMine && spot !== undefined && game.cells[spot] === 0 ? spot : undefined;
  const [mine, theirs] = game.wins;

  return (
    <section
      aria-label={MINIGAME_LABELS[game.kind]}
      className={cx(
        // 둥근 모서리 뒤로 바탕색이 비치지 않게 장면 위로 조금 겹친다.
        "relative z-10 -mt-5 flex shrink-0 flex-col items-center gap-2 rounded-t-3xl border-t-2 border-[#2d2b28] bg-[#fffaf3] px-3 pt-2 pb-[max(0.6rem,env(safe-area-inset-bottom))] text-[#2d2b28]",
        "lying:mt-0 lying:w-76 lying:justify-center lying:rounded-none lying:border-t-0 lying:border-l-2",
      )}
    >
      <div className="flex w-full max-w-[30rem] items-center gap-1">
        <Player name={names.me} spec={specs.me} game={game} isMine />
        <p aria-live="polite" className="shrink-0 px-1 text-center">
          <span className={cx("block text-[0.95rem] leading-tight font-bold", outcome && "text-[1.05rem] motion-safe:animate-[combo-pop_300ms_ease-out]")}>
            {outcome ? OUTCOMES[outcome] : !isMateIn ? "자리 비움" : isMine ? "내 차례" : "상대 차례"}
          </span>
          {mine + theirs > 0 && (
            <span className="block text-[0.72rem] leading-tight text-[#2d2b28]/60 tabular-nums">
              {mine} : {theirs}
            </span>
          )}
        </p>
        <Player name={names.mate} spec={specs.mate} game={game} isMine={false} />
      </div>

      <div className={cx("w-[min(100%,calc(100dvh-19rem),30rem)]", "lying:w-[calc(100dvh-8.5rem)]")}>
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
      </div>

      <div className="flex min-h-11 w-full max-w-[30rem] items-center justify-between">
        {invite ? (
          <>
            <button type="button" className={PLAIN} disabled={isPending} onClick={onQuit}>
              {invite.me === 1 ? "그만두기" : "다음에"}
            </button>
            {invite.me === 1 ? (
              <span className="pr-2 text-[0.85rem] text-[#2d2b28]/65">대답을 기다려요</span>
            ) : (
              <span className="flex min-w-0 items-center gap-2">
                <span className="text-right text-[0.85rem] leading-tight font-bold break-keep">{josa(MINIGAME_LABELS[invite.kind], "을", "를")} 또 하재요</span>
                <button type="button" className={STRONG} disabled={isPending} onClick={onAccept}>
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
            <button type="button" className={STRONG} disabled={isPending} onClick={onAgain}>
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
              <button type="button" className={STRONG} disabled={aim === undefined || isPending} onClick={() => aim !== undefined && onPlace(aim)}>
                두기
              </button>
            ) : (
              <span className="pr-2 text-[0.78rem] text-[#2d2b28]/60">{game.kind === "four" ? "네 개를 이으면 이겨요" : "맞히면 한 번 더 해요"}</span>
            )}
          </>
        )}
      </div>

      {isQuitting && (
        <ConfirmDialog
          title="게임을 그만할까요?"
          description="지금 하던 판이 두 사람 모두에게서 사라져요."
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
