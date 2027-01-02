import type { CSSProperties } from "react";
import { formatTravelTime } from "@/features/map/travel";
import type { IPin, ITripLabel } from "@/features/map/mapTrip";
import { FLAG_MARKS, type TFlagMark } from "@/features/map/api";
import type { IUser } from "@/shared/api/types";
import { BoostFlameIcon, FlagIcon, HeartMarkIcon, HomeIcon, StarMarkIcon, VisitedMarkIcon, type TIcon } from "./TravelIcons";
import { BucketIcon } from "@/features/bucket/components/BucketIcon";
import { FoodBookIcon } from "@/features/foods/components/FoodBookIcon";
import { Star } from "@/features/foods/components/Star";
import { ratingTextOf, type TShownRating } from "@/features/foods/rating";
import { PlayBookIcon } from "@/features/plays/components/PlayBookIcon";
import { ScheduleDoodleIcon } from "@/features/calendar/components/ScheduleDoodleIcon";
import { Character } from "@/features/pet/components/Character";
import { BUST_VIEW, cropOf } from "@/features/pet/crops";
import { Avatar, cx, HeartIcon } from "@/shared/ui/ui";

// 지도 위 마커의 생김새. 카카오 JavaScript 지도(MapPage)는 이것을 그대로 띄우고,
// 앱의 네이티브 지도(NativeMapLayer)는 같은 것을 그림으로 떠서 쓴다. 생김새를 바꾸면 두 지도에 같이 반영된다.

export const PIN_SIZE = 48;
// 아이콘(48px) 가운데에서 이름표를 띄우는 거리. 흔들리며 기우는 아이콘과 그림자에 닿지 않게 가장자리에서 10px 띄운다.
export const LABEL_GAP = 34;

/** 머리와 어깨만 잘라 쓰는 캐릭터. 잘린 가슴이 반듯하지 않게 아래를 둥글린다 */
const BUST = "relative overflow-hidden rounded-b-[50%_24%] drop-shadow-[0_2px_3px_rgb(0_0_0/0.3)]";

export const PinFace = ({ pin }: { pin: IPin }) =>
  pin.isHome ? (
    <span className="relative block p-0.5">
      <HomeIcon color={pin.color} className="size-9 drop-shadow-[0_2px_2px_rgb(0_0_0/0.3)]" />
      {pin.falling && <PinFalling kind={pin.falling} />}
    </span>
  ) : pin.character ? (
    <span className="relative block" style={{ width: PIN_SIZE + 8 }}>
      {/* 밑에 그 사람 색 그림자를 깔아 누구 자리인지 가린다. */}
      <span aria-hidden className="absolute -bottom-1 left-1/2 h-3 w-11 -translate-x-1/2 rounded-full opacity-70" style={{ background: pin.color }} />
      {pin.portrait ? (
        <img src={pin.portrait} alt={`${pin.user.nickname} 캐릭터`} width={PIN_SIZE + 8} height={Math.round(((PIN_SIZE + 8) * BUST_VIEW[3]) / BUST_VIEW[2])} className={cx("block max-w-none", BUST)} />
      ) : (
        <Character spec={pin.character} label={`${pin.user.nickname} 캐릭터`} size={PIN_SIZE + 8} crop={cropOf(BUST_VIEW)} isVector className={BUST} />
      )}
      {pin.falling && <PinFalling kind={pin.falling} />}
    </span>
  ) : (
    // Avatar가 inline-flex라 block으로 감싸면 글자 기준선 밑 줄 간격만큼 아래 테두리가 두꺼워진다.
    <span className="flex rounded-full p-0.5 shadow-[0_2px_8px_rgb(0_0_0/0.35)]" style={{ background: pin.color }}>
      <Avatar user={pin.user} color={pin.color} size={PIN_SIZE} />
    </span>
  );

// 무늬 한 칸. 배경 위치를 한 칸 높이만큼 내리면 처음과 같아져서 끊김 없이 되풀이된다(index.css의 pin-rain, pin-snow).
const svgTile = (body: string, size: number) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}'>${body}</svg>`)}")`;
const FALLING_TILES = {
  rain: svgTile("<path d='M7 2l-1.6 6M19 13l-1.6 6' stroke='#4a73a3' stroke-width='1.8' stroke-linecap='round'/>", 24),
  snow: svgTile("<g fill='#fff' stroke='#8a96a8' stroke-width='0.8'><circle cx='6' cy='6' r='2'/><circle cx='20' cy='18' r='1.6'/></g>", 28),
};

