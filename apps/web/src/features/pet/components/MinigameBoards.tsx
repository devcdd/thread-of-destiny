import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { CARD_FACES, FOUR_COLS, FOUR_ROWS, isMyTurn, MISS_MS, missedCardsOf, OMOK_SIZE, type IMinigame } from "@/features/pet/meet/minigame";
import { FOOD, HELD } from "@/features/pet/parts.js";
import { OWN_SOUND } from "@/features/pet/sound/usePetSound";
import { cx } from "@/shared/ui/ui";
import { Doodle } from "./PetIcons";

const LINE = "var(--game-line-day)";

/** 1번과 2번의 돌 색 */
const STONES = {
  omok: ["#4d4649", "#fdf8f1"],
  four: ["#db7468", "#efcb6d"],
} as const;

export const stoneStyleOf = (kind: "omok" | "four", player: number): CSSProperties => ({ background: STONES[kind][player - 1], boxShadow: `0 0 0 var(--game-line-width) ${LINE}` });

const POP = "origin-center [transform-box:fill-box] motion-safe:animate-[combo-pop_220ms_ease-out]";

const OMOK_LINES = Array.from({ length: OMOK_SIZE }, (_, at) => `M${at + 0.5} .5V${OMOK_SIZE - 0.5}M.5 ${at + 0.5}H${OMOK_SIZE - 0.5}`).join("");
const OMOK_STARS = [3, 11].flatMap(x => [3, 11].map(y => [x, y] as const)).concat([[7, 7]]);
/** 판자의 나뭇결. 가로로 흐르고 줄마다 굽이가 다르다 */
const GRAIN = Array.from({ length: 22 }, (_, at) => {
  const y = at * 0.7 + ((at * 37) % 10) * 0.03;
  const bend = (((at * 53) % 17) / 17 - 0.5) * 0.9;
  return `M-1 ${y}C3 ${y + bend} 6 ${y - bend} 9 ${y + bend * 0.6}S14 ${y - bend * 0.7} 17 ${y}`;
}).join("");
const ARROWS: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/**
 * 오목판. 칸이 손가락보다 작아서 누르면 바로 두지 않고 자리만 잡는다. 끌어서 옮기고, 같은 자리를 한 번 더 누르거나 두기 버튼을 누르면 둔다.
 * spot은 잡아 둔 자리다
 */
