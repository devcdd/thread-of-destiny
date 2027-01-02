import { useEffect, useRef, useState, type ReactNode } from "react";
import { useDismiss } from "@/shared/hooks/useDismiss";
import { createPortal } from "react-dom";
import { FLAG_MARKS, type IMapFlag, type TFlagMark, type TPlantFlag } from "@/features/map/api";
import { type ILatLng, type IPlace } from "@/shared/api/types";
import { formatEatenDay } from "@/features/foods/foods";
import { haptic } from "@/shared/lib/haptics";
import type { IKakaoMap, IKakaoMaps } from "@/shared/lib/kakaoMap";
import { autoVisitedBy, isPlaceDone, nearestPlace, placeAddress, placeName, placeOf, placeRatingOf, shownMarksOf, toggledMarks, type IMapPlace, type TPlacedFood, type TPlacedPlay } from "@/features/map/mapPlaces";
import { navigate } from "@/app/router";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { AUTO_VISITED_HINTS, FLAG_MARK_LABELS } from "./MapFlags";
import { FlagSwatches } from "./FlagSwatches";
import { FLAG_MARK_ICONS, PlaceMark, placeIconsOf, PULLED_FLAG, PULLED_RING, TailMark } from "./mapMarkers";
import { PlacePreview, PreviewPin } from "./PlacePreview";
import { FlagIcon, type TIcon } from "./TravelIcons";
import { BucketIcon } from "@/features/bucket/components/BucketIcon";
import { FoodBookIcon } from "@/features/foods/components/FoodBookIcon";
import { RatingLabel } from "@/features/foods/components/StarRating";
import { formatRating, shownRatingOf, type TShownRating } from "@/features/foods/rating";
import { PlayBookIcon } from "@/features/plays/components/PlayBookIcon";
import { ScheduleDoodleIcon } from "@/features/calendar/components/ScheduleDoodleIcon";
import { isScheduleOver } from "@/features/calendar/scheduleTime";
import { formatClock, formatDayLabel, koreanDayOf } from "@/shared/lib/dates";
import { Button, ChevronIcon, CloseIcon, cx, Modal, PencilIcon, TAP_AREA_ROW, TAP_AREA_Y } from "@/shared/ui/ui";
import { focusNextOnEnter } from "@/shared/lib/keyboard";
import { errorText } from "@/shared/lib/errorText";
import { josa } from "@/shared/lib/josa";

// 서버 server/internal/geo/map_flags.go의 FlagNameMaxRunes와 같아야 한다.
const FLAG_NAME_MAX = 40;
// 서버 map_flags.go의 flagMemoMaxRunes와 같아야 한다.
export const FLAG_MEMO_MAX = 200;
const MEMO_FIELD = "w-full resize-none rounded-xl border border-line bg-card px-3 py-2 text-[0.9rem] leading-snug outline-none placeholder:text-muted/70 focus:border-ink/40";
// 지도 마커(mapMarkers의 PlaceMark)와 같은 초록 테두리다.
const DONE_RING = "border-2 border-[#4a9a52] bg-[#dcefd6]";

/** 카카오 JavaScript 지도 위의 한 자리. 누르면 카드를 띄운다. clusterColors가 있으면 가까운 자리를 묶어 그린 것이라 누르면 풀린다 */
export const PlaceMarker = ({
  maps,
  map,
  place,
  at,
  color,
  clusterColors,
  today,
  showsName,
  isSelected,
  isRaised,
  onPress,
}: {
  maps: IKakaoMaps;
  map: IKakaoMap;
  place: IMapPlace;
  /** 그릴 자리. 펼친 묶음의 자리는 실제 좌표에서 비켜나 있다 */
  at: ILatLng;
  color: string;
  clusterColors: readonly string[];
  today: string;
  showsName: boolean;
  isSelected: boolean;
  /** 고르거나 눌러서 펼친 것이라 다른 자리보다 위에 그린다 */
  isRaised: boolean;
  onPress: (place: IMapPlace) => void;
}) => {
  const [holder] = useState(() => document.createElement("div"));
  const { lat, lng } = at;
  const overlayRef = useRef<ReturnType<typeof makeOverlay>>(undefined);
  const makeOverlay = () => new maps.CustomOverlay({ map, position: new maps.LatLng(lat, lng), content: holder, xAnchor: 0.5, yAnchor: 0.5, zIndex: 0, clickable: true });
  useEffect(() => {
    const overlay = makeOverlay();
    overlayRef.current = overlay;
    return () => overlay.setMap(null);
    // 오버레이를 새로 달면 나타나는 애니메이션이 다시 돌아서, 지도가 바뀔 때만 새로 만들고 자리와 순서는 아래에서 옮긴다.
  }, [maps, map, holder]);
  useEffect(() => {
    overlayRef.current?.setPosition(new maps.LatLng(lat, lng));
  }, [maps, lat, lng]);
  useEffect(() => {
    // 다른 깃발에 가리지 않게 올려도 두 사람 사진과 가는 수단보다는 밑이다.
    overlayRef.current?.setZIndex(isRaised ? 1 : 0);
  }, [isRaised]);
  const name = placeName(place);
  const count = clusterColors.length;
  const rating = placeRatingOf(place);
  const label = [place.flag ? `${name} 깃발` : name, typeof rating === "number" && `별점 ${formatRating(rating)}점`, rating === "locked" && "별점 가려짐"].filter(Boolean).join(", ");
  return createPortal(
    <button
      type="button"
      aria-label={count > 0 ? `장소 ${count}곳 묶음` : label}
      aria-pressed={count > 0 ? undefined : isSelected}
      onClick={() => onPress(place)}
      // 동그라미가 34px이라 보이지 않는 여백을 둘러 누르는 자리를 44px로 넓힌다. 묶음이 풀리거나 펼쳐져 새로 나타날 때는 짧게 커지며 뜬다.
      className="relative block animate-[marker-in_160ms_ease-out] before:absolute before:-inset-[5px] before:rounded-full active:opacity-60 motion-reduce:animate-none"
    >
      <PlaceMark
        name={name}
        color={color}
        isDone={isPlaceDone(place)}
        hasFood={place.foods.length > 0}
        hasPlay={place.plays.length > 0}
        hasSchedule={place.schedules.length > 0}
        isScheduleOver={place.schedules.every(schedule => isScheduleOver(schedule, today))}
        hasBucket={place.buckets.length > 0}
        rating={rating}
        marks={shownMarksOf(place)}
        clusterColors={clusterColors}
        showsName={showsName}
        isSelected={isSelected}
      />
    </button>,
    holder,
  );
};

