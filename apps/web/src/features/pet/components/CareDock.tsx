import type { ReactNode } from "react";
import type { IPet, TPetAction } from "@/features/pet/api";
import { ACTIONS, type IActionInfo } from "@/features/pet/careActions";
import { CARE_RULES, gainOf, suggestCare, waitShortOf, waitTextOf } from "@/features/pet/careRules";
import { GAUGES, PET_STAT_LOW, type TGaugeKey } from "@/features/pet/gauges";
import { OWN_SOUND } from "@/features/pet/sound/usePetSound";
import { HUD_ZONE, type THudTray } from "@/features/pet/useHudTray";
import { cx } from "@/shared/ui/ui";
import type { TCareTray } from "./CareRail";
import { DrainRow } from "./DrainRow";
import { GaugeFace, HudItem, HudTray } from "./HudParts";
import { EmoteIcon } from "./MeetIcons";
import { MoonIcon, RiceBallIcon } from "./PetIcons";

const WANTS: Record<TGaugeKey, string> = { fullness: "배고파해요", energy: "졸려해요", happiness: "심심해해요" };

/** 게이지마다 묶은 돌보기. 하나뿐이면 펼치지 않고 바로 한다 */
const CARE_TYPES: { gauge: TGaugeKey; label: string; icon: ReactNode; actions: TPetAction[] }[] = [
  { gauge: "fullness", label: "먹이기", icon: <RiceBallIcon className="h-full max-w-full" />, actions: ["feed", "snack"] },
  { gauge: "energy", label: "재우기", icon: <MoonIcon className="h-full max-w-full" />, actions: ["sleep"] },
  { gauge: "happiness", label: "놀아주기", icon: <EmoteIcon className="h-full max-w-full" />, actions: ["hug", "pat", "love", "sing", "walk"] },
];

const infoOf = (action: TPetAction) => ACTIONS.find(info => info.action === action)!;

interface ICarePlay {
  stats: IPet["stats"];
  /** 지금 반응이 재생되는 돌보기와 이어서 누른 횟수 */
  playing?: { action: TPetAction; count: number };
  waitOf: (action: TPetAction) => number;
  onCare: (info: IActionInfo) => void;
}

/**
 * 방 아래의 돌보기 줄. 채울 게이지마다 칸 하나고, 칸의 고리가 그 게이지다. 누르면 그 게이지를 채우는 돌보기가 위에 펼쳐지고,
 * 이어서 누를 수 있게 돌본 뒤에도 펼쳐 둔다
 */