export const OmokBoard = ({ game, spot, onSpot, onPlace }: { game: IMinigame; spot?: number; onSpot: (at: number) => void; onPlace: (at: number) => void }) => {
  const canPlay = isMyTurn(game);
  const pressRef = useRef<{ id: number; again?: number }>(undefined);
  const spotAt = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const cellOf = (offset: number, size: number) => Math.min(OMOK_SIZE - 1, Math.max(0, Math.floor((offset / size) * OMOK_SIZE)));
    return cellOf(event.clientY - rect.top, rect.height) * OMOK_SIZE + cellOf(event.clientX - rect.left, rect.width);
  };
  const take = (at: number) => {
    if (game.cells[at] === 0 && at !== spot) onSpot(at);
  };
  const press = (event: KeyboardEvent) => {
    const arrow = ARROWS[event.key];
    if (!canPlay) return;
    if (arrow) {
      event.preventDefault();
      const from = spot ?? Math.floor(game.cells.length / 2);
      const x = (from % OMOK_SIZE) + (spot === undefined ? 0 : arrow[0]);
      const y = Math.floor(from / OMOK_SIZE) + (spot === undefined ? 0 : arrow[1]);
      if (x >= 0 && x < OMOK_SIZE && y >= 0 && y < OMOK_SIZE) onSpot(y * OMOK_SIZE + x);
    } else if ((event.key === "Enter" || event.key === " ") && spot !== undefined && game.cells[spot] === 0) {
      event.preventDefault();
      onPlace(spot);
    }
  };
  const [spotX, spotY] = spot === undefined ? [0, 0] : [(spot % OMOK_SIZE) + 0.5, Math.floor(spot / OMOK_SIZE) + 0.5];
  return (
    <div className="rounded-[1.1rem] bg-[#cfa577] p-1.5 shadow-[inset_0_0_0_var(--game-line-width)_var(--game-line-day)]">
      <div
        role="application"
        tabIndex={0}
        aria-label="오목판. 방향키로 자리를 고르고 Enter로 둬요"
        className="aspect-square w-full touch-none overflow-hidden rounded-xl bg-[#ecd0a6] shadow-[0_0_0_var(--game-line-width)_var(--game-line-day)] outline-none select-none focus-visible:ring-2 focus-visible:ring-[#5a3a26]/60"
        onKeyDown={press}
        onPointerDown={event => {
          if (!canPlay || event.button !== 0 || pressRef.current) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          const at = spotAt(event);
          pressRef.current = { id: event.pointerId, again: at === spot ? at : undefined };
          take(at);
        }}
        onPointerMove={event => {
          const held = pressRef.current;
          if (!canPlay || held?.id !== event.pointerId) return;
          const at = spotAt(event);
          if (at !== held.again) held.again = undefined;
          take(at);
        }}
        onPointerUp={event => {
          const held = pressRef.current;
          if (held?.id !== event.pointerId) return;
          pressRef.current = undefined;
          if (canPlay && held.again !== undefined && game.cells[held.again] === 0) onPlace(held.again);
        }}
        onPointerCancel={() => {
          pressRef.current = undefined;
        }}
      >
        <svg viewBox={`0 0 ${OMOK_SIZE} ${OMOK_SIZE}`} className="size-full" aria-hidden>
          <path d={GRAIN} fill="none" stroke="#b9793f" strokeWidth={0.07} opacity={0.26} />
          <path d={OMOK_LINES} stroke="#74472a" strokeWidth={0.045} opacity={0.75} />
          {OMOK_STARS.map(([x, y]) => (
            <circle key={`${x},${y}`} cx={x + 0.5} cy={y + 0.5} r={0.11} fill="#6a3f25" />
          ))}
          {canPlay && spot !== undefined && (
            <>
              {/* 손가락이 자리를 가려도 어디인지 보이게 가로세로 줄을 판 끝까지 긋는다. */}
              <path d={`M${spotX} 0V${OMOK_SIZE}M0 ${spotY}H${OMOK_SIZE}`} stroke="#e8695a" strokeWidth={0.1} opacity={0.75} />
              {game.cells[spot] === 0 && <circle cx={spotX} cy={spotY} r={0.43} fill={STONES.omok[game.me - 1]} stroke="#e8695a" strokeWidth={0.09} opacity={0.85} />}
            </>
          )}
          {game.cells.map((who, at) =>
            who === 0 ? null : (
              <g key={at} transform={`translate(${(at % OMOK_SIZE) + 0.5} ${Math.floor(at / OMOK_SIZE) + 0.5})`}>
                <circle r={0.42} fill={STONES.omok[who - 1]} stroke={LINE} strokeWidth={0.07} className={at === game.last ? POP : undefined} />
              </g>
            ),
          )}
          {game.last >= 0 && game.line.length === 0 && <circle cx={(game.last % OMOK_SIZE) + 0.5} cy={Math.floor(game.last / OMOK_SIZE) + 0.5} r={0.13} fill="#e8695a" />}
          {game.line.map(at => (
            <circle key={at} cx={(at % OMOK_SIZE) + 0.5} cy={Math.floor(at / OMOK_SIZE) + 0.5} r={0.43} fill="none" stroke="#e8695a" strokeWidth={0.14} />
          ))}
        </svg>
      </div>
    </div>
  );
};

const HOLES = Array.from({ length: FOUR_COLS * FOUR_ROWS }, (_, at) => {
  const x = (at % FOUR_COLS) + 0.5;
  const y = Math.floor(at / FOUR_COLS) + 0.5;
  return `M${x - 0.4} ${y}a.4 .4 0 1 0 .8 0a.4 .4 0 1 0 -.8 0Z`;
}).join("");

/** 사목판. 줄을 누르면 그 줄 위에서 떨어진다 */
export const FourBoard = ({ game, onPlace }: { game: IMinigame; onPlace: (col: number) => void }) => {
  const canPlay = isMyTurn(game);
  return (
    <div className="relative aspect-[7/6] w-full overflow-hidden rounded-2xl bg-[#8fb1da] select-none after:pointer-events-none after:absolute after:inset-0 after:rounded-2xl after:shadow-[inset_0_0_0_var(--game-line-width)_var(--game-line-day)]">
      <svg viewBox={`0 0 ${FOUR_COLS} ${FOUR_ROWS}`} className="size-full" aria-hidden>
        <rect width={FOUR_COLS} height={FOUR_ROWS} fill="#fff6e6" />
        {game.cells.map((who, at) => {
          if (who === 0) return null;
          const row = Math.floor(at / FOUR_COLS);
          return (
            <g
              key={at}
              className={at === game.last ? "motion-safe:animate-[disc-drop_340ms_cubic-bezier(0.5,0,0.9,0.6)]" : undefined}
              style={{ "--drop": `${-row - 1}px` } as CSSProperties}
            >
              <g transform={`translate(${(at % FOUR_COLS) + 0.5} ${row + 0.5})`}>
                <circle r={0.45} fill={STONES.four[who - 1]} />
                <circle r={0.24} fill="none" stroke={LINE} strokeWidth={0.045} opacity={0.45} />
              </g>
            </g>
          );
        })}
        <path d={`M0 0H${FOUR_COLS}V${FOUR_ROWS}H0Z${HOLES}`} fill="#8fb1da" fillRule="evenodd" />
        {game.cells.map((_, at) => (
          <circle key={at} cx={(at % FOUR_COLS) + 0.5} cy={Math.floor(at / FOUR_COLS) + 0.5} r={0.4} fill="none" stroke={LINE} strokeWidth={0.05} />
        ))}
        {game.last >= 0 && game.line.length === 0 && <circle cx={(game.last % FOUR_COLS) + 0.5} cy={Math.floor(game.last / FOUR_COLS) + 0.5} r={0.1} fill="#fff" stroke={LINE} strokeWidth={0.04} />}
        {game.line.map(at => (
          <circle key={at} cx={(at % FOUR_COLS) + 0.5} cy={Math.floor(at / FOUR_COLS) + 0.5} r={0.4} fill="none" stroke="#fff" strokeWidth={0.12} className="motion-safe:animate-pulse" />
        ))}
      </svg>
      <div className="absolute inset-0 grid grid-cols-7">
        {Array.from({ length: FOUR_COLS }, (_, col) => (
          <button
            key={col}
            type="button"
            {...OWN_SOUND}
            aria-label={`${col + 1}번째 줄에 떨어뜨리기`}
            disabled={!canPlay || game.cells[col] !== 0}
            onClick={() => onPlace(col)}
            className="outline-none enabled:hover:bg-white/20 enabled:focus-visible:bg-white/30 enabled:active:bg-white/40"
          />
        ))}
      </div>
    </div>
  );
};