/** 카카오 JavaScript 지도에서 고른 마커와 실제 자리를 잇는 선. at은 마커를 그린 자리다 */
export const TailMarker = ({ maps, map, at, x, y, color }: { maps: IKakaoMaps; map: IKakaoMap; at: ILatLng; x: number; y: number; color: string }) => {
  const [holder] = useState(() => document.createElement("div"));
  useEffect(() => {
    const overlay = new maps.CustomOverlay({ map, position: new maps.LatLng(at.lat, at.lng), content: holder, xAnchor: 0, yAnchor: 0, zIndex: 1, clickable: false });
    return () => overlay.setMap(null);
  }, [maps, map, holder, at.lat, at.lng]);
  return createPortal(<TailMark x={x} y={y} color={color} />, holder);
};

/** 고른 곳이 지도에서 뽑아 둔 자리일 때 임시 핀 대신 그릴 점선 깃발의 생김새 */
export interface IPulledSpot {
  name: string;
  color: string;
  hasFood: boolean;
  hasPlay: boolean;
  hasSchedule: boolean;
  hasBucket: boolean;
}

export const pulledSpotOf = (place: IMapPlace, color: string): IPulledSpot => ({
  name: placeName(place),
  color,
  hasFood: place.foods.length > 0,
  hasPlay: place.plays.length > 0,
  hasSchedule: place.schedules.length > 0,
  hasBucket: place.buckets.length > 0,
});

/**
 * 검색이나 길게 누르기로 고른 곳에 꽂는 임시 핀. 누르면 그 자리의 지도에 더하기 창을 다시 연다. 주소를 찾는 동안은 깜빡인다.
 * 뽑아 둔 자리(pulled)면 바늘 대신 점선 깃발을 그린다
 */
export const SpotMarker = ({
  maps,
  map,
  at,
  pulled,
  isPending,
  onPress,
}: {
  maps: IKakaoMaps;
  map: IKakaoMap;
  at: ILatLng;
  pulled?: IPulledSpot;
  isPending: boolean;
  onPress: () => void;
}) => {
  const [holder] = useState(() => document.createElement("div"));
  const isPulled = pulled !== undefined;
  useEffect(() => {
    // 바늘은 끝을, 깃발 동그라미는 가운데를 좌표에 둔다.
    const overlay = new maps.CustomOverlay({ map, position: new maps.LatLng(at.lat, at.lng), content: holder, xAnchor: 0.5, yAnchor: isPulled ? 0.5 : 1, zIndex: 1, clickable: true });
    return () => overlay.setMap(null);
  }, [maps, map, holder, at.lat, at.lng, isPulled]);
  return createPortal(
    <button
      type="button"
      aria-label={pulled ? `${pulled.name}, 지도에서 뽑아 둔 곳` : "고른 곳을 지도에 더하기"}
      disabled={isPending}
      onClick={onPress}
      // 바늘(32x40px)과 깃발 동그라미(34px)가 작아서 보이지 않는 여백을 둘러 누르는 자리를 넓힌다.
      className={cx("relative block before:absolute before:-inset-[6px] active:opacity-60", isPending ? "animate-pulse" : "animate-[marker-in_160ms_ease-out] motion-reduce:animate-none")}
    >
      {pulled ? <PlaceMark {...pulled} isPulled isSelected={false} /> : <PreviewPin />}
    </button>,
    holder,
  );
};

/**
 * 목록과 카드에서 그 자리를 알리는 작은 그림. 지도 마커와 같은 그림을 가운데와 오른쪽 아래에 단다. isSmall이면 알약 높이에 맞게 줄인다.
 * 뽑아 둔 자리는 점선 테두리로 그린다. showsFlag면 늘 깃발로 그린다
 */
export const PlaceBadge = ({ place, color, isSmall = false, showsFlag = false }: { place: IMapPlace; color: string; isSmall?: boolean; showsFlag?: boolean }) => {
  const { center, badges } = placeIconsOf({
    showsFlag: showsFlag || place.isPulled === true,
    hasFood: place.foods.length > 0,
    hasPlay: place.plays.length > 0,
    hasSchedule: place.schedules.length > 0,
    hasBucket: place.buckets.length > 0,
  });
  return (
    // 아이콘 선이 검정이라 어두운 테마의 카드 위에서도 보이게 밝은 바탕을 깐다.
    <span
      className={cx("relative flex shrink-0 items-center justify-center rounded-full", isSmall ? "size-8" : "size-10", place.isPulled ? PULLED_RING : isPlaceDone(place) ? DONE_RING : "bg-[#fff6ec]")}
    >
      {center ? <center.Icon className={isSmall ? "size-6" : "size-7"} /> : <FlagIcon color={color} className={cx(isSmall ? "size-6" : "size-7", place.isPulled && PULLED_FLAG)} />}
      {badges.length > 0 && (
        <span className="absolute -right-1.5 -bottom-1 flex">
          {badges.map(({ Icon }, index) => (
            <Icon key={index} className={cx(isSmall ? "size-4" : "size-[1.15rem]", index > 0 && "-ml-2")} />
          ))}
        </span>
      )}
    </span>
  );
};

// 아이콘 선이 검정이라 어두운 테마에서도 보이게 밝은 바탕을 깐다.
const LinkIcon = ({ children }: { children: ReactNode }) => <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#fff6ec]">{children}</span>;

interface ILinkedItem {
  key: string;
  title: string;
  detail: string;
  /** 먹은 음식의 평균 별점 */
  rating?: TShownRating;
  /** 음식 사진이나 포스터, 버킷리스트를 이룬 사진. 없으면 종류 그림을 대신 그린다 */
  thumbUrl?: string;
  /** 지난 일정처럼 흐리게 둘 것 */
  isDim?: boolean;
  onOpen: () => void;
}

interface ILinkedGroup {
  kind: "schedule" | "food" | "play" | "bucket";
  label: string;
  Icon: TIcon;
  items: ILinkedItem[];
}

/** 이 자리에 붙은 것을 종류별로 묶는다. 한 일정의 장소 둘이 이 자리에 같이 있어도 일정은 한 번만 넣는다 */
const linkedGroupsOf = (place: IMapPlace, today: string, onOpenFood: (food: TPlacedFood) => void, onOpenPlay: (play: TPlacedPlay) => void): ILinkedGroup[] => {
  const schedules = [...new Map(place.schedules.map(schedule => [schedule.id, schedule])).values()];
  const groups: ILinkedGroup[] = [
    {
      kind: "food",
      label: "먹도감",
      Icon: FoodBookIcon,
      items: place.foods.map(food => ({
        key: food.id,
        title: food.name,
        detail: food.eatenOn ? `${formatEatenDay(food.eatenOn, today)}에 같이 먹음` : "아직 못 먹음",
        rating: shownRatingOf(food),
        thumbUrl: food.photo?.thumbUrl,
        onOpen: () => onOpenFood(food),
      })),
    },
    {
      kind: "play",
      label: "놀도감",
      Icon: PlayBookIcon,
      items: place.plays.map(play => ({
        key: play.id,
        title: play.title,
        detail: play.seenOn ? `${formatEatenDay(play.seenOn, today)}에 같이 봄` : "아직 못 봄",
        thumbUrl: play.poster?.thumbUrl,
        onOpen: () => onOpenPlay(play),
      })),
    },
    {
      kind: "bucket",
      label: "버킷리스트",
      Icon: BucketIcon,
      items: place.buckets.map(bucket => ({ key: bucket.id, title: bucket.title, detail: bucket.done ? "이룸" : "", thumbUrl: bucket.thumbUrl, onOpen: () => navigate(`/gifts/bucket?item=${bucket.id}`) })),
    },
    {
      kind: "schedule",
      label: "일정",
      Icon: ScheduleDoodleIcon,
      items: schedules.map(schedule => ({
        key: schedule.id,
        title: schedule.title,
        detail: [formatDayLabel(schedule.startsOn), schedule.startTime && formatClock(schedule.startTime), schedule.repeat && "반복"].filter(Boolean).join(" · "),
        isDim: isScheduleOver(schedule, today),
        onOpen: () => navigate(`/calendar?day=${schedule.startsOn}&schedule=${schedule.id}`),
      })),
    },
  ];
  return groups.filter(group => group.items.length > 0);
};

