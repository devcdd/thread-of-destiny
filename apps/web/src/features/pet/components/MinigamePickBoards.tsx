import type { CSSProperties, ReactNode } from "react";
import { isMyTurn, type IMinigame } from "@/features/pet/meet/minigame";
import { HANDS, isMatched, matchesOf, RPS_WINS, roundWinsOf, SAME_ROUNDS, sameEndingOf, type IPicks, type TPickPhase } from "@/features/pet/meet/pickGame";
import { cx } from "@/shared/ui/ui";
import { HandIcon } from "./MeetIcons";

const LINE = "var(--game-line-day)";
const MINE = "#ffd9e3";
const THEIRS = "#d3e5fa";
const ROCK = 1;

const POP = "motion-safe:animate-[combo-pop_260ms_ease-out]";

interface IPickBoardProps {
  game: IMinigame & { picks: IPicks };
  phase: TPickPhase;
  onPick: (at: number) => void;
}

const Heart = ({ className, fill, line = LINE }: { className?: string; fill: string; line?: string }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden>
    <path d="M12 20.6C5.8 16.4 2.6 13 2.6 8.9c0-2.8 2-4.8 4.6-4.8 2 0 3.8 1.2 4.8 3.3 1-2.1 2.8-3.3 4.8-3.3 2.6 0 4.6 2 4.6 4.8 0 4.1-3.2 7.5-9.4 11.7Z" fill={fill} stroke={line} strokeWidth={1.7} strokeLinejoin="round" />
  </svg>
);

/** 상대가 고르기를 기다리는 표시 */
const Dots = () => (
  <span className="flex gap-1.5" aria-hidden>
    {[0, 1, 2].map(each => (
      <span key={each} className="size-2.5 rounded-full bg-[#4a3a34]/65 motion-safe:animate-bounce" style={{ animationDelay: `${each * 140}ms` }} />
    ))}
  </span>
);

const BADGE = "col-start-1 row-start-1 rounded-full bg-[#fffaf2] px-3 py-1 text-[1rem] leading-tight font-bold whitespace-nowrap text-[#4a3a34] shadow-[0_0_0_var(--game-line-width)_var(--game-line-day)]";

/** 판 한가운데에 뜨는 말. 세는 동안에는 words를 하나씩 바꿔 보인다 */
const Middle = ({ phase, words, children }: { phase: TPickPhase; words: readonly string[]; children?: ReactNode }) => (
  <div className="pointer-events-none absolute inset-0 z-1 grid place-content-center place-items-center">
    {phase === "count"
      ? words.map((word, at) => (
          <span key={word} aria-hidden className={cx(BADGE, "animate-[beat-word_300ms_linear_both] text-[1.35rem]")} style={{ animationDelay: `${at * 300}ms` }}>
            {word}
          </span>
        ))
      : children}
  </div>
);

const SideOfHand = ({ color, label, isFaded, isWinner, children }: { color: string; label: string; isFaded?: boolean; isWinner?: boolean; children: ReactNode }) => (
  <div className="relative flex min-h-0 min-w-0 flex-col items-center justify-center pb-6" style={{ background: isWinner ? "#ffe08a" : color }}>
    <span className={cx("flex min-h-0 flex-1 items-center justify-center", isFaded && "opacity-45")}>{children}</span>
    <span className="absolute inset-x-1 bottom-1.5 truncate text-center text-[0.85rem] leading-tight font-bold">{label}</span>
  </div>
);

