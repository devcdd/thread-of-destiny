import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { BADGE_SHELVES, isBadgeReady, nextTierOf, reachedTierOf, readyCountOf, readyRewardOf, type IBadge, type IBadgeInfo, type IBadges, type IClaimedBadge, type TBadgeId } from "@/features/pet/badges";
import { formatWrittenDay } from "@/shared/lib/dates";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { Button, cx, TAP_AREA_Y } from "@/shared/ui/ui";
import { BadgeMedal } from "./BadgeArt";
import { ClaimedIcon } from "./PetIcons";
import { formatNumber, YarnCount } from "./shop/YarnCount";

type TWho = "me" | "partner";

interface IBadgePanelProps {
  data: IBadges;
  partnerName: string;
  isClaiming: boolean;
  /** 배지의 id를 빼면 받을 수 있는 것을 모두 받는다 */
  onClaim: (id?: TBadgeId) => void;
}

/** 배지를 네 개씩 한 줄로 늘어놓는다. 받을 수 있는 칸은 누르면 바로 받고, 나머지 칸은 누르면 그 줄 아래에 조건과 진행도가 나온다 */
export const BadgePanel = ({ data, partnerName, isClaiming, onClaim }: IBadgePanelProps) => {
  const [who, setWho] = useState<TWho>("me");
  const [pickedId, setPickedId] = useState<TBadgeId>();
  const isMine = who === "me";
  const stars = isMine ? data.badges.reduce((sum, { claimed }) => sum + claimed, 0) : data.partner.reduce((sum, { tier }) => sum + tier, 0);
  const total = data.badges.reduce((sum, { goals }) => sum + goals.length, 0);
  const ready = readyCountOf(data.badges);
  const pick = (id: TBadgeId) => {
    haptic("selection");
    setPickedId(prev => (prev === id ? undefined : id));
  };
  return (
    <div className="flex flex-col gap-3 pb-1">
      <div>
        <div className="flex items-center justify-between gap-3">
          <div role="group" aria-label="누구의 배지를 볼지" className="game-key flex min-w-0 gap-0.5 rounded-full p-1">
            {(
              [
                ["me", "내 배지"],
                ["partner", partnerName],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={who === value}
                onClick={() => {
                  haptic("selection");
                  setPickedId(undefined);
                  setWho(value);
                }}
                className={cx("min-w-14 rounded-full px-3 py-1.5 text-[0.85rem]", TAP_AREA_Y, who === value ? "bg-[#ffb65c] font-bold text-[#4a332b]" : "text-[#4a332b]/75")}
              >
                <span className="block max-w-24 truncate">{label}</span>
              </button>
            ))}
          </div>
          <p className="shrink-0 text-[0.88rem] font-bold text-muted tabular-nums">
            받은 별 <span className="text-[1.15rem] text-ink">{stars}</span> / {total}
          </p>
        </div>
        <div aria-hidden className="game-track mt-2 h-3 overflow-hidden p-0.5">
          <div className="game-fill h-full min-w-2" style={{ "--fill": "#f6cf5f", width: `${(stars / total) * 100}%` } as CSSProperties} hidden={stars === 0} />
        </div>
      </div>
      {isMine && ready > 1 ? (
        <div className="flex items-center gap-3">
          <p className="min-w-0 flex-1 text-[0.95rem] leading-snug font-bold break-keep">
            받을 배지가 {ready}개 있어요 <YarnCount value={data.badges.reduce((sum, badge) => sum + readyRewardOf(badge, data.rewards), 0)} iconClassName="size-4.5" className="align-bottom" />
          </p>
          <Button variant="primary" onClick={() => onClaim()} disabled={isClaiming} className="h-11 px-5">
            모두 받기
          </Button>
        </div>
      ) : (
        <p className="px-1 text-[0.82rem] leading-snug break-keep text-muted">
          {isMine ? "조건을 채우면 단계마다 별과 실타래를 받아요." : stars === 0 ? `${josa(partnerName, "이", "가")} 아직 받은 배지가 없어요.` : `${josa(partnerName, "이", "가")} 받은 배지예요.`}
        </p>
      )}
      {BADGE_SHELVES.map(({ label, badges }) => {
        const picked = badges.find(({ id }) => id === pickedId);
        return (
          <section key={label} aria-label={label} className="game-tile game-corner px-2 pt-2.5 pb-2">
            <h3 className="px-1.5 pb-1.5 text-[0.92rem] font-bold">{label}</h3>
            <div className="grid grid-cols-4 gap-1">
              {badges.map((info: IBadgeInfo) => {
                const { id } = info;
                const badge = data.badges.find(each => each.id === id);
                return isMine ? (
                  <MyTile key={id} info={info} badge={badge} isPicked={id === pickedId} disabled={isClaiming} onPick={() => pick(id)} onClaim={() => onClaim(id)} />
                ) : (
                  <PartnerTile key={id} info={info} tier={data.partner.find(each => each.id === id)?.tier ?? 0} isPicked={id === pickedId} onPick={() => pick(id)} />
                );
              })}
            </div>
            {picked && (
              <Detail key={`${who} ${picked.id}`}>
                {isMine ? (
                  <MyDetail info={picked} badge={data.badges.find(({ id }) => id === picked.id)} rewards={data.rewards} partnerName={partnerName} />
                ) : (
                  <PartnerDetail info={picked} claimed={data.partner.find(({ id }) => id === picked.id)} goals={data.badges.find(({ id }) => id === picked.id)?.goals} partnerName={partnerName} />
                )}
              </Detail>
            )}
          </section>
        );
      })}
    </div>
  );
};