/**
 * 캐릭터나 집 상자 안에서만 내리는 비나 눈. 무늬를 배경으로 깔고 배경 위치만 옮겨서 마커 크기가 그대로다.
 * 앱 지도는 이 움직임을 여러 장으로 떠서 돌리는데 한 바퀴를 4초까지만 떠서 빠르기를 그 안에 맞춘다
 */
const PinFalling = ({ kind }: { kind: "rain" | "snow" }) => (
  <span
    aria-hidden
    className={cx(
      "absolute inset-x-0 top-0 bottom-2 [mask-image:radial-gradient(closest-side,#000_65%,transparent)]",
      kind === "rain" ? "pin-rain" : "pin-snow",
    )}
    style={{ backgroundImage: FALLING_TILES[kind] }}
  />
);

export const FLAG_MARK_ICONS: Record<TFlagMark, TIcon> = { visited: VisitedMarkIcon, star: StarMarkIcon, heart: HeartMarkIcon };

// 지도에서 뽑아 둔 자리는 마커와 목록, 팝업에서 모두 이 점선 테두리에 흐린 깃발로 그린다.
export const PULLED_RING = "border-2 border-dashed border-[#8a857c] bg-[#fff6ec]";
export const PULLED_FLAG = "opacity-45";

export interface IPlaceIcon {
  Icon: TIcon;
  /** 지난 일정처럼 흐리게 그린다 */
  isDim?: boolean;
}

export const DIM_ICON = "opacity-55 grayscale";

/**
 * 마커와 카드가 같이 쓰는 그림. 먹도감 음식, 놀도감 작품, 일정, 버킷리스트 가운데 한 종류만 붙은 자리는 깃발을 꽂았어도 그 그림을 가운데(center)에 둔다.
 * 여러 종류가 붙었거나 붙은 것이 없으면 center를 비워 깃발로 그리게 하고, 붙은 것은 모두 배지로 단다. showsFlag면 한 종류만 붙은 자리도 깃발로 그린다
 */
export const placeIconsOf = ({
  showsFlag = false,
  hasFood,
  hasPlay,
  hasSchedule,
  hasBucket,
  isScheduleOver = false,
}: {
  showsFlag?: boolean;
  hasFood: boolean;
  hasPlay: boolean;
  hasSchedule: boolean;
  hasBucket: boolean;
  isScheduleOver?: boolean;
}): { center?: IPlaceIcon; badges: IPlaceIcon[] } => {
  const linked = [
    hasFood && { Icon: FoodBookIcon },
    hasPlay && { Icon: PlayBookIcon },
    hasSchedule && { Icon: ScheduleDoodleIcon, isDim: isScheduleOver },
    hasBucket && { Icon: BucketIcon },
  ].filter((icon): icon is IPlaceIcon => Boolean(icon));
  return !showsFlag && linked.length === 1 ? { center: linked[0], badges: [] } : { badges: linked };
};

/** 묶인 자리들의 색을 많은 것부터 이어 칠한 고리. 색이 같은 자리는 한 덩어리로 모은다 */
const ringOf = (colors: readonly string[]) => {
  const counts = new Map<string, number>();
  for (const color of colors) counts.set(color, (counts.get(color) ?? 0) + 1);
  let end = 0;
  const stops = [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([color, count]) => {
      const start = end;
      end += (count / colors.length) * 360;
      return `${color} ${start.toFixed(1)}deg ${end.toFixed(1)}deg`;
    });
  return `conic-gradient(${stops.join(", ")})`;
};

/** 가까이 붙은 자리를 하나로 묶은 마커. 깃발 하나로 보이지 않게 깃발 대신 묶인 수를 적고 둘레에 묶인 자리들의 색을 두른다. 열 곳부터는 조금 크게 그린다 */
const ClusterMark = ({ total, colors }: { total: number; colors: readonly string[] }) => (
  <span className="relative block size-[34px]">
    <span
      className={cx("absolute flex rounded-full bg-[#fff6ec] p-[1.5px] shadow-[0_1px_4px_rgb(0_0_0/0.35)]", total < 10 ? "-inset-px text-[0.9rem]" : "-inset-1 text-[0.85rem]")}
    >
      <span className="flex size-full rounded-full p-1" style={{ background: ringOf(colors) }}>
        <span className="flex size-full items-center justify-center rounded-full bg-[#2d2b28] font-bold text-[#fff6ec] tabular-nums">{total}</span>
      </span>
    </span>
  </span>
);

