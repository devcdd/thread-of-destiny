import type { CSSProperties } from "react";
import type { TOutcome } from "@/features/pet/meet/minigame";
import { cx } from "@/shared/ui/ui";

const COLORS = ["#ff8fa6", "#ffd45c", "#8fd0ea", "#a8dd8f", "#c9b4f2", "#ff9d5c"];

/** 터져 나오는 색종이. 고르게 퍼지되 줄지어 보이지 않게 거리와 때를 어긋나게 둔다 */
const PIECES = Array.from({ length: 34 }, (_, i) => {
  const angle = (i / 34) * Math.PI * 2 + (i % 3) * 0.16;
  const reach = 7 + ((i * 37) % 60) / 10;
  return {
    color: COLORS[i % COLORS.length]!,
    isRound: i % 4 === 0,
    dx: `${(Math.cos(angle) * reach).toFixed(1)}rem`,
    dy: `${(Math.sin(angle) * reach * 0.8 - 2.5).toFixed(1)}rem`,
    turn: `${((i * 97) % 720) - 360}deg`,
    delay: (i % 5) * 26,
  };
});

/** 부모의 가운데에서 색종이를 한 번 터뜨린다. 부모는 relative여야 한다 */
export const Confetti = ({ delay = 0 }: { delay?: number }) =>
  PIECES.map(({ color, isRound, dx, dy, turn, delay: own }, i) => (
    <span
      key={i}
      aria-hidden
      className="splash-confetti absolute top-1/2 left-1/2"
      style={{ background: color, borderRadius: isRound ? "999px" : "2px", animationDelay: `${delay + own}ms`, "--dx": dx, "--dy": dy, "--turn": turn } as CSSProperties}
    />
  ));

/** 글자가 하나씩 튀어나오는 큰 문구. 색은 splash-letter의 변수로 바꾼다 */
export const SplashWord = ({ text, delay = 120, className }: { text: string; delay?: number; className?: string }) => (
  <span aria-hidden className={cx("flex leading-none font-bold", className)}>
    {[...text].map((letter, i) => (
      <span key={i} className="splash-letter whitespace-pre" style={{ animationDelay: `${delay + i * 70}ms` }}>
        {letter}
      </span>
    ))}
  </span>
);

const RESULT_COLORS: Record<TOutcome, string> = {
  win: "",
  lose: "[--letter-line:#33456f] [--letter:#b4d3f6]",
  draw: "[--letter-line:#7a2f4e] [--letter:#ffb9cd]",
  together: "[--letter-line:#7a2f4e] [--letter:#ffb9cd]",
};

/** 미니게임이 끝난 판 위에 잠깐 뜨는 결과. 이긴 돌을 먼저 볼 수 있게 조금 늦게 나오고, 저절로 사라진다. 결과는 판 위의 글자가 읽어 준다. hasConfetti면 빛줄기와 색종이를 같이 터뜨린다 */
export const ResultSplash = ({ outcome, text, hasConfetti }: { outcome: TOutcome; text: string; hasConfetti: boolean }) => (
  <div aria-hidden className={cx("splash-result pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-2xl", !hasConfetti && RESULT_COLORS[outcome])}>
    <span className="relative isolate">
      {hasConfetti && (
        <>
          <span className="gift-rays [--rays:23rem]" />
          <Confetti delay={700} />
        </>
      )}
      <SplashWord text={text} delay={620} className={text.length > 6 ? "text-[2.4rem]" : "text-[2.9rem]"} />
    </span>
  </div>
);
