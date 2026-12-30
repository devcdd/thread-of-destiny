import type { CSSProperties } from "react";
import type { IPet, TPetAction } from "@/features/pet/api";
import { ACTIONS, type IActionInfo } from "@/features/pet/careActions";
import { CARE_RULES, gainOf, suggestCare, waitTextOf } from "@/features/pet/careRules";
import { GAUGES, type TGaugeKey } from "@/features/pet/gauges";
import { cx } from "@/shared/ui/ui";

const WANTS: Record<TGaugeKey, string> = { fullness: "배고파해요", energy: "졸려해요", happiness: "심심해해요" };

/**
 * 돌보기 칸. 앱은 위아래 안전 영역만큼 패널이 낮아져서 남은 높이에 맞춰 두 줄을 늘이거나 줄이고, 큰 화면에서는 정해 둔 높이까지만 늘린다.
 * 휴대폰을 세워 들면 스크롤이 생기지 않는다. 눕히거나 창이 낮으면 글자가 겹치지 않는 높이까지만 줄이고 스크롤한다
 */
export const CarePanel = ({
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
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-[env(safe-area-inset-bottom)]">
      <ul className="grid max-h-[19.5rem] min-h-[15rem] flex-1 grid-cols-4 grid-rows-2 gap-x-2 gap-y-3.5 px-3 pt-2 pb-3 sm:max-h-[24rem]">
        {ACTIONS.map(info => (
          <li key={info.action} className="min-h-0">
            <CareButton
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
    </div>
  );
};

const CareButton = ({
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
    <button
      type="button"
      disabled={isBlocked}
      onClick={onClick}
      className={cx(
        "game-tile relative flex size-full flex-col items-center justify-center rounded-2xl px-1 pt-4 pb-2 transition-[opacity,translate] active:translate-y-0.5 disabled:pointer-events-none disabled:opacity-45",
        // 낮은 화면은 칸도 낮아서 배지가 아이콘을 덮는다.
        isSuggested && "[@media(max-height:620px)]:pt-6.5",
      )}
      style={isSuggested ? ({ "--tile": `color-mix(in srgb, ${color} 34%, var(--color-card))` } as CSSProperties) : undefined}
    >
      {isSuggested && (
        <span className="absolute -top-1.5 rounded-full px-2 py-0.5 text-[0.7rem] leading-tight font-bold whitespace-nowrap text-[#3b2620] shadow-[inset_0_1px_0_rgb(255_255_255/0.6),0_2px_4px_rgb(58_34_24/0.3)]" style={{ background: color }}>
          {WANTS[gauge]}
        </span>
      )}
      {count > 1 && (
        <span key={count} className="absolute top-1.5 right-1.5 rounded-full bg-ink px-1.5 py-0.5 text-[0.75rem] leading-tight font-bold text-paper tabular-nums motion-safe:animate-[combo-pop_220ms_ease-out]">
          ×{count}
        </span>
      )}
      <span className={cx("relative flex aspect-square max-h-[4.1rem] min-h-9 flex-1 items-center justify-center transition-transform sm:max-h-[4.6rem]", wait > 0 ? "[button:active_&]:-rotate-6" : "[button:active_&]:scale-90")}>
        <span className={cx("game-plate absolute", wait > 0 ? "inset-[9%] opacity-45" : "inset-0")} style={{ "--plate": color } as CSSProperties} aria-hidden />
        {wait > 0 && <WaitRing done={1 - wait / cooldown} color={color} />}
        <span className={cx("relative flex h-[74%] justify-center", wait > 0 && "scale-[0.8] opacity-50")}>{info.icon}</span>
      </span>
      <span className="mt-1.5 text-center text-[0.82rem] leading-tight font-bold break-keep">{info.label}</span>
      {/* 권하는 칸은 바탕에 색이 깔려서 흐린 글씨가 잘 안 읽힌다. */}
      <span className={cx("mt-1 flex h-4 items-center gap-1 text-[0.72rem] leading-4 whitespace-nowrap tabular-nums", isSuggested ? "text-ink/80" : "text-muted")}>
        <span className="sr-only">, </span>
        {wait > 0 ? (
          waitTextOf(wait)
        ) : (
          <>
            {/* 게이지 막대와 같은 색 점을 달아 어느 게이지가 오르는지 잇는다. */}
            <span className="size-2 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
            {gain > 0 ? `${label} +${gain}` : `${label} 가득`}
          </>
        )}
      </span>
    </button>
  );
};

/** 다시 돌볼 수 있을 때까지 시계 방향으로 차오르는 고리 */
const WaitRing = ({ done, color }: { done: number; color: string }) => (
  <svg viewBox="0 0 48 48" className="absolute inset-0 m-auto h-full max-w-full -rotate-90" fill="none" strokeWidth={3.4} strokeLinecap="round" aria-hidden>
    <circle cx="24" cy="24" r="21.5" className="stroke-ink/10" />
    <circle cx="24" cy="24" r="21.5" pathLength={100} stroke={color} strokeDasharray={`${Math.min(1, Math.max(0.02, done)) * 100} 100`} className="transition-[stroke-dasharray] duration-1000 ease-linear" />
  </svg>
);