/**
 * 지도의 한 자리를 그리는 마커. 동그라미(34px) 가운데가 지도 좌표에 놓이고, 고른 것만 위에 이름을 띄운다. 가운데에는 깃발을, 붙은 것이 한 종류뿐이면 그 그림을 둔다.
 * 깃발에 단 표시는 동그라미 위 가장자리에 작게 얹고, 먹도감 음식과 놀도감 작품, 일정, 버킷리스트 가운데 여러 종류가 붙어 있으면 오른쪽 아래에 그 아이콘들을 단다.
 * clusterColors가 있으면 묶음이라 대표 자리의 깃발과 이름, 표시를 빼고 묶인 수와 색만 그린다
 */
export const PlaceMark = ({
  name,
  color,
  isDone = false,
  isPulled = false,
  hasFood = false,
  hasPlay = false,
  hasSchedule = false,
  isScheduleOver = false,
  hasBucket = false,
  rating,
  marks = [],
  clusterColors = [],
  showsName = false,
  isSelected,
}: {
  name: string;
  color: string;
  /** 다녀온 자리(isPlaceDone)면 초록 테두리로 칠해 한눈에 가린다 */
  isDone?: boolean;
  /** 지도에서 뽑아 둔 자리면 점선 테두리로 그린다. 다녀온 자리여도 초록 테두리 대신 점선을 쓴다 */
  isPulled?: boolean;
  hasFood?: boolean;
  hasPlay?: boolean;
  hasSchedule?: boolean;
  /** 붙은 일정이 모두 지났으면 일정 아이콘을 흐리게 그린다 */
  isScheduleOver?: boolean;
  hasBucket?: boolean;
  /** 먹은 음식들의 별점 평균. 있으면 동그라미 아래에 적는다 */
  rating?: TShownRating;
  /** 깃발에 단 표시(shownMarksOf). 갔던 곳은 초록 테두리(isDone)로 보여 줘서 아이콘을 얹지 않는다 */
  marks?: readonly TFlagMark[];
  /** 가까이 붙어서 이 마커 하나로 묶어 그린 자리들의 색. 대표 자리도 들어 있다 */
  clusterColors?: readonly string[];
  /** 고르지 않아도 이름을 띄운다. 많이 확대했을 때 쓴다 */
  showsName?: boolean;
  isSelected: boolean;
}) => {
  if (clusterColors.length > 0) return <ClusterMark total={clusterColors.length} colors={clusterColors} />;
  const shownMarks = FLAG_MARKS.filter(mark => mark !== "visited" && marks.includes(mark));
  // 뽑아 둔 자리는 다시 꽂을 깃발이라 한 종류만 붙었어도 깃발로 그린다.
  const { center, badges } = placeIconsOf({ showsFlag: isPulled, hasFood, hasPlay, hasSchedule, hasBucket, isScheduleOver });
  return (
    <span className="relative block size-[34px]">
      {(isSelected || showsName) && (
        <span
          className={cx(
            "absolute bottom-full left-1/2 -translate-x-1/2 truncate",
            isSelected ? "max-w-48" : "max-w-32",
            "rounded-full px-2 py-0.5 text-[0.75rem] font-bold whitespace-nowrap text-ink shadow-[0_1px_4px_rgb(0_0_0/0.3)]",
            // 표시 아이콘이 동그라미 위로 삐져나오고 고른 마커는 커져서, 그만큼 이름표를 더 띄운다.
            isSelected ? (shownMarks.length > 0 ? "mb-4" : "mb-1.5") : shownMarks.length > 0 ? "mb-2.5" : "mb-0.5",
          )}
          // 지도가 비치지 않게 투명도 대신 카드 색에 깃발 색을 조금 섞는다.
          style={{ background: `color-mix(in srgb, ${color} 5%, var(--color-card))` }}
        >
          {name}
        </span>
      )}
      {/* 이름표가 모두 뜨는 축척에서도 고른 마커가 구별되게 키우고 테두리를 두른다. */}
      <span className={cx("relative block size-full transition-transform duration-150 motion-reduce:transition-none", isSelected && "scale-125")}>
        {/* 아이콘 선이 검정이라 어두운 테마에서도 보이게 밝은 바탕을 깐다. */}
        <span
          className={cx(
            "flex size-full items-center justify-center rounded-full shadow-[0_1px_4px_rgb(0_0_0/0.35)]",
            isPulled ? PULLED_RING : isDone ? "border-2 border-[#4a9a52] bg-[#dcefd6]" : "bg-[#fff6ec]",
            isSelected && "ring-2 ring-[#2d2b28]",
          )}
        >
          {center ? <center.Icon className={cx("size-6", center.isDim && DIM_ICON)} /> : <FlagIcon color={color} className={cx("size-[26px]", isPulled && PULLED_FLAG)} />}
        </span>
        {shownMarks.length > 0 && (
          <span className="absolute -top-2.5 left-1/2 flex -translate-x-1/2">
            {shownMarks.map(mark => {
              const Icon = FLAG_MARK_ICONS[mark];
              return <Icon key={mark} className="-mx-px size-[14px]" />;
            })}
          </span>
        )}
        {badges.length > 0 && (
          <span className="absolute -right-1.5 -bottom-1.5 flex">
            {badges.map(({ Icon, isDim }, index) => (
              <Icon key={index} className={cx("size-[18px]", index > 0 && "-ml-2", isDim && DIM_ICON)} />
            ))}
          </span>
        )}
      </span>
      {rating !== undefined && (
        <span
          className={cx(
            "absolute top-full left-1/2 flex -translate-x-1/2 items-center gap-px rounded-full bg-card px-1.5 text-[0.7rem] leading-[1.35] font-bold whitespace-nowrap text-ink tabular-nums shadow-[0_1px_3px_rgb(0_0_0/0.3)]",
            // 오른쪽 아래 아이콘을 가리지 않고, 고른 마커가 커져도 붙지 않게 내린다.
            badges.length > 0 || isSelected ? "mt-1.5" : "-mt-1",
          )}
        >
          <span className="size-3 shrink-0">
            <Star fill={1} />
          </span>
          {ratingTextOf(rating)}
        </span>
      )}
    </span>
  );
};