/** 가위바위보판. 위에 두 사람이 낸 손이 마주 보고, 아래에서 낼 것을 고른다 */
export const RpsBoard = ({ game, phase, onPick }: IPickBoardProps) => {
  const { picks, me, status } = game;
  const canPick = isMyTurn(game) && phase === "pick";
  const opened = phase === "show" || status === "over" ? picks.rounds.at(-1) : undefined;
  const isWon = !!opened && opened.winner === me;
  const isLost = !!opened && opened.winner !== 0 && !isWon;
  const handOf = (hand: number, isMate: boolean, motion?: string) => (
    <span key={`${phase}${hand}`} className={motion}>
      <HandIcon hand={hand} className={cx("size-[min(5.75rem,calc((100dvh-19rem)*0.42))] lying:size-[min(5.75rem,calc((100dvh-8.5rem)*0.34))]", isMate && "-scale-x-100")} />
    </span>
  );
  const shake = "motion-safe:animate-[fist-shake_300ms_ease-in-out_3]";
  return (
    <div className="flex h-full flex-col gap-2.5">
      <div className="relative grid min-h-0 flex-1 grid-cols-2 overflow-hidden rounded-2xl text-[#4a3a34] [--doodle-ink:#4a3a34] after:pointer-events-none after:absolute after:inset-0 after:rounded-2xl after:shadow-[inset_0_0_0_var(--game-line-width)_var(--game-line-day)]">
        <SideOfHand color={MINE} isWinner={isWon} isFaded={isLost} label={phase === "count" ? "" : opened ? HANDS[opened.mine]! : picks.mine >= 0 ? HANDS[picks.mine]! : "무엇을 낼까요?"}>
          {phase === "count" ? handOf(ROCK, false, shake) : opened ? handOf(opened.mine, false, POP) : picks.mine >= 0 ? handOf(picks.mine, false, POP) : <span className="text-[3rem] leading-none font-bold opacity-35 lying:text-[min(3rem,11dvh)]">?</span>}
        </SideOfHand>
        <SideOfHand color={THEIRS} isWinner={isLost} isFaded={isWon} label={phase === "count" ? "" : opened ? HANDS[opened.theirs]! : picks.isMateReady ? "골랐어요" : "고르는 중"}>
          {phase === "count" ? handOf(ROCK, true, shake) : opened ? handOf(opened.theirs, true, POP) : picks.isMateReady ? <Sealed /> : <Dots />}
        </SideOfHand>
        <span aria-hidden className="absolute inset-y-0 left-1/2 w-[1.5px] -translate-x-1/2" style={{ background: LINE }} />
        <Middle phase={phase} words={["가위", "바위", "보!"]}>
          {opened && status !== "over" && <span className={cx(BADGE, POP)}>{isWon ? "이겼어요" : isLost ? "졌어요" : "비겼어요"}</span>}
        </Middle>
      </div>
      <div role="group" aria-label="낼 것 고르기" className="grid h-20 shrink-0 grid-cols-3 gap-2.5">
        {HANDS.map((name, hand) => {
          const isPicked = phase === "pick" && picks.mine === hand;
          return (
            <button
              key={name}
              type="button"
              aria-pressed={isPicked}
              disabled={!canPick}
              onClick={() => onPick(hand)}
              className={cx("game-key flex flex-col items-center justify-center rounded-2xl text-[0.88rem] leading-tight font-bold", isPicked ? "[--key:#ffb65c]" : "disabled:opacity-50")}
            >
              <HandIcon hand={hand} className="size-12" />
              {name}
            </button>
          );
        })}
      </div>
    </div>
  );
};

/** 골랐지만 아직 펼치지 않은 것. 무엇인지는 이 화면도 모른다 */
const Sealed = () => (
  <span className={cx("flex h-20 w-15 items-center justify-center rounded-xl bg-[#8fb4e3] shadow-[inset_0_0_0_var(--game-line-width)_var(--game-line-day)]", POP)}>
    <Heart className="w-8" fill="#fff6f0" />
  </span>
);

/** 가위바위보에서 이긴 수만큼 채우는 동그라미 */
export const RpsPips = ({ game, player }: { game: IMinigame; player: number }) => {
  const wins = roundWinsOf(game, player);
  return (
    <span role="img" aria-label={`${wins}번 이김`} className="flex gap-1">
      {Array.from({ length: RPS_WINS }, (_, at) => (
        <span key={at} className={cx("size-3 rounded-full", at < wins && POP)} style={{ background: at < wins ? "#f8b93f" : "transparent", boxShadow: "inset 0 0 0 1.5px var(--color-ink)" }} />
      ))}
    </span>
  );
};

const OPTION_COLORS = ["#ffe3a3", "#cdeac0"];