const TILE = "flex min-w-0 flex-col items-center game-corner pt-1.5 pb-1.5 active:scale-95";

const TileName = ({ children, isDim }: { children: string; isDim: boolean }) => (
  <span aria-hidden className={cx("mt-1 max-w-full truncate text-[0.74rem] leading-tight font-bold", isDim && "text-muted")}>
    {children}
  </span>
);

const MyTile = ({ info: { id, name, goal }, badge, isPicked, disabled, onPick, onClaim }: { info: IBadgeInfo; badge: IBadge | undefined; isPicked: boolean; disabled: boolean; onPick: () => void; onClaim: () => void }) => {
  // 서버가 아직 모르는 배지면 못 받은 것으로 둔다.
  const claimed = badge?.claimed ?? 0;
  const next = badge && nextTierOf(badge, []);
  if (badge && isBadgeReady(badge)) {
    const tier = reachedTierOf(badge);
    return (
      <button
        type="button"
        disabled={disabled}
        aria-label={`${name} ${tier}단계, ${goal(formatNumber(badge.goals[tier - 1]!))}, 받기`}
        onClick={onClaim}
        className={cx(TILE, "game-tile [--tile:color-mix(in_oklab,#ffb65c_48%,var(--color-card))]")}
      >
        <BadgeMedal id={id} tier={tier} className="size-14" />
        <TileName isDim={false}>{name}</TileName>
        <span aria-hidden className="mt-1 flex h-5.5 items-center">
          <span className="game-key rounded-full px-2.5 text-[0.76rem] leading-5.5 font-bold [--key:#ffb65c]">받기</span>
        </span>
      </button>
    );
  }
  return (
    <button
      type="button"
      aria-expanded={isPicked}
      aria-label={[name, claimed > 0 ? `${claimed}단계까지 받았어요` : "아직 못 받았어요", badge && next && `${formatNumber(badge.count)} / ${formatNumber(next.goal)}`].filter(Boolean).join(", ")}
      onClick={onPick}
      className={cx(TILE, isPicked && "game-tile game-picked")}
    >
      <BadgeMedal id={id} tier={claimed} className="size-14" />
      <TileName isDim={claimed === 0}>{name}</TileName>
      <span aria-hidden className="mt-1 flex h-5.5 w-full items-center justify-center px-1.5">
        {next ? <Progress count={badge.count} goal={next.goal} className="h-2 w-full" /> : badge && <ClaimedIcon className="size-5.5" />}
      </span>
    </button>
  );
};