// 고른 마커(지름 42px, 테두리 2px) 바깥에서 선이 시작하는 거리(px)
const TAIL_START = 24;

/** 펼치거나 비켜 그린 마커를 골랐을 때 실제 자리를 가리키는 선과 점. 크기 없는 상자를 마커 자리에 두고, x와 y는 거기서 실제 자리까지의 거리(px)다 */
export const TailMark = ({ x, y, color }: { x: number; y: number; color: string }) => {
  const ratio = TAIL_START / Math.hypot(x, y);
  const line = { x1: x * ratio, y1: y * ratio, x2: x, y2: y, strokeLinecap: "round" } as const;
  return (
    <span aria-hidden className="pointer-events-none relative block size-0">
      <svg className="absolute top-0 left-0 size-px overflow-visible">
        <line {...line} stroke="#fff6ec" strokeWidth={5} />
        <line {...line} stroke="#2d2b28" strokeWidth={2} />
        <circle cx={x} cy={y} r={5} fill={color} stroke="#fff6ec" strokeWidth={2} />
      </svg>
    </span>
  );
};

/** 내 위치 점 둘레에 펼치는 방향 부채꼴. 크기 없는 상자의 가운데를 축으로 heading만큼 돌린다 */
export const HeadingCone = ({ heading, color, className }: { heading: number; color: string; className?: string }) => (
  <svg viewBox="0 0 80 80" className={cx("absolute -top-10 -left-10 size-20", className)} style={{ transform: `rotate(${heading}deg)` }} aria-hidden>
    <defs>
      {/* 내 점과 상대 점이 한 화면에 같이 있어서 색마다 id를 나눈다. */}
      <radialGradient id={`heading-${color.slice(1)}`} cx="40" cy="40" r="38" gradientUnits="userSpaceOnUse">
        <stop offset="0.2" stopColor={color} stopOpacity="0.55" />
        <stop offset="1" stopColor={color} stopOpacity="0" />
      </radialGradient>
    </defs>
    <path d="M40 40L24 5A38 38 0 0 1 56 5Z" fill={`url(#heading-${color.slice(1)})`} />
  </svg>
);

export const LOCATION_BLUE = "#3b82f6";

// 기기 위치에 그리는 프로필은 등록 위치 핀(PIN_SIZE)보다 작게 그려서 둘레의 방향 부채꼴이 보이게 한다.
const LIVE_AVATAR_SIZE = 40;