export const CareDock = ({ stats, playing, waitOf, onCare, tray, onDrain }: ICarePlay & { tray: THudTray<TCareTray>; /** 개발 서버에서만 준다 */ onDrain?: (gauge: TGaugeKey) => void }) => {
  const shown = CARE_TYPES.find(({ gauge, actions }) => actions.length > 1 && gauge === tray.open);
  const suggested = playing || shown ? undefined : suggestCare(stats, waitOf);
  const isBlocked = (action: TPetAction) => !!playing && playing.action !== action;
  return (
    // 펼친 판은 줄 위에 놓지만, 키보드로는 누른 버튼 다음에 닿게 뒤에 둔다.
    <div {...HUD_ZONE} className="pointer-events-none flex flex-col-reverse items-center gap-2 px-3 pt-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] lying:flex-row lying:items-end">
      <ul aria-label="돌보기" className="game-float game-tile game-lift pointer-events-auto grid w-full max-w-md grid-cols-3 rounded-[1.5rem] p-1 lying:w-[21.5rem] lying:shrink-0">
        {CARE_TYPES.map(({ gauge, label, icon, actions }) => {
          const { label: gaugeLabel, bottom, color } = GAUGES.find(({ key }) => key === gauge)!;
          const only = actions.length === 1 ? actions[0] : undefined;
          const wait = only ? waitOf(only) : 0;
          const isLow = stats[gauge] <= PET_STAT_LOW;
          const isWanted = !!suggested && CARE_RULES[suggested].gauge === gauge;
          return (
            <li key={gauge} className="relative">
              {isWanted && (
                <span
                  className="pointer-events-none absolute -top-3.5 left-1/2 z-1 -translate-x-1/2 rounded-full px-2 py-0.5 text-[0.7rem] leading-tight font-bold whitespace-nowrap text-(--game-ink-day) shadow-[inset_0_0_0_var(--game-line-width)_var(--game-line-day)]"
                  style={{ background: `color-mix(in oklab, ${color} 78%, var(--game-fade))` }}
                >
                  {WANTS[gauge]}
                </span>
              )}
              <button
                type="button"
                {...(only ? OWN_SOUND : tray.expands(gauge))}
                aria-label={`${label}, ${gaugeLabel} ${stats[gauge]}${wait > 0 ? `, ${waitTextOf(wait)}` : ""}`}
                disabled={!!only && isBlocked(only)}
                onClick={() => {
                  if (!only) return tray.toggle(gauge);
                  tray.close();
                  onCare(infoOf(only));
                }}
                className={cx("flex h-14 w-full items-center justify-center rounded-[1.25rem] transition-opacity active:translate-y-0.5 disabled:opacity-45", shown?.gauge === gauge && "bg-[color-mix(in_oklab,var(--tint)_34%,var(--color-card))]")}
                style={{ "--tint": color } as Record<string, string>}
              >
                <GaugeFace icon={icon} color={color} value={stats[gauge]} isLow={isLow} isDim={wait > 0} label={label} note={wait > 0 ? waitShortOf(wait) : `${isLow ? bottom : gaugeLabel} ${stats[gauge]}`} />
              </button>
            </li>
          );
        })}
      </ul>
      {shown && (
        <HudTray key={shown.gauge} id={tray.trayId} label={shown.label} className={cx("w-full lying:min-w-0 lying:flex-1", shown.actions.length > 2 ? "max-w-md" : "max-w-64")}>
          {shown.actions.map(action => {
            const info = infoOf(action);
            const wait = waitOf(action);
            const gain = gainOf(action, stats);
            const count = playing?.action === action ? playing.count : 0;
            return (
              // 기다리는 동안에도 눌러서 캐릭터가 하는 말을 듣는다. 다른 돌보기가 재생되는 동안만 막는다.
              <HudItem
                key={action}
                {...OWN_SOUND}
                label={info.label}
                icon={info.icon}
                isDim={wait > 0}
                disabled={isBlocked(action)}
                onClick={() => onCare(info)}
                note={wait > 0 ? waitShortOf(wait) : gain > 0 ? `+${gain}` : "가득"}
                badge={
                  <>
                    {wait > 0 && <WaitRing done={1 - wait / CARE_RULES[action].cooldown} color={GAUGES.find(({ key }) => key === shown.gauge)!.color} />}
                    {count > 1 && (
                      <span key={count} className="absolute -top-1 left-[calc(100%-0.5rem)] z-1 rounded-full bg-(--game-ink-day) px-1.5 py-0.5 text-[0.72rem] leading-tight font-bold text-white tabular-nums motion-safe:animate-[combo-pop_220ms_ease-out]">
                        ×{count}
                      </span>
                    )}
                  </>
                }
              />
            );
          })}
        </HudTray>
      )}
      {onDrain && <DrainRow stats={stats} onDrain={onDrain} />}
    </div>
  );
};

/** 다시 돌볼 수 있을 때까지 시계 방향으로 차오르는 고리 */
const WaitRing = ({ done, color }: { done: number; color: string }) => (
  <svg viewBox="0 0 48 48" className="absolute top-1/2 left-1/2 size-10 -translate-1/2 -rotate-90" fill="none" strokeWidth={3.4} strokeLinecap="round" aria-hidden>
    <circle cx="24" cy="24" r="21" className="stroke-(--game-ink-day)/15" />
    <circle cx="24" cy="24" r="21" pathLength={100} stroke={color} strokeDasharray={`${Math.min(1, Math.max(0.02, done)) * 100} 100`} className="transition-[stroke-dasharray] duration-1000 ease-linear" />
  </svg>
);