const PartnerTile = ({ info: { id, name }, tier, isPicked, onPick }: { info: IBadgeInfo; tier: number; isPicked: boolean; onPick: () => void }) => (
  <button type="button" aria-expanded={isPicked} aria-label={`${name}, ${tier > 0 ? `${tier}단계까지 받았어요` : "아직 못 받았어요"}`} onClick={onPick} className={cx(TILE, isPicked && "game-tile game-picked")}>
    <BadgeMedal id={id} tier={tier} className="size-14" />
    <TileName isDim={tier === 0}>{name}</TileName>
  </button>
);

const Progress = ({ count, goal, className }: { count: number; goal: number; className: string }) => (
  <span className={cx("game-track block overflow-hidden p-0.5", className)}>
    <span className="game-fill block h-full" style={{ "--fill": "#8fcf9a", width: `${Math.min(1, count / goal) * 100}%` } as CSSProperties} />
  </span>
);

const Detail = ({ children }: { children: ReactNode }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, []);
  return (
    <div ref={ref} role="status" className="mx-1 mt-2 mb-1 scroll-mb-4 border-t-2 border-dashed border-line pt-2.5 text-[0.85rem] leading-snug break-keep motion-safe:animate-[fade-in_180ms_ease-out]">
      {children}
    </div>
  );
};

const MyDetail = ({ info: { name, goal, hint }, badge, rewards, partnerName }: { info: IBadgeInfo; badge: IBadge | undefined; rewards: readonly number[]; partnerName: string }) => {
  const next = badge && nextTierOf(badge, rewards);
  const last = badge?.goals.at(-1) ?? 0;
  return (
    <>
      <p className="flex items-baseline justify-between gap-2">
        <span className="text-[1rem] font-bold">{name}</span>
        {badge?.claimedAt && (
          <span className="shrink-0 text-[0.8rem] text-muted">
            {formatWrittenDay(badge.claimedAt)}에 {badge.claimed}단계를 받았어요
          </span>
        )}
      </p>
      {badge && next && (
        <p className="mt-1 flex items-center justify-between gap-2">
          <span className="min-w-0">
            {next.tier}단계: {goal(formatNumber(next.goal))}
          </span>
          <YarnCount value={next.reward} iconClassName="size-4.5" className="shrink-0 font-bold" />
        </p>
      )}
      {badge && !next && (
        <p className="mt-1">
          {badge.claimed}단계: {goal(formatNumber(last))}
        </p>
      )}
      {badge && (
        <p className="mt-1.5 flex items-center gap-2">
          <Progress count={badge.count} goal={next?.goal ?? last} className="h-3.5 flex-1" />
          <span className="shrink-0 text-[0.82rem] font-bold text-muted tabular-nums">
            {formatNumber(badge.count)} / {formatNumber(next?.goal ?? last)}
          </span>
        </p>
      )}
      {badge && !next ? <p className="mt-1.5 text-[0.8rem] text-muted">마지막 단계까지 다 받았어요</p> : hint && <p className="mt-1.5 text-[0.8rem] text-muted">{hint(partnerName)}</p>}
    </>
  );
};

const PartnerDetail = ({ info: { name, goal }, claimed, goals, partnerName }: { info: IBadgeInfo; claimed: IClaimedBadge | undefined; goals: readonly number[] | undefined; partnerName: string }) => {
  const reached = claimed && goals?.[claimed.tier - 1];
  return (
    <>
      <p className="text-[1rem] font-bold">{name}</p>
      <p className="mt-1">
        {claimed ? `${josa(partnerName, "이", "가")} ${formatWrittenDay(claimed.at)}에 ${claimed.tier}단계를 받았어요` : `${josa(partnerName, "이", "가")} 아직 받지 않았어요`}
      </p>
      {reached !== undefined && <p className="text-muted">{goal(formatNumber(reached))}</p>}
    </>
  );
};