/**
 * 기기 위치로 찍는 위치 점. 크기 없는 상자를 좌표에 두고 가운데에 그린다. user를 주면 점 대신 그 사람 프로필을 그린다.
 * heading을 알면 그쪽으로 부채꼴을 펼친다. 앱 그림은 한 장으로 뜨니 isStill로 퍼지는 고리를 뺀다
 */
export const MyLocationDot = ({
  heading,
  isStill = false,
  color = LOCATION_BLUE,
  user,
}: {
  heading?: number;
  isStill?: boolean;
  color?: string;
  user?: Pick<IUser, "nickname" | "avatarUrl">;
}) => (
  <span className="relative block size-0">
    {/* 웹 지도는 방향이 바뀔 때 부채꼴을 돌려 옮긴다. heading은 MyLocationMarker가 가까운 쪽으로 이어 붙인 값이라 한 바퀴 거꾸로 돌지 않는다. */}
    {heading !== undefined && <HeadingCone heading={heading} color={color} className={isStill ? undefined : "transition-transform duration-300 ease-out"} />}
    {user ? (
      <span
        className="absolute flex rounded-full p-0.5 shadow-[0_2px_8px_rgb(0_0_0/0.35)]"
        style={{ background: color, top: -(LIVE_AVATAR_SIZE / 2 + 2), left: -(LIVE_AVATAR_SIZE / 2 + 2) }}
      >
        <Avatar user={user} color={color} size={LIVE_AVATAR_SIZE} />
      </span>
    ) : (
      <>
        {!isStill && <span className="absolute -top-4 -left-4 size-8 animate-ping rounded-full opacity-30 motion-reduce:hidden" style={{ background: color }} />}
        <span className="absolute -top-2.5 -left-2.5 size-5 rounded-full border-[3px] border-white shadow-[0_1px_4px_rgb(0_0_0/0.4)]" style={{ background: color }} />
      </>
    )}
  </span>
);

// 부스터 불꽃에서 뒤로 튀는 불똥. 아이콘 상자 위에서부터의 높이(px)와 튀기 시작하는 때(초)다.
const BOOST_SPARKS = [
  { top: 13, delay: 0 },
  { top: 24, delay: 0.17 },
  { top: 32, delay: 0.34 },
];

/** 실 위를 가는 수단 아이콘. 상자는 아이콘 크기(48px)라서 가운데가 실 위의 좌표에 놓인다 */
export const TripIcon = ({ Icon, isFlipped, isPaused, arrived, isBoosting }: { Icon: TIcon; isFlipped: boolean; isPaused: boolean; arrived: boolean; isBoosting: boolean }) => (
  // 뒤집기와 갸우뚱을 한 요소에 주면 transform이 서로 덮어써서 감싸는 요소에 따로 준다.
  // 만나서 멈춘 동안은 온 쪽으로 반 칸 비켜 서서 둘이 나란히 마주 보고, 서로에게 기대듯 기운다.
  <span className={cx("block transition-transform duration-500", isPaused && (isFlipped ? "translate-x-5" : "-translate-x-5"))}>
    <span
      className={cx("block", isPaused ? "animate-[meet-lean_1.4s_ease-in-out_infinite]" : !arrived && !isBoosting && "animate-[travel-wobble_0.7s_ease-in-out_infinite]")}
      style={isPaused ? ({ "--lean": isFlipped ? "-7deg" : "7deg" } as CSSProperties) : undefined}
    >
      {/* 불꽃이 꼬리 쪽에 붙게 아이콘과 함께 뒤집는다. */}
      <span className={cx("relative block", isFlipped && "-scale-x-100")}>
        {/* 만나서 머문 뒤 밀린 길을 따라잡는 동안은 꼬리에서 불꽃을 뿜고 잘게 떤다. */}
        {isBoosting && (
          <>
            <BoostFlameIcon className="absolute top-1.5 right-[38px] size-9 origin-right animate-[boost-flame_0.13s_ease-in-out_infinite_alternate]" />
            {BOOST_SPARKS.map(spark => (
              <span
                key={spark.top}
                aria-hidden
                className="absolute right-[66px] size-[5px] animate-[boost-spark_0.5s_linear_infinite] rounded-full border-[1.5px] border-[#2d2b28] bg-[#f6cf5f]"
                style={{ top: spark.top, animationDelay: `${spark.delay}s` }}
              />
            ))}
          </>
        )}
        <span className={cx("relative block", isBoosting && "animate-[boost-shake_0.09s_linear_infinite]", (isPaused || arrived) && "traveler-still")}>
          <Icon className="block size-12 drop-shadow-[0_1px_2px_rgb(0_0_0/0.35)]" />
        </span>
      </span>
    </span>
  </span>
);

