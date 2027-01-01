import type { CSSProperties, ReactNode } from "react";
import type { IPet, TPetAction } from "@/features/pet/api";
import type { IActionInfo } from "@/features/pet/careActions";
import { CARE_RULES, gainOf, waitTextOf } from "@/features/pet/careRules";
import { GAUGES, type TGaugeKey } from "@/features/pet/gauges";
import { OWN_SOUND } from "@/features/pet/sound/usePetSound";
import { cx } from "@/shared/ui/ui";

export const WANTS: Record<TGaugeKey, string> = { fullness: "배고파해요", energy: "졸려해요", happiness: "심심해해요" };

/** 펼친 것을 담는 판. 이름을 풍경이 아니라 판 위에 적어서 글자 테두리 없이 읽힌다 */
export const Tray = ({ id, label, className, children }: { id: string; label: string; className?: string; children: ReactNode }) => (
  <div id={id} role="group" aria-label={label} className={cx("game-float game-tile game-corner game-lift pointer-events-auto motion-safe:animate-[gift-open_160ms_ease-out]", className)}>
    {children}
  </div>
);

export const CountBadge = ({ count, className = "-top-1.5 -right-2" }: { count: number; className?: string }) =>
  count > 0 && (
    <span aria-hidden className={cx("absolute z-1 min-w-4.5 rounded-full bg-thread px-1 text-center font-sans text-[11px] leading-[18px] font-semibold text-paper", className)}>
      {count}
    </span>
  );

/** 판 위의 한 칸. 그림과 이름만 둔다 */
export const TrayItem = ({ label, name = label, count = 0, onPress, children }: { label: string; /** 화면 낭독기가 읽을 이름 */ name?: string; count?: number; onPress: () => void; children: ReactNode }) => (
  <button type="button" aria-label={name} onClick={onPress} className="flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 active:translate-y-0.5">
    <span className="relative">
      {children}
      <CountBadge count={count} />
    </span>
    <span className="text-[0.72rem] leading-tight font-bold whitespace-nowrap max-[359px]:text-[0.64rem]">{label}</span>
  </button>
);

/** 어느 게이지가 모자란지 알려 주는 말풍선 */
export const WantBubble = ({ gauge, className }: { gauge: TGaugeKey; className?: string }) => (
  <span
    className={cx("absolute z-1 rounded-full px-2 py-0.5 text-[0.68rem] leading-tight font-bold whitespace-nowrap text-(--game-ink-day) shadow-[inset_0_0_0_var(--game-line-width)_var(--game-line-day)]", className)}
    style={{ background: `color-mix(in oklab, ${GAUGES.find(({ key }) => key === gauge)!.color} 78%, var(--game-fade))` }}
  >
    {WANTS[gauge]}
  </span>
);

export interface ICarePlay {
  stats: IPet["stats"];
  /** 지금 반응이 재생되는 돌보기와 이어서 누른 횟수 */
  playing?: { action: TPetAction; count: number };
  waitOf: (action: TPetAction) => number;
  onCare: (info: IActionInfo) => void;
}

const KEY_SIZES = { sm: "size-12", md: "size-[3.25rem]", lg: "size-[4.25rem]" };

/** 돌보기 버튼 하나. isFloating이면 판 없이 방 위에 바로 떠서 글자에 테두리를 두른다 */
export const CareTile = ({ info, play, size = "sm", isFloating = false, isWanted = false }: { info: IActionInfo; play: ICarePlay; size?: keyof typeof KEY_SIZES; isFloating?: boolean; isWanted?: boolean }) => {
  const { gauge, cooldown } = CARE_RULES[info.action];
  const { label, color } = GAUGES.find(each => each.key === gauge)!;
  const wait = play.waitOf(info.action);
  const gain = gainOf(info.action, play.stats);
  const count = play.playing?.action === info.action ? play.playing.count : 0;
  const text = cx("relative leading-tight font-bold whitespace-nowrap", isFloating && "game-label");
  return (
    <button
      type="button"
      {...OWN_SOUND}
      disabled={!!play.playing && play.playing.action !== info.action}
      onClick={() => play.onCare(info)}
      className="group pointer-events-auto relative flex w-full min-w-0 flex-col items-center transition-opacity disabled:pointer-events-none disabled:opacity-45"
    >
      {isWanted && <WantBubble gauge={gauge} className={isFloating ? "-top-4" : "-top-3"} />}
      {count > 1 && (
        <span key={count} className="absolute -top-1 right-0 z-1 rounded-full bg-(--game-ink-day) px-1.5 py-0.5 text-[0.72rem] leading-tight font-bold text-white tabular-nums motion-safe:animate-[combo-pop_220ms_ease-out]">
          ×{count}
        </span>
      )}
      <span
        className={cx("game-key relative flex items-center justify-center rounded-full", KEY_SIZES[size], wait > 0 ? "group-active:-rotate-6" : "group-active:translate-y-0.5")}
        style={{ "--key": `color-mix(in oklab, ${color} ${wait > 0 ? 26 : 68}%, #fdf8f1)` } as CSSProperties}
      >
        {wait > 0 && <Ring done={1 - wait / cooldown} color={color} />}
        <span className={cx("relative flex h-[72%] justify-center", wait > 0 && "scale-[0.86] opacity-50")}>{info.icon}</span>
      </span>
      <span className={cx(text, isFloating ? "-mt-1 text-[0.76rem]" : "mt-1 text-[0.72rem] max-[359px]:text-[0.62rem]")}>{info.label}</span>
      <span className={cx(text, "mt-px text-[0.66rem] tabular-nums", isFloating ? "[-webkit-text-stroke-width:3px]" : "text-muted")}>
        <span className="sr-only">, {label} </span>
        {wait > 0 ? waitTextOf(wait) : gain > 0 ? `+${gain}` : "가득"}
      </span>
    </button>
  );
};

/** 다시 돌볼 수 있을 때까지 시계 방향으로 차오르는 고리 */
const Ring = ({ done, color }: { done: number; color: string }) => (
  <svg viewBox="0 0 48 48" className="absolute inset-0 m-auto h-full max-w-full -rotate-90" fill="none" strokeWidth={3.4} strokeLinecap="round" aria-hidden>
    <circle cx="24" cy="24" r="20" className="stroke-(--game-ink-day)/15" />
    <circle cx="24" cy="24" r="20" pathLength={100} stroke={color} strokeDasharray={`${Math.min(1, Math.max(0.02, done)) * 100} 100`} className="transition-[stroke-dasharray] duration-1000 ease-linear" />
  </svg>
);

/** 점 셋. 더 있는 것을 펼친다 */
export const MoreIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 48 48" className={cx("fill-(--game-line-day)", className)} aria-hidden>
    {[12, 24, 36].map(x => (
      <circle key={x} cx={x} cy="24" r="4" />
    ))}
  </svg>
);

export const FoldIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 48 48" className={cx("stroke-(--game-line-day)", className)} fill="none" strokeWidth={4.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M11 18.6c4.6 4 8.8 7.6 13 11.6 4.2-4 8.4-7.6 13-11.6" />
  </svg>
);
