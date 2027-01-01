import type { ComponentType } from "react";
import type { TBadgeId } from "@/features/pet/badges";
import { cx } from "@/shared/ui/ui";
import { FindArt, FindBookIcon } from "./FindArt";
import { MapIcon, MinigameIcon, TalkIcon } from "./MeetIcons";
import { AffectionIcon, CareIcon, Doodle, LoveIcon, PatIcon, RiceBallIcon, ShirtIcon, TaskIcon, WalkIcon } from "./PetIcons";

interface IIconProps {
  className?: string;
}

/** 돌본 날. 하트를 그린 달력 */
const CalendarIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M9.4 11.6c9.8-.8 19.4-.8 29.2 0 1 .1 1.6.8 1.6 1.8.5 8.6.5 17 0 25.6 0 1-.7 1.7-1.7 1.8-9.7.7-19.3.7-29 0-1-.1-1.6-.8-1.7-1.8-.4-8.6-.4-17 0-25.6 0-1 .6-1.7 1.6-1.8Z" fill="#fffaf2" />
    <path d="M9.4 11.6c9.8-.8 19.4-.8 29.2 0 1 .1 1.6.8 1.6 1.8l.2 6.4H7.6l.2-6.4c0-1 .6-1.7 1.6-1.8Z" fill="#8fb4e3" />
    <path d="M16.4 7.4v7.4M31.6 7.4v7.4" strokeWidth={3} />
    <path d="M24 36.2c-4.2-2.9-7-5.3-7-8.5 0-2.2 1.6-3.7 3.5-3.7 1.6 0 2.9 1 3.5 2.6.6-1.6 1.9-2.6 3.5-2.6 1.9 0 3.5 1.5 3.5 3.7 0 3.2-2.8 5.6-7 8.5Z" fill="#e8695a" strokeWidth={2.2} />
  </Doodle>
);

/** 이어서 돌본 날. 꺼지지 않은 불꽃 */
const FlameIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M25.2 5.4c1.2 6-5.4 9.4-5.8 15-1.8-.8-2.9-2.3-3.2-4.4-3.8 3.6-6 8-6 12.6 0 8 5.8 13.6 13.8 13.6s13.8-5.4 13.8-13.2c0-9.4-8-13.4-12.6-23.6Z" fill="#f5a55a" />
    <path d="M24.4 24.4c.4 3.4-4.8 5.2-4.8 10 0 3 2 5 4.6 5s4.8-2 4.8-5.2c0-3.8-3.4-5.4-4.6-9.8Z" fill="#f6cf5f" strokeWidth={2} />
  </Doodle>
);

/** 이긴 판. 별을 새긴 우승컵 */
const TrophyIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M14 12.4H8.4c-.4 6.6 2 10.8 7.4 11.8M34 12.4h5.6c.4 6.6-2 10.8-7.4 11.8" />
    <path d="M13.2 7.6c7.2-.6 14.4-.6 21.6 0 .8 9.6-1.4 19.4-10.8 20.8-9.4-1.4-11.6-11.2-10.8-20.8Z" fill="#f6cf5f" />
    <path d="M24 28.4v6.4" strokeWidth={4} />
    <path d="M15.4 41c-.2-3.8 2.2-6 8.6-6s8.8 2.2 8.6 6c-5.6.6-11.6.6-17.2 0Z" fill="#c9966b" />
    <path d="m24 11.4 1.8 3.7 4 .5-3 2.8.8 4-3.6-2-3.6 2 .8-4-3-2.8 4-.5Z" fill="#fffaf2" strokeWidth={1.8} />
  </Doodle>
);

/** 배지 탭. 별을 단 메달과 리본 */
export const BadgeIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M15.4 27 9.6 40.4l6.2-.6 3.4 4.4L24 33.4l4.8 10.8 3.4-4.4 6.2.6L32.6 27Z" fill="#e8695a" />
    <circle cx="24" cy="19.6" r="14" fill="#f6cf5f" />
    <path d="m24 10.8 2.7 5.5 6 .8-4.4 4.2 1.1 6-5.4-2.9-5.4 2.9 1.1-6-4.4-4.2 6-.8Z" fill="#fffaf2" strokeWidth={2} />
  </Doodle>
);

export const BADGE_ICONS: Record<TBadgeId, ComponentType<IIconProps>> = {
  feed: RiceBallIcon,
  walk: WalkIcon,
  pat: PatIcon,
  love: LoveIcon,
  care: CareIcon,
  days: CalendarIcon,
  streak: FlameIcon,
  level: AffectionIcon,
  venues: MapIcon,
  talks: TalkIcon,
  finds: FindBookIcon,
  sets: ({ className }) => <FindArt id="pearlShell" className={className} />,
  tasks: TaskIcon,
  games: MinigameIcon,
  wins: TrophyIcon,
  items: ShirtIcon,
};

/** 아직 못 받은 배지, 동, 은, 금 */
const MEDAL_COLORS = ["#dccbb6", "#dd9f70", "#c4d2e2", "#f6cf5f"];
const STAR = "m0-4.9 1.5 3.1 3.4.5-2.5 2.4.6 3.4L0 2.9l-3 1.6.6-3.4-2.5-2.4 3.4-.5Z";
const STAR_SPOTS = [
  [11.6, 37.2],
  [24, 41],
  [36.4, 37.2],
] as const;

/** 배지 그림. 받은 단계만큼 메달의 색이 바뀌고 별이 찬다. 아직 못 받았으면 흐리다 */
export const BadgeMedal = ({ id, tier, className }: { id: TBadgeId; tier: number; className?: string }) => {
  const Icon = BADGE_ICONS[id];
  return (
    <span aria-hidden className={cx("relative inline-block shrink-0 [--doodle-ink:#4a3a34]", className)}>
      <Doodle className="size-full">
        <circle cx="24" cy="22" r="19.4" fill={MEDAL_COLORS[tier] ?? MEDAL_COLORS.at(-1)} strokeWidth={2} />
        <circle cx="24" cy="22" r="13.2" fill={tier > 0 ? "#fffaf2" : "#efe4d4"} strokeWidth={1.5} />
        {STAR_SPOTS.map(([x, y], i) => (
          <path key={x} d={STAR} transform={`translate(${x} ${y})`} fill={i < tier ? "#ffd45c" : "#fffaf2"} strokeWidth={1.6} />
        ))}
      </Doodle>
      <span className={cx("absolute top-[22%] left-[26%] size-[48%]", tier === 0 && "opacity-45 grayscale")}>
        <Icon className="size-full" />
      </span>
    </span>
  );
};