/**
 * 수단 머리 위의 이름표. 아이콘 상자 안에 넣어서 그 상자를 기준으로 자리를 잡는다.
 * away가 있으면 상대 쪽 것과 함께 가는 것이라 아이콘 가운데에서 반대쪽으로 비켜난 곳에 이름표의 가까운 모서리를 붙인다
 */
export const TripLabel = ({ parts, color, away, isClaim }: { parts: ITripLabel; color: string; away: { x: number; y: number } | undefined; isClaim: boolean }) => {
  // 아이콘은 네모라서 방향을 원 대신 네모 둘레로 늘린다. 원으로 재면 대각선에서 이름표 모서리가 아이콘 상자 안으로 들어온다.
  const edge = away && { x: away.x / Math.max(Math.abs(away.x), Math.abs(away.y)), y: away.y / Math.max(Math.abs(away.x), Math.abs(away.y)) };
  const awayStyle: CSSProperties | undefined = edge && {
    left: `calc(50% + ${edge.x * LABEL_GAP}px)`,
    top: `calc(50% + ${edge.y * LABEL_GAP}px)`,
    transform: `translate(${-50 + edge.x * 50}%, ${-50 + edge.y * 50}%)`,
  };
  return (
    <span
      className={cx(
        "absolute px-2 py-0.5 text-center text-[0.75rem] font-bold whitespace-nowrap shadow-[0_1px_4px_rgb(0_0_0/0.3)]",
        !awayStyle && "bottom-full left-1/2 mb-1.5 -translate-x-1/2",
        parts.caption ? "rounded-xl" : "rounded-full",
        isClaim ? "bg-thread text-white" : "text-ink",
      )}
      // 지도가 비치지 않게 투명도 대신 카드 색에 보낸 사람 색을 조금 섞는다.
      style={{ ...awayStyle, ...(isClaim ? undefined : { background: `color-mix(in srgb, ${color} 5%, var(--color-card))` }) }}
    >
      <span className="block">
        {parts.claim ? (
          parts.suffix
        ) : (
          <>
            <span style={{ color }}>{parts.name}</span>
            {parts.suffix}
          </>
        )}
      </span>
      {parts.caption && <span className="block text-[0.7rem] font-medium text-muted">{parts.caption}</span>}
    </span>
  );
};

const HEARTS = [
  { left: -14, drift: -10, delay: 0, size: "size-4" },
  { left: 4, drift: 8, delay: 0.5, size: "size-5" },
  { left: -4, drift: -4, delay: 1, size: "size-3.5" },
  { left: 12, drift: 12, delay: 1.5, size: "size-4" },
  { left: -18, drift: -14, delay: 2, size: "size-3.5" },
];

/** 둘이 만난 자리 위로 피어오르는 하트. 크기 없는 상자를 만난 좌표에 두고 거기서부터 잰다 */
export const MeetingHeartsRise = () => (
  <div aria-hidden className="absolute bottom-0 left-1/2 h-14 w-10 -translate-x-1/2">
    {HEARTS.map(heart => (
      <span
        key={heart.delay}
        className="absolute bottom-0 animate-[meet-heart_2.5s_ease-out_infinite] text-thread opacity-0"
        style={{ left: `calc(50% + ${heart.left}px)`, animationDelay: `${heart.delay}s`, "--drift": `${heart.drift}px` } as CSSProperties}
      >
        <HeartIcon filled className={heart.size} />
      </span>
    ))}
  </div>
);

/** 만나 멈춘 동안 아이콘 밑에 띄우는 다시 출발할 때까지 남은 시간 */
export const MeetingPill = ({ leftSeconds }: { leftSeconds: number }) => (
  <span className="absolute top-7 left-1/2 -translate-x-1/2 rounded-full bg-thread px-2 py-0.5 text-[0.75rem] font-bold whitespace-nowrap text-white shadow-[0_1px_4px_rgb(0_0_0/0.3)]">
    꽁냥꽁냥 · {formatTravelTime(Math.ceil(leftSeconds))} 뒤 출발
  </span>
);