/** 사진을 옆으로 넘겨 보는 줄. 놀도감은 포스터 비율로, 나머지는 정사각형으로 자른다 */
const LinkedPhotos = ({ kind, Icon, items }: ILinkedGroup) => (
  // 넘길 것이 더 있는 게 보이게 팝업 안쪽 여백(p-5)까지 넓혀 끝에서 잘린다.
  <ul className="-mx-5 flex snap-x scroll-pl-5 items-start gap-2.5 overflow-x-auto overscroll-x-contain px-5 pb-1.5">
    {items.map(item => (
      <li key={item.key} className={cx("shrink-0 snap-start", kind === "play" ? "w-[6.1rem]" : "w-[7.3rem]")}>
        <button type="button" onClick={item.onOpen} className="block w-full text-left active:opacity-60">
          <span className={cx("flex items-center justify-center overflow-hidden rounded-xl", kind === "play" ? "aspect-[2/3]" : "aspect-square", item.thumbUrl ? "bg-line" : "bg-[#fff6ec]")}>
            {item.thumbUrl ? <img src={item.thumbUrl} alt="" loading="lazy" draggable={false} className="size-full object-cover" /> : <Icon className="size-10 opacity-75" />}
          </span>
          <span className="mt-1.5 line-clamp-2 text-[0.9rem] leading-tight font-bold break-keep">{item.title}</span>
          {item.rating !== undefined && <RatingLabel rating={item.rating} label="평균 별점" className="mt-0.5 text-[0.8rem]" />}
          {item.detail && <span className="mt-0.5 block text-[0.75rem] leading-tight text-muted">{item.detail}</span>}
        </button>
      </li>
    ))}
  </ul>
);

const LinkedRows = ({ items }: { items: ILinkedItem[] }) => (
  <ul className="flex flex-col gap-1.5">
    {items.map(item => (
      <li key={item.key}>
        <button
          type="button"
          onClick={item.onOpen}
          className={cx("flex min-h-11 w-full items-center gap-2 rounded-xl border border-line py-1.5 pr-2 pl-3 text-left active:bg-paper", item.isDim && "opacity-55")}
        >
          <span className="min-w-0 flex-1 truncate text-[0.9rem] font-bold">{item.title}</span>
          {item.rating !== undefined && <RatingLabel rating={item.rating} label="평균 별점" className="shrink-0 text-[0.8rem]" />}
          {item.detail && <span className="shrink-0 text-[0.75rem] text-muted">{item.detail}</span>}
          <span className="shrink-0 text-muted">
            <ChevronIcon direction="right" />
          </span>
        </button>
      </li>
    ))}
  </ul>
);

/** 보기 창과 고치기 팝업에서 붙은 것을 종류마다 접고 편다. 펴면 사진이 하나라도 있는 종류는 사진 줄로, 없는 종류는 글자 목록으로 보여 준다. 접은 줄에는 이름 미리보기를 둔다. startsOpen이면 모두 펴고 시작한다 */
const LinkedGroups = ({ groups, startsOpen = false }: { groups: ILinkedGroup[]; startsOpen?: boolean }) => {
  const [openKinds, setOpenKinds] = useState<ILinkedGroup["kind"][]>(() => (startsOpen ? groups.map(({ kind }) => kind) : []));
  return (
    <div className="mt-2.5 flex flex-col gap-1">
      {groups.map(group => {
        const { kind, label, Icon, items } = group;
        const isOpen = openKinds.includes(kind);
        return (
          <div key={kind} className={cx(isOpen && "pb-2")}>
            <button
              type="button"
              aria-expanded={isOpen}
              aria-label={`${label} ${items.length}개`}
              onClick={() => setOpenKinds(kinds => (isOpen ? kinds.filter(each => each !== kind) : [...kinds, kind]))}
              className="flex min-h-11 w-full items-center gap-2 text-left active:opacity-60"
            >
              <LinkIcon>
                <Icon className="size-5" />
              </LinkIcon>
              <span className="shrink-0 font-bold">{label}</span>
              <span className="shrink-0 rounded-full bg-paper px-1.5 text-[0.75rem] leading-5 font-bold tabular-nums">{items.length}</span>
              <span className="min-w-0 flex-1 truncate text-right text-[0.85rem] text-muted">{!isOpen && items.map(item => item.title).join(", ")}</span>
              <span className={cx("shrink-0 text-muted transition-transform", isOpen && "rotate-90")}>
                <ChevronIcon direction="right" />
              </span>
            </button>
            {isOpen && (items.some(item => item.thumbUrl) ? <LinkedPhotos {...group} /> : <LinkedRows items={items} />)}
          </div>
        );
      })}
    </div>
  );
};

const hasLinkedPlaces = (place: IMapPlace) => place.foods.length > 0 || place.plays.length > 0 || place.schedules.length > 0 || place.buckets.length > 0;

/** "먹도감, 놀도감, 일정"처럼 이 자리에 장소를 붙인 것들 */
const linkedKinds = (place: IMapPlace) =>
  [place.foods.length > 0 && "먹도감", place.plays.length > 0 && "놀도감", place.schedules.length > 0 && "일정", place.buckets.length > 0 && "버킷리스트"].filter(Boolean).join(", ");

/** 깃발이 한도까지 꽂혀서 새로 꽂지 못할 때의 안내 */
const fullFlagsText = (count: number) => `깃발이 ${count}개 다 꽂혀 있어요. 안 쓰는 깃발을 뽑아 주세요.`;

/** 먹도감 음식이 있는 자리라 지도에서 음식을 더 추가하지 못할 때의 안내. 먹도감에서는 같은 가게의 음식을 여럿 추가할 수 있다 */
const hasFoodText = ([first, ...others]: readonly TPlacedFood[]) =>
  first && `이 자리에는 ${others.length > 0 ? `${first.name} 외 ${others.length}개가` : josa(first.name, "이", "가")} 있어요. 다른 음식은 먹도감에서 추가할 수 있어요.`;