const FoodArt = ({ face }: { face: number }) => {
  const name = CARD_FACES[face];
  if (!name) return null;
  const art = (FOOD[name] ?? HELD[name]) as () => string;
  return (
    <Doodle className="size-[86%]">
      <g transform="translate(24 36.4) scale(.84)" strokeWidth={3} dangerouslySetInnerHTML={{ __html: art() }} />
    </Doodle>
  );
};

const CARD = "absolute inset-0 flex items-center justify-center rounded-xl shadow-[inset_0_0_0_var(--game-line-width)_var(--game-line-day)] backface-hidden";

/** 카드 뒤집기판. 틀린 두 장은 잠깐 보여 준 뒤 덮는다. rev는 판이 바뀐 번호다 */
export const CardsBoard = ({ game, rev, onPlace }: { game: IMinigame; rev: number; onPlace: (at: number) => void }) => {
  const [coveredRev, setCoveredRev] = useState(0);
  const missed = missedCardsOf(game);
  const isMiss = missed.length > 0;
  useEffect(() => {
    if (!isMiss) return;
    const timer = setTimeout(() => setCoveredRev(rev), MISS_MS);
    return () => clearTimeout(timer);
  }, [isMiss, rev]);
  const canPlay = isMyTurn(game);
  return (
    <div className="grid aspect-square w-full [--doodle-ink:var(--game-line-day)] grid-cols-5 grid-rows-4 gap-1.5 select-none">
      {game.cells.map((owner, at) => {
        const isOpen = owner !== 0 || (game.open.includes(at) && !(isMiss && coveredRev === rev));
        const isPicked = game.open.length === 1 && game.open[0] === at;
        return (
          <button
            key={at}
            type="button"
            {...OWN_SOUND}
            aria-label={`${at + 1}번 카드${isOpen ? ", 뒤집힘" : ""}`}
            disabled={!canPlay || owner !== 0 || isPicked}
            onClick={() => onPlace(at)}
            className="relative rounded-xl outline-none [perspective:600px] enabled:active:scale-95 focus-visible:ring-2 focus-visible:ring-ink/50"
          >
            <span className={cx("absolute inset-0 transition-transform duration-300 [transform-style:preserve-3d] motion-reduce:transition-none", isOpen && "[transform:rotateY(180deg)]")}>
              <span className={cx(CARD, "bg-[#ecb0c0]")}>
                <span className="absolute inset-[11%] rounded-lg border-2 border-white/55" />
                <svg viewBox="0 0 24 24" className="w-[46%]" aria-hidden>
                  <path d="M12 20C6 16 3 12.6 3 8.8 3 6.2 4.9 4.4 7.2 4.4c2 0 3.7 1.2 4.8 3.2 1.1-2 2.8-3.2 4.8-3.2 2.3 0 4.2 1.8 4.2 4.4 0 3.8-3 7.2-9 11.2Z" fill="#fff6f0" stroke={LINE} strokeWidth={1.3} strokeLinejoin="round" />
                </svg>
              </span>
              <span
                className={cx(
                  CARD,
                  "[transform:rotateY(180deg)]",
                  owner === 0
                    ? "bg-[#fdf8f1]"
                    : owner === game.me
                      ? "bg-[#fadbe2]"
                      : "bg-[#d8e3f0]",
                )}
              >
                {game.faces[at] !== undefined && <FoodArt face={game.faces[at]} />}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
};
