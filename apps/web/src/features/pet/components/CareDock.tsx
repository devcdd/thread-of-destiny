import type { CSSProperties } from "react";
import type { IPet, TPetAction } from "@/features/pet/api";
import { ACTIONS, type IActionInfo } from "@/features/pet/careActions";
import { CARE_RULES, gainOf, suggestCare, waitTextOf } from "@/features/pet/careRules";
import { GAUGES, type TGaugeKey } from "@/features/pet/gauges";
import { OWN_SOUND } from "@/features/pet/sound/usePetSound";
import { cx } from "@/shared/ui/ui";

const WANTS: Record<TGaugeKey, string> = { fullness: "배고파해요", energy: "졸려해요", happiness: "심심해해요" };

/**
 * 방 아래에 띄우는 돌보기 버튼 여덟 개. 패널 없이 바닥 위에 바로 놓아서 방이 화면 끝까지 보인다.
 * 버튼 사이 빈 자리는 방이 눌리게 두고, 버튼 색으로 어느 게이지가 오르는지 알린다
 */
export const CareDock = ({
  stats,
  playing,
  waitOf,
  onCare,
}: {
  stats: IPet["stats"];
  /** 지금 반응이 재생되는 돌보기와 이어서 누른 횟수 */
  playing?: { action: TPetAction; count: number };
  waitOf: (action: TPetAction) => number;
  onCare: (info: IActionInfo) => void;
}) => {
  const suggested = playing ? undefined : suggestCare(stats, waitOf);
  return (
    // 글자가 밝은 바닥에서도 읽히게 아래쪽만 옅게 어둡힌다.
    <ul aria-label="돌보기" className="pointer-events-none grid grid-cols-4 gap-y-1 lying:grid-cols-8 bg-linear-to-t from-[rgb(58_34_24/0.2)] to-transparent px-2 pt-4 pb-[max(0.7rem,env(safe-area-inset-bottom))]">
      {ACTIONS.map(info => (
        <li key={info.action} className="flex justify-center">
          <CareKey
            info={info}
            gain={gainOf(info.action, stats)}
            wait={waitOf(info.action)}
            count={playing?.action === info.action ? playing.count : 0}
            isBlocked={!!playing && playing.action !== info.action}
            isSuggested={suggested === info.action}
            onClick={() => onCare(info)}
          />
        </li>
      ))}
    </ul>
  );
};

const CareKey = ({
  info,
  gain,
  wait,
  count,
  isBlocked,
  isSuggested,
  onClick,
}: {
  info: IActionInfo;
  gain: number;
  /** 다시 할 수 있을 때까지 남은 시간(초) */
  wait: number;
  count: number;
  isBlocked: boolean;
  isSuggested: boolean;
  onClick: () => void;
}) => {
  const { gauge, cooldown } = CARE_RULES[info.action];
  const { label, color } = GAUGES.find(each => each.key === gauge)!;
  return (
    // 기다리는 동안에도 눌러서 캐릭터가 하는 말을 듣는다. 다른 돌보기가 재생되는 동안만 막는다.
    <button type="button" {...OWN_SOUND} disabled={isBlocked} onClick={onClick} className="group pointer-events-auto relative flex w-full max-w-24 flex-col items-center transition-opacity disabled:pointer-events-none disabled:opacity-45">
      {isSuggested && (
        <span className="absolute -top-3 z-1 rounded-full px-2 py-0.5 text-[0.68rem] leading-tight font-bold whitespace-nowrap text-(--game-ink-day) shadow-[inset_0_0_0_var(--game-line-width)_var(--game-line-day)]" style={{ background: `color-mix(in oklab, ${color} 78%, var(--game-fade))` }}>
          {WANTS[gauge]}
        </span>
      )}
      {count > 1 && (
        <span key={count} className="absolute top-0 right-2 z-1 rounded-full bg-(--game-ink-day) px-1.5 py-0.5 text-[0.72rem] leading-tight font-bold text-white tabular-nums motion-safe:animate-[combo-pop_220ms_ease-out]">
          ×{count}
        </span>
      )}
      <span
        className={cx("game-key relative flex size-[3.25rem] items-center justify-center rounded-full", wait > 0 ? "group-active:-rotate-6" : "group-active:translate-y-0.5")}
        style={{ "--key": `color-mix(in oklab, ${color} ${wait > 0 ? 26 : 68}%, #fdf8f1)` } as CSSProperties}
      >
        {wait > 0 && <WaitRing done={1 - wait / cooldown} color={color} />}
        <span className={cx("relative flex h-[72%] justify-center", wait > 0 && "scale-[0.86] opacity-50")}>{info.icon}</span>
      </span>
      <span className="game-label relative -mt-1 text-[0.76rem] leading-tight font-bold whitespace-nowrap">{info.label}</span>
      <span className="game-label relative mt-px text-[0.66rem] leading-tight font-bold whitespace-nowrap tabular-nums [-webkit-text-stroke-width:3px]">
        <span className="sr-only">, </span>
        {wait > 0 ? waitTextOf(wait) : gain > 0 ? `${label} +${gain}` : `${label} 가득`}
      </span>
    </button>
  );
};

/** 다시 돌볼 수 있을 때까지 시계 방향으로 차오르는 고리 */
const WaitRing = ({ done, color }: { done: number; color: string }) => (
  <svg viewBox="0 0 48 48" className="absolute inset-0 m-auto h-full max-w-full -rotate-90" fill="none" strokeWidth={3.4} strokeLinecap="round" aria-hidden>
    <circle cx="24" cy="24" r="20" className="stroke-(--game-ink-day)/15" />
    <circle cx="24" cy="24" r="20" pathLength={100} stroke={color} strokeDasharray={`${Math.min(1, Math.max(0.02, done)) * 100} 100`} className="transition-[stroke-dasharray] duration-1000 ease-linear" />
  </svg>
);