// 작은 카드와 깃발 색 팝오버, 고치기 팝업이 같이 쓰는 저장 흐름. 실패하면 이유를 남긴다.
const useSaving = () => {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();
  const run = async (task: () => Promise<void>) => {
    setIsBusy(true);
    setError(undefined);
    try {
      await task();
      haptic("light");
    } catch (reason) {
      haptic("error");
      setError(errorText(reason));
    } finally {
      setIsBusy(false);
    }
  };
  return { isBusy, error, setError, run };
};

interface IPlaceCardProps {
  place: IMapPlace;
  /** 지금 그려지는 색 */
  color: string;
  /** 색을 따로 고르지 않았을 때 깃발 색 규칙대로 칠할 색 */
  autoColor: string;
  today: string;
  partnerName: string;
  /** 깃발이 한도까지 꽂혀 있으면 그 수. 이 자리에 깃발이 없으면 이름이나 메모를 남길 수 없다 */
  fullFlags?: number;
  /** 아래 넷은 실패하면 던져서 카드가 이유를 보여 주게 한다. color가 빈 문자열이면 깃발 색 규칙을 따른다 */
  onColor: (place: IMapPlace, color: string) => Promise<void>;
  onRename: (place: IMapPlace, name: string) => Promise<void>;
  /** 빈 문자열이면 메모를 지운다 */
  onMemo: (place: IMapPlace, memo: string) => Promise<void>;
  /** 단 표시를 통째로 바꾼다 */
  onMarks: (place: IMapPlace, marks: TFlagMark[]) => Promise<void>;
  /** 깃발과 붙은 음식, 놀도감 작품, 일정을 지우지 않고 지도에서만 뺀다 */
  onRemove: (place: IMapPlace) => Promise<void>;
  onOpenFood: (food: TPlacedFood) => void;
  onOpenPlay: (play: TPlacedPlay) => void;
  onAddFood: (place: IMapPlace) => void;
  onAddPlay: (place: IMapPlace) => void;
  onAddBucket: (place: IMapPlace) => void;
  onClose: () => void;
  /** 카드의 이름 쪽을 누르면 보기 창 뒤에서 마커를 다시 누른 것처럼 그 자리로 간다 */
  onFocus: () => void;
  /** 넓은 화면이면 찾아가기 알약을 두고 오른쪽 아래에 뜬다 */
  isWide?: boolean;
}

// 넓은 화면에서 오른쪽 아래에 둘 때의 최대 폭(rem). 찾아가기 알약이 이만큼 비켜 선다.
export const PLACE_CARD_MAX_REM = 19;

/**
 * 지도의 깃발을 누르면 왼쪽 아래 찾아가기 알약 자리에 대신 뜨는 작은 카드. 넓은 화면에서는 알약을 두고 오른쪽 아래에 뜬다. 지도를 덜 가리게 깃발과 이름만 보여 준다.
 * 깃발을 누르면 색을 바로 고르고, 이름을 누르면 메모 전체와 붙은 것들을 보여 주고, 연필을 누르면 이름, 메모, 표시, 색과 붙은 것들을 팝업에서 고친다.
 * 음식이나 놀도감 작품, 일정에만 장소를 붙인 자리는 아직 깃발이 없어서, 이름이나 메모, 표시, 색을 처음 남길 때 부모가 깃발을 꽂는다
 */
export const PlaceCard = (props: IPlaceCardProps) => {
  const { place, color, autoColor, onColor, onClose, onFocus, isWide = false } = props;
  const memo = place.flag?.memo?.trim();
  const [opened, setOpened] = useState<"view" | "edit">();
  const [isColorOpen, setColorOpen] = useState(false);
  const colorRef = useRef<HTMLDivElement>(null);
  const { isBusy, error, run } = useSaving();
  useDismiss(colorRef, isColorOpen, () => setColorOpen(false), { escape: true });
  const name = placeName(place);
  return (
    <>
      <section
        data-map-block
        aria-label={place.flag ? `${name} 깃발` : name}
        className={cx(
          "absolute bottom-3 z-10 flex h-10 items-center gap-0.5 rounded-full bg-card px-1 text-ink shadow-[0_2px_8px_rgb(0_0_0/0.25)]",
          // 좁은 화면에서는 카드를 띄운 동안 알약과 찾아가기 버튼이 사라져서 가로를 다 쓴다.
          isWide ? "right-3 max-w-[min(19rem,calc(100%-1.5rem))]" : "right-3 left-3",
        )}
      >
        <div ref={colorRef} className="relative shrink-0">
          <button type="button" aria-label="깃발 색 고르기" aria-haspopup="true" aria-expanded={isColorOpen} onClick={() => setColorOpen(open => !open)} className="block rounded-full active:opacity-60">
            {/* 깃발 색을 고르는 버튼이라 지도에서 다른 그림으로 보이는 자리도 깃발로 그린다. */}
            <PlaceBadge place={place} color={color} isSmall showsFlag />
          </button>
          {isColorOpen && (
            // 카드 위로 넘쳐 나와서 카드의 data-map-block 사각형에 들지 않는다. 따로 달아야 앱 지도가 이 자리의 터치를 가져가지 않는다.
            <div data-map-block className="absolute bottom-full left-0 mb-2 w-max rounded-2xl bg-card p-1.5 shadow-[0_4px_16px_rgb(0_0_0/0.25)]">
              <FlagSwatches
                value={place.flag?.color ?? ""}
                auto={{ hex: autoColor, label: "자동" }}
                disabled={isBusy}
                onPick={next =>
                  void run(async () => {
                    await onColor(place, next);
                    setColorOpen(false);
                  })
                }
              />
              {error && <p className="mt-1 w-[13rem] px-1 text-[0.8rem] leading-snug text-thread">{error}</p>}
            </div>
          )}
        </div>
        <button
          type="button"
          aria-label={`${name} 자세히 보기`}
          aria-haspopup="dialog"
          onClick={() => {
            onFocus();
            setOpened("view");
          }}
          className="flex min-w-0 flex-1 items-center gap-0.5 self-stretch px-1 text-left leading-tight active:opacity-60"
        >
          <span className="min-w-0">
            <span className="block truncate text-[0.9rem] font-bold">{name}</span>
            {/* 메모는 카드 높이를 지키게 한 줄로 자른다. 다 보려면 이름을 누른다. */}
            {memo && <span className="block truncate text-[0.7rem] text-muted">{memo.replace(/\s+/g, " ")}</span>}
          </span>
          <span aria-hidden className="shrink-0 text-muted [&_svg]:size-4">
            <ChevronIcon direction="right" />
          </span>
        </button>
        <button
          type="button"
          aria-label={`${name} 수정하기`}
          aria-haspopup="dialog"
          onClick={() => setOpened("edit")}
          className={cx("flex size-8 shrink-0 items-center justify-center rounded-full text-muted active:opacity-60", TAP_AREA_Y)}
        >
          <PencilIcon className="size-[1.15rem]" />
        </button>
        <button type="button" aria-label="닫기" onClick={onClose} className={cx("flex size-8 shrink-0 items-center justify-center rounded-full text-muted active:opacity-60", TAP_AREA_Y)}>
          <CloseIcon />
        </button>
      </section>
      {opened === "view" && <PlaceView {...props} onEdit={() => setOpened("edit")} onClose={() => setOpened(undefined)} />}
      {opened === "edit" && <PlaceEditor {...props} onClose={() => setOpened(undefined)} />}
    </>
  );
};