/** 이심전심판. 문제마다 둘 가운데 하나를 고르고, 누가 무엇을 골랐는지는 얼굴로 보여 준다. 끝나면 고른 것을 모아 보여 준다 */
export const SameBoard = ({ game, phase, onPick, faces }: IPickBoardProps & { faces: { me: ReactNode; mate: ReactNode } }) => {
  const { picks, status } = game;
  if (status === "over") return <SameSummary game={game} />;
  const canPick = isMyTurn(game) && phase === "pick";
  const opened = phase === "show" ? picks.rounds.at(-1) : undefined;
  const round = phase === "show" ? picks.rounds.length - 1 : picks.rounds.length;
  const question = picks.questions[round];
  const mine = opened ? opened.mine : picks.mine;
  return (
    <div className="flex h-full flex-col gap-2.5">
      <div role="img" aria-label={`${SAME_ROUNDS}문제 가운데 ${round + 1}번째, 지금까지 ${matchesOf(game)}개 통함`} className="flex h-6 shrink-0 items-center justify-center gap-2">
        {Array.from({ length: SAME_ROUNDS }, (_, at) => {
          const done = picks.rounds[at];
          return (
            <span key={at} className={cx("flex", at > round && "opacity-35", done && at === round && POP)}>
              <Heart className={at === round ? "size-6" : "size-5"} fill={!done ? "var(--color-card)" : isMatched(done) ? "#e8695a" : "var(--color-line)"} line={at === round ? "var(--color-ink)" : "var(--game-line)"} />
            </span>
          );
        })}
      </div>
      <div key={round} role="group" aria-label="둘 가운데 하나 고르기" className="relative grid min-h-0 flex-1 grid-cols-2 gap-2.5 motion-safe:animate-[fade-in_200ms_ease-out]">
        {question?.map((name, at) => {
          const isMine = mine === at;
          const isTheirs = opened?.theirs === at;
          return (
            <button
              key={name}
              type="button"
              aria-pressed={isMine}
              disabled={!canPick}
              onClick={() => onPick(at)}
              style={{ "--key": OPTION_COLORS[at] } as CSSProperties}
              className={cx(
                "game-key relative flex min-w-0 flex-col items-center justify-center rounded-3xl px-2 pb-16 text-[1.3rem] leading-tight font-bold break-keep",
                isMine && "outline-3 -outline-offset-3 outline-[#cd7337]",
                !canPick && !isMine && !isTheirs && "opacity-50",
              )}
            >
              {name}
              <span className="absolute inset-x-0 bottom-3 flex h-9 items-center justify-center gap-1">
                {isMine && <span className={cx("flex", POP)}>{faces.me}</span>}
                {isTheirs && <span className={cx("flex", POP)}>{faces.mate}</span>}
              </span>
            </button>
          );
        })}
        <Middle phase={phase} words={["하나", "둘", "셋!"]}>
          {opened ? (
            <span className={cx(BADGE, "flex items-center gap-1.5", POP)}>
              {isMatched(opened) && <Heart className="size-5" fill="#e8695a" />}
              {isMatched(opened) ? "통했어요!" : "달랐어요"}
            </span>
          ) : (
            picks.mine >= 0 && (
              <span className={cx(BADGE, "py-2.5")}>
                <Dots />
              </span>
            )
          )}
        </Middle>
      </div>
    </div>
  );
};

const SameSummary = ({ game }: { game: IMinigame & { picks: IPicks } }) => (
  <div className="flex h-full flex-col gap-1.5">
    <p className="shrink-0 text-center text-[0.92rem] leading-snug font-bold break-keep">{sameEndingOf(matchesOf(game)).line}</p>
    <ol className="flex min-h-0 flex-1 flex-col gap-1.5 text-[0.9rem] font-bold text-[#4a3a34]">
      {game.picks.rounds.map((round, at) => {
        const question = game.picks.questions[at];
        return (
          <li key={at} className="grid min-h-0 flex-1 grid-cols-[1fr_1.5rem_1fr] items-stretch gap-1.5 text-center">
            <span className="flex items-center justify-center rounded-xl px-1 shadow-[inset_0_0_0_var(--game-line-width)_var(--game-line-day)]" style={{ background: MINE }}>
              {question?.[round.mine]}
            </span>
            <span role="img" aria-label={isMatched(round) ? "통함" : "다름"} className="flex items-center justify-center">
              {isMatched(round) ? <Heart className="size-6" fill="#e8695a" line="var(--game-line)" /> : <span className="h-[3px] w-3 rounded-full bg-ink/40" />}
            </span>
            <span className="flex items-center justify-center rounded-xl px-1 shadow-[inset_0_0_0_var(--game-line-width)_var(--game-line-day)]" style={{ background: THEIRS }}>
              {question?.[round.theirs]}
            </span>
          </li>
        );
      })}
    </ol>
  </div>
);