/** 작은 카드의 이름을 누르면 뜨는 보기 창. 메모 전체와 표시, 누가 언제 꽂았는지, 붙은 먹도감과 일정, 버킷리스트를 보여 준다 */
const PlaceView = ({ place, color, today, partnerName, onOpenFood, onOpenPlay, onEdit, onClose }: IPlaceCardProps & { onEdit: () => void }) => {
  const { flag } = place;
  const name = placeName(place);
  const address = placeAddress(place);
  const memo = flag?.memo?.trim();
  const marks = shownMarksOf(place);
  const linkedGroups = linkedGroupsOf(place, today, onOpenFood, onOpenPlay);
  return (
    <Modal
      label={`${name} 보기`}
      title={
        <span className="flex items-center gap-2.5">
          <PlaceBadge place={place} color={color} />
          <span className="min-w-0">{name}</span>
        </span>
      }
      onClose={onClose}
    >
      {address && address !== name && <p className="text-[0.85rem] break-keep text-muted select-text">{address}</p>}
      {memo && <p className="mt-2.5 rounded-xl bg-paper px-3 py-2 text-[0.95rem] leading-snug break-keep whitespace-pre-line select-text">{memo}</p>}
      {marks.length > 0 && (
        <ul aria-label="깃발 표시" className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1">
          {marks.map(mark => {
            const Icon = FLAG_MARK_ICONS[mark];
            return (
              <li key={mark} className="flex items-center gap-1 text-[0.85rem] font-bold">
                <Icon className="size-5" />
                {FLAG_MARK_LABELS[mark]}
              </li>
            );
          })}
        </ul>
      )}
      {linkedGroups.length > 0 && <LinkedGroups groups={linkedGroups} startsOpen />}
      <div className="mt-3 flex items-center gap-2">
        {flag?.createdAt && (
          <p className="min-w-0 flex-1 text-[0.8rem] break-keep text-muted">
            {flag.mine ? "내가" : `${partnerName}님이`} {formatEatenDay(koreanDayOf(flag.createdAt), today)}에 꽂았어요
          </p>
        )}
        <Button size="sm" onClick={onEdit} className="ml-auto">
          <PencilIcon className="size-[1.05rem]" />
          수정하기
        </Button>
      </div>
    </Modal>
  );
};

/** 깃발에 다는 표시를 하나씩 켜고 끄는 세 칸. lockedMark는 켜진 채로 막아 둔다 */
const FlagMarkButtons = ({
  marks,
  disabled,
  lockedMark,
  onToggle,
  className,
}: {
  marks: readonly TFlagMark[];
  disabled: boolean;
  lockedMark?: TFlagMark;
  onToggle: (mark: TFlagMark) => void;
  className?: string;
}) => (
  <div role="group" aria-label="깃발 표시" className={cx("grid grid-cols-3 gap-1.5", className)}>
    {FLAG_MARKS.map(mark => {
      const Icon = FLAG_MARK_ICONS[mark];
      const isOn = marks.includes(mark);
      return (
        <button
          key={mark}
          type="button"
          aria-pressed={isOn}
          disabled={disabled || mark === lockedMark}
          onClick={() => onToggle(mark)}
          className={cx(
            "flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[0.75rem] font-bold transition-colors active:opacity-60",
            isOn ? "bg-paper text-ink shadow-[inset_0_0_0_1.5px_var(--color-ink)]" : "text-muted",
          )}
        >
          <Icon className={cx("size-6", !isOn && "opacity-45")} />
          {FLAG_MARK_LABELS[mark]}
        </button>
      );
    })}
  </div>
);

/** 작은 카드의 연필을 누르면 뜨는 팝업. 이름과 메모, 표시, 색을 고치고 붙은 먹도감, 놀도감, 일정, 버킷리스트를 열거나 더한다 */
const PlaceEditor = ({ place, color, autoColor, today, partnerName, fullFlags, onColor, onRename, onMemo, onMarks, onRemove, onOpenFood, onOpenPlay, onAddFood, onAddPlay, onAddBucket, onClose }: IPlaceCardProps) => {
  const { flag } = place;
  const { isBusy, error, setError, run } = useSaving();
  const [isRemoving, setRemoving] = useState(false);
  // 고치는 중인 이름과 메모. undefined면 글자로 보여 준다.
  const [draftName, setDraftName] = useState<string>();
  const [draftMemo, setDraftMemo] = useState<string>();
  const name = placeName(place);
  const address = placeAddress(place);
  const memo = flag?.memo ?? "";
  const shownMarks = shownMarksOf(place);
  const autoVisited = autoVisitedBy(place);
  const toggleMark = (mark: TFlagMark) => void run(() => onMarks(place, toggledMarks(flag?.marks ?? [], mark)));
  const saveName = () => {
    const next = draftName?.trim();
    if (!next || next === name) {
      setDraftName(undefined);
      return;
    }
    void run(async () => {
      await onRename(place, next);
      setDraftName(undefined);
    });
  };
  const saveMemo = () => {
    const next = draftMemo?.trim() ?? "";
    if (next === memo) {
      setDraftMemo(undefined);
      return;
    }
    void run(async () => {
      await onMemo(place, next);
      setDraftMemo(undefined);
    });
  };
  // 깃발이 없는 자리에 이름이나 메모를 남기면 깃발이 저절로 꽂혀서, 깃발이 꽉 찼으면 남기지 못한다.
  const lockedHint = !flag && fullFlags !== undefined ? `${fullFlagsText(fullFlags)} 그래야 여기에 이름이나 메모, 표시를 남길 수 있어요.` : undefined;
  // 이미 추가한 음식은 카드에서 열어 고치면 돼서, 같은 자리에 먹도감을 또 만들지 않는다.
  const canAddFood = place.foods.length === 0;
  const linkedGroups = linkedGroupsOf(place, today, onOpenFood, onOpenPlay);
  return (
    <>
      <Modal
        label={`${name} 수정하기`}
        title={flag ? "깃발 수정하기" : "장소 수정하기"}
        isDirty={(draftName !== undefined && draftName.trim() !== name) || (draftMemo !== undefined && draftMemo.trim() !== memo)}
        onClose={onClose}
      >
        <div className="flex items-start gap-2.5">
          <PlaceBadge place={place} color={color} />
          <span className="min-w-0 flex-1 pt-0.5 leading-tight">
            {lockedHint ? (
              <span className="block truncate font-bold">{name}</span>
            ) : draftName === undefined ? (
              <button
                type="button"
                aria-label={`${name} 이름 수정하기`}
                onClick={() => {
                  setError(undefined);
                  setDraftName(name);
                }}
                // 눌러서 고칠 수 있는 이름인 것을 점선 밑줄로 알린다.
                className="block max-w-full truncate text-left font-bold underline decoration-ink/30 decoration-dotted underline-offset-4 active:opacity-60"
              >
                {name}
              </button>
            ) : (
              <form
                className="flex items-center gap-1"
                onSubmit={event => {
                  event.preventDefault();
                  saveName();
                }}
              >
                <input
                  autoFocus
                  aria-label="깃발 이름"
                  value={draftName}
                  maxLength={FLAG_NAME_MAX}
                  enterKeyHint="done"
                  disabled={isBusy}
                  onChange={event => setDraftName(event.target.value)}
                  onKeyDown={event => {
                    if (event.key === "Escape") setDraftName(undefined);
                  }}
                  className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-card px-2.5 font-bold outline-none focus:border-ink/40"
                />
                <Button type="submit" size="sm" variant="primary" disabled={isBusy || !draftName.trim()}>
                  저장
                </Button>
              </form>
            )}
            {address && address !== name && <span className="mt-0.5 block truncate text-[0.8rem] text-muted select-text">{address}</span>}
          </span>
        </div>
        {lockedHint ? (
          <p className="mt-2.5 rounded-xl border border-dashed border-line px-3 py-2 text-[0.85rem] leading-snug break-keep text-muted">{lockedHint}</p>
        ) : draftMemo === undefined ? (
          <button
            type="button"
            aria-label={memo ? "메모 수정하기" : "메모 남기기"}
            onClick={() => {
              setError(undefined);
              setDraftMemo(memo);
            }}
            className={cx(
              "mt-2.5 block w-full rounded-xl px-3 py-2 text-left text-[0.85rem] leading-snug break-keep whitespace-pre-line active:opacity-60",
              memo ? "bg-paper text-ink" : "border border-dashed border-line text-muted",
            )}
          >
            {memo || "+ 메모 남기기"}
          </button>
        ) : (
          <form
            className="mt-2.5 flex flex-col gap-1.5"
            onSubmit={event => {
              event.preventDefault();
              saveMemo();
            }}
          >
            <textarea
              autoFocus
              aria-label="깃발 메모"
              value={draftMemo}
              rows={3}
              maxLength={FLAG_MEMO_MAX}
              disabled={isBusy}
              placeholder="두 사람 다 볼 수 있어요"
              onChange={event => setDraftMemo(event.target.value)}
              onKeyDown={event => {
                if (event.key === "Escape") setDraftMemo(undefined);
              }}
              className={MEMO_FIELD}
            />
            <span className="flex justify-end gap-1.5">
              <Button size="sm" variant="ghost" disabled={isBusy} onClick={() => setDraftMemo(undefined)}>
                취소
              </Button>
              <Button type="submit" size="sm" variant="primary" disabled={isBusy}>
                저장
              </Button>
            </span>
          </form>
        )}
        {linkedGroups.length > 0 && <LinkedGroups groups={linkedGroups} />}
        {!lockedHint && (
          <>
            <FlagMarkButtons
              marks={shownMarks}
              disabled={isBusy}
              // 먹은 음식이나 본 작품, 체크한 버킷리스트 때문에 켜진 갔던 곳은 여기서 끌 수 없어서 아래에 까닭을 적는다.
              lockedMark={autoVisited !== undefined ? "visited" : undefined}
              onToggle={toggleMark}
              className="mt-2.5"
            />
            {autoVisited && <p className="mt-1.5 text-[0.8rem] break-keep text-muted">{AUTO_VISITED_HINTS[autoVisited]}</p>}
            {/* 카드의 깃발을 눌러야 나오는 색 고르기를 모르고 지나치지 않게 여기에도 둔다. */}
            <FlagSwatches value={flag?.color ?? ""} auto={{ hex: autoColor, label: "자동" }} disabled={isBusy} onPick={next => void run(() => onColor(place, next))} className="mt-2" />
          </>
        )}
        {error && <p className="mt-2 text-[0.85rem] text-thread">{error}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <Button size="sm" aria-label={canAddFood ? "이 자리의 음식을 먹도감에 추가하기" : "이미 먹도감에 추가한 자리예요"} disabled={isBusy || !canAddFood} onClick={() => onAddFood(place)} className="disabled:opacity-50">
            + 먹도감
          </Button>
          <Button size="sm" aria-label="이 자리에서 볼 것을 놀도감에 추가하기" disabled={isBusy} onClick={() => onAddPlay(place)}>
            + 놀도감
          </Button>
          <Button size="sm" aria-label="이 자리를 버킷리스트에 담기" disabled={isBusy || lockedHint !== undefined} onClick={() => onAddBucket(place)} className="disabled:opacity-50">
            + 버킷리스트
          </Button>
          <Button variant="ghost" size="sm" className="ml-auto" disabled={isBusy} onClick={() => setRemoving(true)}>
            {flag ? "깃발 뽑기" : "지도에서 뽑기"}
          </Button>
        </div>
        {!canAddFood && (
          <p className="mt-2 text-[0.8rem] leading-snug break-keep text-muted">
            {hasFoodText(place.foods)}{" "}
            <button type="button" onClick={() => navigate("/gifts/foods")} className={cx("font-bold text-ink underline underline-offset-2 active:opacity-60", TAP_AREA_ROW)}>
              먹도감 열기
            </button>
          </p>
        )}
      </Modal>
      {isRemoving && (
        <ConfirmDialog
          title={flag ? "깃발을 뽑을까요?" : "지도에서 뽑을까요?"}
          description={[
            flag && !flag.mine && `${partnerName}님이 꽂은 깃발이에요.`,
            `${flag ? `"${name}" 깃발이` : josa(name, "이", "가")} 두 사람의 지도에서 사라져요.`,
            `${hasLinkedPlaces(place) ? `${linkedKinds(place)}에 붙인 장소는 남고, ` : ""}장소 찾기의 '뽑아 둔 곳'에서 ${flag ? "이름과 메모 그대로 " : ""}다시 꽂을 수 있어요.`,
          ]
            .filter(Boolean)
            .join(" ")}
          confirmLabel="뽑기"
          workingLabel="뽑는 중"
          tone="neutral"
          onConfirm={() => onRemove(place)}
          onClose={() => setRemoving(false)}
        />
      )}
    </>
  );
};

const ADD_CHOICES: { kind: "flag" | "food" | "play" | "bucket"; label: string; hint: string; Icon: TIcon }[] = [
  { kind: "flag", label: "깃발 꽂기", hint: "이름과 메모를 적어 지도에 꽂아요", Icon: FlagIcon },
  { kind: "food", label: "먹도감에 추가하기", hint: "여기서 먹었거나 먹고 싶은 음식을 추가해요", Icon: FoodBookIcon },
  { kind: "play", label: "놀도감에 추가하기", hint: "여기서 봤거나 볼 영화, 공연, 전시회를 추가해요", Icon: PlayBookIcon },
  { kind: "bucket", label: "버킷리스트에 담기", hint: "같이 가 보고 싶은 곳으로 담아요", Icon: BucketIcon },
];

interface IPlaceDialogProps {
  /** 지도에 등록한 모든 자리. 꺼 두거나 걸러 둔 것도 들어 있다 */
  places: IMapPlace[];
  /** 지도에서 뽑아 둔 것만 있는 자리 */
  pulledPlaces: IMapPlace[];
  /** 깃발이 한도까지 꽂혀 있으면 그 수 */
  fullFlags?: number;
  colorOf: (place: IMapPlace) => string;
  /** 색을 따로 고르지 않은 자리에 깃발 색 규칙대로 칠할 색 */
  autoColorOf: (place: IMapPlace) => string;
  /** 깃발을 꽂는다. 실패하면 던져서 팝업이 이유를 보여 주게 한다 */
  onPlant: (flag: TPlantFlag) => Promise<void>;
  /** 고른 장소를 채운 먹도감 창을 연다 */
  onAddFood: (place: IPlace) => void;
  /** 고른 장소를 채운 놀도감 창을 연다 */
  onAddPlay: (place: IPlace) => void;
  /** 고른 장소를 채운 버킷리스트 창을 연다 */
  /** hasFood는 고른 자리에 먹도감 음식이 이미 있는지다 */
  onAddBucket: (place: IPlace, hasFood: boolean) => void;
  /** 고른 곳이 이미 등록한 자리라서 그 자리로 간다 */
  onShow: (place: IMapPlace) => void;
  /** 고른 곳이 뽑아 둔 자리라서 깃발과 붙은 음식, 놀도감 작품, 일정 장소를 지도에 다시 띄운다. 실패하면 던져서 팝업이 이유를 보여 주게 한다 */
  onReplant: (place: IMapPlace) => Promise<void>;
  /** 뽑아 둔 깃발을 이름과 메모까지 지운다. 실패하면 던져서 확인 창이 이유를 보여 주게 한다 */
  onDeletePulled: (flag: IMapFlag) => Promise<void>;
  partnerName: string;
  /** 검색 화면으로 돌아가 다른 곳을 찾는다. 지도를 길게 눌러 고른 곳이면 없다 */
  onSearchAgain?: () => void;
  onClose: () => void;
  /** 지도 위 검색에서 고르거나 지도를 길게 눌러 고른 곳 */
  picked: IPlace;
}

/**
 * 지도에 더하기 팝업. 검색에서 고르거나 지도를 길게 눌러 고른 곳에 깃발을 꽂을지, 먹도감이나 놀도감에 추가할지, 버킷리스트에 담을지 고른다.
 * 이미 등록한 곳이면 그 자리로 가는 줄을, 뽑아 둔 곳이면 다시 꽂는 줄을 위에 둔다
 */
export const PlaceDialog = ({ places, pulledPlaces, fullFlags, colorOf, autoColorOf, onPlant, onAddFood, onAddPlay, onAddBucket, onShow, onReplant, onDeletePulled, partnerName, onSearchAgain, onClose, picked }: IPlaceDialogProps) => {
  const [isPlanting, setPlanting] = useState(false);
  const [isDeleting, setDeleting] = useState(false);
  const [name, setName] = useState(() => picked.label.slice(0, FLAG_NAME_MAX));
  // 비워 두면 깃발 색 규칙을 따른다.
  const [color, setColor] = useState("");
  const [flagMemo, setFlagMemo] = useState("");
  const [marks, setMarks] = useState<TFlagMark[]>([]);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();

  const run = async (task: () => Promise<void>) => {
    setIsBusy(true);
    setError(undefined);
    try {
      await task();
    } catch (reason) {
      haptic("error");
      setError(errorText(reason));
    } finally {
      setIsBusy(false);
    }
  };
  const plant = (place: IPlace) => run(() => onPlant({ name: name.trim(), address: place.address, lat: place.lat, lng: place.lng, color, memo: flagMemo.trim(), marks }));

  const here = nearestPlace(places, picked);
  // 지도에 보이는 자리여도 뽑아 둔 깃발이 따로 남아 있을 수 있다.
  const pulled = nearestPlace(pulledPlaces, picked);

  if (isPlanting) {
    // 이 자리에 먹도감 음식이나 일정이 이미 있으면 꽂은 뒤에 한자리로 묶여서, 자동 색도 묶인 모습으로 고른다.
    const autoColor = autoColorOf({
      ...(here ?? { key: "", lat: picked.lat, lng: picked.lng, foods: [], plays: [], schedules: [], buckets: [] }),
      flag: { id: "", name, address: picked.address, lat: picked.lat, lng: picked.lng, mine: true, marks },
    });
    return (
      <Modal
        label="깃발 꽂기"
        title="깃발 꽂기"
        dismissible={false}
        isDirty={name.trim() !== picked.label.slice(0, FLAG_NAME_MAX).trim() || flagMemo.trim() !== "" || marks.length > 0 || color !== ""}
        onClose={onClose}
      >
        <form
          onSubmit={event => {
            event.preventDefault();
            if (name.trim()) void plant(picked);
          }}
        >
          <p className="font-bold break-keep select-text">{picked.label}</p>
          {picked.address && picked.address !== picked.label && <p className="text-[0.85rem] break-keep text-muted select-text">{picked.address}</p>}
          <label className="mt-4 block text-[0.85rem] text-muted" htmlFor="flag-name">
            깃발 이름
          </label>
          <input
            id="flag-name"
            value={name}
            maxLength={FLAG_NAME_MAX}
            enterKeyHint="next"
            placeholder="지도에 보일 이름"
            onChange={event => setName(event.target.value)}
            onKeyDown={focusNextOnEnter}
            className="mt-1 h-12 w-full rounded-xl border border-line bg-card px-4 outline-none placeholder:text-muted/70 focus:border-ink/40"
          />
          <p className="mt-1.5 text-[0.8rem] break-keep text-muted">우리만의 이름으로 바꿔도 돼요. 꽂은 깃발은 상대 지도에도 보여요.</p>
          <label className="mt-4 block text-[0.85rem] text-muted" htmlFor="flag-memo">
            메모 <span className="text-muted/70">안 적어도 돼요</span>
          </label>
          <textarea
            id="flag-memo"
            value={flagMemo}
            rows={2}
            maxLength={FLAG_MEMO_MAX}
            placeholder="예: 다음에 꼭 같이 가 보기"
            onChange={event => setFlagMemo(event.target.value)}
            className={cx("mt-1", MEMO_FIELD)}
          />
          <p className="mt-4 text-[0.85rem] text-muted">
            표시 <span className="text-muted/70">안 골라도 돼요</span>
          </p>
          <FlagMarkButtons marks={marks} disabled={isBusy} onToggle={mark => setMarks(toggledMarks(marks, mark))} className="mt-1" />
          <p className="mt-4 flex items-center gap-1.5 text-[0.85rem] text-muted">
            깃발 색
            <FlagIcon color={color || autoColor} className="size-5" />
          </p>
          <FlagSwatches value={color} auto={{ hex: autoColor, label: "자동" }} disabled={isBusy} onPick={setColor} className="mt-1" />
          {error && <p className="mt-2 text-[0.85rem] text-thread">{error}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <Button
              disabled={isBusy}
              onClick={() => {
                setError(undefined);
                setPlanting(false);
              }}
            >
              뒤로
            </Button>
            <Button type="submit" variant="primary" disabled={isBusy || !name.trim()}>
              꽂기
            </Button>
          </div>
        </form>
      </Modal>
    );
  }

  // 이미 등록한 자리를 다시 찾았으면 있는 것을 알리고, 겹치는 것은 고르지 못하게 뺀다.
  const flagged = here?.flag ? here : pulled?.flag ? pulled : undefined;
  // 뽑아 둔 깃발은 다시 꽂기로 띄워서, 같은 깃발을 이름부터 다시 적어 꽂는 길은 뺀다.
  const choices = ADD_CHOICES.filter(({ kind }) => kind !== "flag" || !flagged);
  const choose = (kind: (typeof ADD_CHOICES)[number]["kind"]) => {
    if (kind === "flag") setPlanting(true);
    else if (kind === "food") onAddFood(picked);
    else if (kind === "play") onAddPlay(picked);
    // 깃발이 있는 자리는 깃발 좌표를 그대로 보내야 서버가 새로 꽂지 않고 그 깃발에 잇는다. 뽑아 둔 깃발이면 서버가 다시 띄운다.
    else onAddBucket(flagged ? placeOf(flagged) : picked, Boolean(here?.foods.length));
  };
  const pulledFlag = pulled?.flag;
  // 버킷리스트의 갈 곳도 깃발로 꽂아서, 이름과 메모를 다 적은 뒤에야 못 꽂는 것을 알게 되지 않도록 미리 막는다.
  const fullHint = !here?.flag && fullFlags !== undefined ? fullFlagsText(fullFlags) : undefined;
  return (
    <>
      <Modal label="지도에 더하기" title="지도에 더하기" dismissible={false} onClose={onClose}>
        <p className="font-bold break-keep select-text">{picked.label}</p>
        {picked.address && picked.address !== picked.label && <p className="text-[0.85rem] break-keep text-muted select-text">{picked.address}</p>}
        <PlacePreview at={picked} label={picked.label} className="mt-2.5 h-36" />
        {here && (
          <button type="button" onClick={() => onShow(here)} className="mt-3 flex w-full items-center gap-2.5 rounded-xl bg-paper py-2 pr-2 pl-2 text-left active:opacity-60">
            <PlaceBadge place={here} color={colorOf(here)} />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block text-[0.8rem] text-muted">이미 등록한 곳이에요</span>
              <span className="block truncate font-bold">{placeName(here)}</span>
            </span>
            <span className="shrink-0 text-[0.85rem] text-muted">지도에서 보기</span>
          </button>
        )}
        {pulled && (
          <div className="mt-3 rounded-xl border border-dashed border-line p-2">
            <div className="flex items-center gap-2.5">
              <PlaceBadge place={pulled} color={colorOf(pulled)} />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-[0.8rem] break-keep text-muted">지도에서 뽑아 둔 곳이에요</span>
                <span className="block truncate font-bold">{placeName(pulled)}</span>
              </span>
              <Button size="sm" variant="primary" disabled={isBusy} onClick={() => void run(() => onReplant(pulled))} className="shrink-0">
                {isBusy ? "꽂는 중" : "다시 꽂기"}
              </Button>
            </div>
            {pulledFlag?.memo && <p className="mt-2 px-1 text-[0.85rem] leading-snug break-keep whitespace-pre-line text-muted">{pulledFlag.memo}</p>}
            {/* 버킷리스트의 갈 곳인 깃발은 서버가 지우지 않는다. */}
            {pulledFlag && !pulledFlag.buckets?.length && (
              <div className="mt-1 flex justify-end">
                <Button size="sm" variant="ghost" disabled={isBusy} onClick={() => setDeleting(true)}>
                  깃발 지우기
                </Button>
              </div>
            )}
          </div>
        )}
        {pulled && error && <p className="mt-2 text-[0.85rem] text-thread">{error}</p>}
        <div className="mt-3 flex flex-col gap-1">
          {choices.map(({ kind, label, hint, Icon }) => {
            const blockedHint = kind === "food" ? hasFoodText(here?.foods ?? []) : kind === "play" ? undefined : fullHint;
            return (
              <button
                key={kind}
                type="button"
                disabled={blockedHint !== undefined}
                onClick={() => choose(kind)}
                className="flex items-center gap-3 rounded-xl border border-line py-2 pr-2 pl-2 text-left enabled:active:bg-paper"
              >
                {/* 아이콘 선이 검정이라 어두운 테마의 카드 위에서도 보이게 밝은 바탕을 깐다. */}
                <span className={cx("flex size-10 shrink-0 items-center justify-center rounded-full bg-[#fff6ec]", blockedHint && "opacity-50")}>
                  <Icon className="size-7" />
                </span>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className={cx("block font-bold", blockedHint && "text-muted")}>{label}</span>
                  <span className="mt-0.5 block text-[0.8rem] break-keep text-muted">{blockedHint ?? hint}</span>
                </span>
                {!blockedHint && (
                  <span className="shrink-0 text-muted">
                    <ChevronIcon direction="right" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {onSearchAgain && (
          <div className="mt-4 flex justify-end">
            <Button onClick={onSearchAgain}>다시 찾기</Button>
          </div>
        )}
      </Modal>
      {isDeleting && pulledFlag && (
        <ConfirmDialog
          title="깃발을 지울까요?"
          description={[
            !pulledFlag.mine && `${partnerName}님이 꽂은 깃발이에요.`,
            `"${pulledFlag.name}" 깃발이 ${pulledFlag.memo ? "메모까지 " : ""}두 사람 모두에게서 지워지고 되돌릴 수 없어요.`,
            pulled && hasLinkedPlaces(pulled) && `${linkedKinds(pulled)}에 붙인 장소는 그대로 남아요.`,
          ]
            .filter(Boolean)
            .join(" ")}
          confirmLabel="지우기"
          workingLabel="지우는 중"
          onConfirm={() => onDeletePulled(pulledFlag)}
          onClose={() => setDeleting(false)}
        />
      )}
    </>
  );
};
