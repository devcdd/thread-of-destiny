import { useQueryClient } from "@tanstack/react-query";
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { claimTrip, FLAG_MARKS, plantFlag, removeFlag, renameFlag, setFlagColor, setFlagMarks, setFlagMemo, startTrip, type TFlagMark, type IBucketItem, type IFoodItem, type IGifts, type ILatLng, type ILocation, type IMapFlag, type IMapState, type IMapTrip, type IMe, type TPlantFlag, type IUser } from "../api";
import { formatDistance } from "../distance";
import { josa } from "../josa";
import { formatSpeed, formatTravelTime, isTripPaused, labelAway, markTripSeen, meetsAt, ratioBetween, regionAt, TRAVELERS, travelSeconds, tripMovingMs, tripRatio, type IMeetPace, type ITraveler } from "../travel";
import { loadKakaoMaps, type IKakaoMap, type IKakaoMaps, type IKakaoShape } from "../kakaoMap";
import { haptic } from "../haptics";
import { nativeApp, supports } from "../nativeApp";
import { usePageScrollLock } from "../pageScrollLock";
import { queryKeys, useFoods, useGifts, useMapState, usePet } from "../queries";
import { sanitizeCharacter, withGender } from "./character/Character";
import { useFlagColor, useFlagFilter, useFoodFilter, useMapLayers } from "../settings";
import { FLAG_PAIR_NUDGE, FOOD_PAIR_NUDGE, pairFlagsWithFoods } from "../mapPairs";
import { HAS_NATIVE_BRIDGE } from "../shell";
import { FLAG_MARK_ICONS, MeetingHeartsRise, MeetingPill, PIN_SIZE, PinFace, TripIcon, TripLabel } from "./mapMarkers";
import { travelerOf, tripFrame, tripLabel, type IPin, type TMapSpot, type TWho } from "./mapTrip";
import { useMyPosition } from "../myPosition";
import { useLiveShare } from "../liveShare";
import { ConfirmDialog } from "./ConfirmDialog";
import { FLAG_MARK_LABELS, FOOD_EATEN_ICONS, FOOD_EATEN_LABELS, FlagCard, FlagDialog, FlagMarker, MAP_LAYERS, MapLayerToggle, matchesFlagFilter, type ILayerFilter, MyLocationMarker, useDismiss, type TMapLayer, type TMapLayers } from "./MapFlags";
import { BucketEditor } from "./decide/BucketEditor";
import { BucketIcon } from "./decide/BucketIcon";
import { FoodBookIcon } from "./foods/FoodBookIcon";
import { FoodEditor } from "./foods/FoodDex";
import { FoodMarker, FoodPlaceCard, isPlacedFood, type TPlacedFood } from "./foods/FoodMapMarkers";
import { FOOD_EATEN_FILTERS, matchesFoodFilter, numberFoods, type TFoodEatenFilter } from "../foods";
import { LEGACY_FLAG_PIN, NativeMapLayer } from "./NativeMapLayer";
import { goBackOr } from "./PageHeader";
import { useToast } from "./Toast";
import { AddBadgeIcon, EyeIcon, FlagIcon, LocateIcon, SneakerIcon, TRAVELER_ICONS, type TIcon } from "./TravelIcons";
import { DoodleButton, DoorIcon } from "./character/PetIcons";
import { Avatar, Button, ChevronIcon, cx, HeartIcon, Modal, YarnIcon } from "./ui";

const goBack = goBackOr("/settings");

// 두 사람이 아주 가까워도 동네가 보이게 이보다 더 확대해서 시작하지 않는다. 카카오 지도의 확대 단계 4는 축척 100m쯤이다.
const CLOSEST_LEVEL = 4;
// 아래 목록이나 왼쪽 아래의 가는 것 버튼을 누르면 이 단계(축척 50m쯤)로 확대해서 그 자리로 간다.
const FOCUS_LEVEL = 3;
/** 지도를 연 뒤 이 시간(ms) 안에 내 위치가 잡혀야 처음 화면을 내 위치로 옮긴다 */
const START_POSITION_WAIT = 3000;
// 두 사람을 화면에 맞출 때 프로필 사진이 가장자리에 잘리지 않게 두는 여백(px)
const EDGE = PIN_SIZE / 2 + 24;
/** 좌표들이 top 아래 칸에 다 들어오는 가장 큰 확대 단계로 맞춘다. 좌표가 한 곳이면 CLOSEST_LEVEL로 그 자리를 가운데에 둔다 */
const fitSpots = (maps: IKakaoMaps, map: IKakaoMap, spots: readonly ILatLng[], top: number) => {
  const [first] = spots;
  if (!first) return;
  if (spots.every(spot => spot.lat === first.lat && spot.lng === first.lng)) {
    map.setLevel(CLOSEST_LEVEL);
    map.setCenter(new maps.LatLng(first.lat, first.lng));
    return;
  }
  const bounds = new maps.LatLngBounds();
  spots.forEach(spot => bounds.extend(new maps.LatLng(spot.lat, spot.lng)));
  map.setBounds(bounds, top, EDGE, EDGE, EDGE);
  // 가운데를 붙잡고 줄여야 위쪽 여백 때문에 올려 둔 중심이 밀리지 않는다.
  if (map.getLevel() < CLOSEST_LEVEL) {
    const lats = spots.map(spot => spot.lat);
    const lngs = spots.map(spot => spot.lng);
    map.setLevel(CLOSEST_LEVEL, { anchor: new maps.LatLng((Math.min(...lats) + Math.max(...lats)) / 2, (Math.min(...lngs) + Math.max(...lngs)) / 2) });
  }
};
const FALLBACK_THREAD = "#c4463c";

const errorText = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));

// 폴리라인은 #xxxxxx 꼴의 색만 받아서 테마의 실 색을 계산된 값으로 읽는다.
const threadColor = () => {
  const color = getComputedStyle(document.documentElement).getPropertyValue("--color-thread").trim();
  return /^#[0-9a-f]{6}$/i.test(color) ? color : FALLBACK_THREAD;
};

const Pin = ({ pin, onFocus }: { pin: IPin; onFocus: (point: ILatLng) => void }) => (
  <button type="button" aria-label={`${pin.user.nickname} 위치로 옮기기`} onClick={() => onFocus(pin)} className="block rounded-full active:opacity-60">
    <PinFace pin={pin} />
  </button>
);

interface ITravelerListProps {
  distanceKm: number;
  rewards: IMapState["rewards"] | undefined;
  isDisabled: boolean;
  onPick: (traveler: ITraveler) => void;
}

/** 수단마다 걸리는 시간과 완주 보상을 보여 주는 목록. 한 줄이 3.25rem이라 일곱 줄까지만 보이고 나머지는 안에서 넘긴다 */
const TravelerList = ({ distanceKm, rewards, isDisabled, onPick }: ITravelerListProps) => {
  const [isAtEnd, setAtEnd] = useState(false);
  const measure = useCallback((list: HTMLUListElement | null) => {
    if (list) setAtEnd(list.scrollTop + list.clientHeight >= list.scrollHeight - 4);
  }, []);
  return (
    <ul
      ref={measure}
      onScroll={event => measure(event.currentTarget)}
      // iOS는 넘길 때만 스크롤바를 보여 줘서, 아래에 더 있는 동안은 끝을 흐리게 해서 알린다. 스크롤바는 카드 여백에 놓는다.
      className={cx("mt-2 -mr-2 flex max-h-[22.75rem] flex-col overflow-y-auto overscroll-contain pr-2", !isAtEnd && "mask-b-from-[calc(100%-2.5rem)]")}
    >
      {TRAVELERS.map(traveler => {
        const Icon = TRAVELER_ICONS[traveler.id];
        const reward = rewards?.find(r => r.traveler === traveler.id);
        return (
          <li key={traveler.id}>
            <button
              type="button"
              disabled={isDisabled}
              onClick={() => onPick(traveler)}
              className="flex w-full items-center gap-2.5 rounded-xl px-1 py-1 text-left enabled:active:bg-line disabled:opacity-60"
            >
              {/* 아이콘 선이 검정이라 어두운 테마의 카드 위에서도 보이게 밝은 바탕을 깐다. */}
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#fff6ec]">
                <Icon className="size-9" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{traveler.name}</span>
                <span className="block truncate text-[0.75rem] text-muted tabular-nums">{formatSpeed(traveler.kmh)}</span>
              </span>
              <span className="flex shrink-0 flex-col items-end">
                <span className="font-bold text-thread">{formatTravelTime(travelSeconds(distanceKm, traveler.kmh))}</span>
                {reward && reward.points > 0 && (
                  <span className="flex items-center gap-0.5 text-[0.75rem] text-muted tabular-nums">
                    {reward.rewardedToday ? (
                      "오늘 받음"
                    ) : (
                      <>
                        <YarnIcon className="size-3.5" />
                        {reward.points.toLocaleString("ko-KR")}
                      </>
                    )}
                  </span>
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
};

/**
 * from에서 to로 그은 실을 따라 t(0~1)만큼 간 자리를 준다.
 * 카카오 지도는 실을 자기 평면 좌표에서 곧게 그어서, 위도와 경도를 따로 나누면 먼 거리에서는 실 옆으로 벗어난다
 */
const threadOf = (maps: IKakaoMaps, from: ILatLng, to: ILatLng) => {
  const a = new maps.LatLng(from.lat, from.lng).toCoords();
  const b = new maps.LatLng(to.lat, to.lng).toCoords();
  return (t: number) => new maps.Coords(a.getX() + (b.getX() - a.getX()) * t, a.getY() + (b.getY() - a.getY()) * t).toLatLng();
};

/** 서버 시계로 now(ms)일 때 지도에 그은 실 위의 자리 */
const tripSpot = (maps: IKakaoMaps, trip: IMapTrip, pace: IMeetPace, now: number, meeting: IMapState["meeting"]): ILatLng => {
  const point = threadOf(maps, trip.from, trip.to)(tripRatio(trip, pace, now, meeting));
  return { lat: point.getLat(), lng: point.getLng() };
};

/** 만난 자리를 지도에 그은 실 위로 옮긴다. 서버는 위도와 경도를 따로 나눠 적어서 그대로 두면 실 옆에 놓인다 */
const meetingSpot = (maps: IKakaoMaps, trips: IMapTrip[], meeting: NonNullable<IMapState["meeting"]>): ILatLng => {
  const trip = trips.find(candidate => meetsAt(candidate, meeting));
  if (!trip) return meeting.at;
  const point = threadOf(maps, trip.from, trip.to)(ratioBetween(trip.from, trip.to, meeting.at));
  return { lat: point.getLat(), lng: point.getLng() };
};

/**
 * 실 위를 가는 것. 출발한 때부터 지난 시간으로 자리를 정해서 두 사람 화면에서 같은 곳에 있다.
 * 머리 위에 남은 시간과 지나는 시/군/구를 띄우고, 가는 쪽이 왼쪽이면 왼쪽을 보게 뒤집는다. 내 것이 닿으면 눌러서 완주를 확인한다
 */
const TripMarker = ({
  maps,
  map,
  trip,
  other,
  clockOffset,
  pace,
  meeting,
  color,
  isFollowed,
  onClaim,
  onFocus,
}: {
  maps: IKakaoMaps;
  map: IKakaoMap;
  trip: IMapTrip;
  /** 상대 쪽 사람이 보낸 것. 있으면 이름표를 그것과 반대쪽에 띄운다 */
  other: IMapTrip | undefined;
  /** 서버 시계에서 기기 시계를 뺀 ms */
  clockOffset: number;
  pace: IMeetPace;
  /** 가장 최근에 만난 때와 자리. 거기서 멈춘 동안은 마커를 그 자리에 둔다 */
  meeting: IMapState["meeting"];
  /** 보낸 사람의 색. 이름표의 수단 이름과 배경을 칠한다 */
  color: string;
  /** 지도가 이 수단을 따라가는지. 따라가는 동안은 매 프레임 옮기고 지도 가운데를 맞춘다 */
  isFollowed: boolean;
  onClaim: (trip: IMapTrip) => void;
  onFocus: (point: ILatLng) => void;
}) => {
  const [holder] = useState(() => document.createElement("div"));
  // 매 프레임 바뀌는 비율과 초는 빼고 화면에 보이는 값만 들고 있어서, 보이는 것이 그대로인 프레임에는 마커를 다시 그리지 않는다.
  const [shown, setShown] = useState({ arrived: false, remainingText: "", isPaused: false, isBoosting: false, region: undefined as string | undefined, isOtherAhead: undefined as boolean | undefined });
  const setFrameState = (next: ReturnType<typeof tripFrame>) =>
    setShown(previous =>
      previous.arrived === next.arrived &&
      previous.remainingText === next.remainingText &&
      previous.isPaused === next.isPaused &&
      previous.isBoosting === next.isBoosting &&
      previous.region === next.region &&
      previous.isOtherAhead === next.isOtherAhead
        ? previous
        : { arrived: next.arrived, remainingText: next.remainingText, isPaused: next.isPaused, isBoosting: next.isBoosting, region: next.region, isOtherAhead: next.isOtherAhead },
    );
  const { arrived, isPaused, isBoosting, isOtherAhead } = shown;
  const { startedAt, arrivesAt, from, to } = trip;
  // 마커를 옮길 때마다 읽기만 해서, 바뀌어도 마커를 다시 만들지 않게 ref로 넘긴다.
  const regionsRef = useRef(trip.regions);
  regionsRef.current = trip.regions;
  const otherRef = useRef(other);
  otherRef.current = other;
  const otherKey = other ? [other.id, other.startedAt, other.arrivesAt, ...(other.pauses ?? [])].join(",") : "";
  // 배열은 받을 때마다 새로 만들어져서, 내용이 같으면 마커를 다시 만들지 않게 글자로 비교한다.
  const pausesKey = (trip.pauses ?? []).join(",");
  const metAt = meeting?.metAt;
  const metLat = meeting?.at.lat;
  const metLng = meeting?.at.lng;
  const followedRef = useRef(isFollowed);
  followedRef.current = isFollowed;
  const wakeRef = useRef<() => void>(undefined);

  useEffect(() => {
    const timing = { startedAt, arrivesAt, pauses: pausesKey ? pausesKey.split(",") : [], from: { lat: from.lat, lng: from.lng }, to: { lat: to.lat, lng: to.lng } };
    const met = metAt !== undefined && metLat !== undefined && metLng !== undefined ? { metAt, at: { lat: metLat, lng: metLng } } : null;
    const moving = tripMovingMs(timing, pace) / 1000;
    const at = threadOf(maps, timing.from, timing.to);
    const overlay = new maps.CustomOverlay({ map, position: at(0), content: holder, xAnchor: 0.5, yAnchor: 0.5, zIndex: 3, clickable: true });
    let frame = 0;
    let timer = 0;
    const step = () => {
      const now = Date.now() + clockOffset;
      const next = tripFrame(timing, regionsRef.current, otherRef.current, pace, now, met);
      const position = at(next.ratio);
      overlay.setPosition(position);
      if (followedRef.current) map.setCenter(position);
      setFrameState(next);
      if (next.arrived) return;
      // 몇 분 안에 닿는 것과 부스터를 쓰는 동안은 매 프레임 움직이고, 오래 걸리는 것은 1초마다 옮겨도 화면에서 차이가 없다.
      // 따라가는 동안은 확대해서 보니 1초마다 옮기면 뚝뚝 끊겨 보여서 매 프레임 옮긴다.
      // 멈추거나 부스터를 쓰기 시작하는 때는 놓치지 않게 맞춰서 깨어난다.
      if (moving <= 120 || next.isBoosting || followedRef.current) frame = requestAnimationFrame(step);
      else timer = window.setTimeout(step, Math.max(16, Math.min(1000, next.until - now)));
    };
    step();
    wakeRef.current = () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      step();
    };
    return () => {
      wakeRef.current = undefined;
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      overlay.setMap(null);
    };
  }, [maps, map, holder, from.lat, from.lng, to.lat, to.lng, startedAt, arrivesAt, pausesKey, pace, metAt, metLat, metLng, clockOffset, otherKey]);

  // 1초마다 깨어나던 마커도 따라가기 시작하면 바로 매 프레임 옮긴다.
  useEffect(() => {
    if (isFollowed) wakeRef.current?.();
  }, [isFollowed]);

  const traveler = travelerOf(trip);
  if (!traveler) return null;
  const Icon = TRAVELER_ICONS[traveler.id];
  const parts = tripLabel(trip.fromMe, traveler.name, { ...shown, ratio: 0, until: 0 });
  const away = isOtherAhead === undefined ? undefined : labelAway(from, to, isOtherAhead ? 0 : 1, isOtherAhead ? 1 : 0);
  const body = (
    <>
      {/* 상자의 크기는 아이콘만으로 정해서, 아이콘 한가운데가 실 위의 좌표에 놓이게 한다. */}
      {!isPaused && <TripLabel parts={parts} color={color} away={away} isClaim={arrived && trip.fromMe} />}
      <TripIcon Icon={Icon} isFlipped={to.lng < from.lng} isPaused={isPaused} arrived={arrived} isBoosting={isBoosting} />
    </>
  );
  return createPortal(
    arrived && trip.fromMe ? (
      <button type="button" aria-label={`${traveler.name} 완주 확인`} onClick={() => onClaim(trip)} className="relative block active:opacity-60">
        {body}
      </button>
    ) : (
      <button
        type="button"
        aria-label={`${traveler.name} 있는 곳으로 옮기기`}
        onClick={() => onFocus(tripSpot(maps, trip, pace, Date.now() + clockOffset, meeting))}
        className="relative block active:opacity-60"
      >
        {body}
      </button>
    ),
    holder,
  );
};

/** 둘이 만나 멈춘 동안 그 자리 위로 하트가 피어오르고, 다시 출발할 때까지 남은 시간을 띄운다 */
const MeetingHearts = ({
  maps,
  map,
  metAt: metAtText,
  at: { lat, lng },
  pauseMs,
  clockOffset,
}: {
  maps: IKakaoMaps;
  map: IKakaoMap;
  metAt: string;
  at: ILatLng;
  pauseMs: number;
  clockOffset: number;
}) => {
  const [holder] = useState(() => document.createElement("div"));
  // 다시 출발할 때까지 남은 초. 만나기 전이나 다시 출발한 뒤면 undefined라서 보이지 않는다.
  const [left, setLeft] = useState<number>();
  const metAt = Date.parse(metAtText);

  useEffect(() => {
    const overlay = new maps.CustomOverlay({ map, position: new maps.LatLng(lat, lng), content: holder, zIndex: 4 });
    let timer = 0;
    const tick = () => {
      const now = Date.now() + clockOffset;
      const end = metAt + pauseMs;
      setLeft(now >= metAt && now < end ? (end - now) / 1000 : undefined);
      if (now >= end) return;
      // 만나기 전에는 만날 때 깨어나고, 멈춘 동안은 1초마다 남은 시간을 줄인다. 다시 출발하는 때에는 맞춰 깨어나서 이름표를 바로 지운다.
      timer = window.setTimeout(tick, now < metAt ? Math.min(metAt - now, 2 ** 31 - 1) : Math.min(1000, end - now));
    };
    tick();
    return () => {
      clearTimeout(timer);
      overlay.setMap(null);
    };
  }, [maps, map, holder, lat, lng, metAt, pauseMs, clockOffset]);

  if (left === undefined) return null;
  return createPortal(
    // 크기 없는 상자를 만난 좌표에 두고 거기서부터 잰다. 하트는 두 아이콘 사이에서 피어오르고 이름표는 아이콘 밑에 온다.
    // 아이콘을 덮어도 마커를 누르는 것은 막지 않는다.
    <div className="pointer-events-none relative size-0">
      <MeetingHeartsRise />
      <MeetingPill leftSeconds={left} />
    </div>,
    holder,
  );
};

interface ITripButtonsProps {
  trips: IMapTrip[];
  pace: IMeetPace;
  clockOffset: number;
  meeting: IMapState["meeting"];
  partnerName: string;
  colors: { mine: string; partner: string };
  /** 지도가 따라가는 수단 */
  followedId: string | undefined;
  onFocus: (trip: IMapTrip) => void;
  onFocusMeeting: (spot: TMapSpot) => void;
  /** 오른쪽 아래 버튼 줄이 차지하는 폭(rem). 알약이 여기까지 닿으면 글씨를 빼고 아이콘만 둔다 */
  rightInsetRem: number;
}

// 아이콘 선이 검정이라 어두운 테마에서도 보이게 밝은 바탕에 어두운 글씨로 쓴다.
const TRIP_PILL_CLASS =
  "absolute bottom-3 left-3 z-10 flex h-12 max-w-[calc(100vw-6rem)] items-center overflow-hidden rounded-full bg-[#fff6ec] text-[#2d2b28] shadow-[0_2px_8px_rgb(0_0_0/0.25)]";
const TRIP_PILL_BUTTON_CLASS = "flex h-full min-w-0 items-center gap-1.5 text-left active:opacity-60";

const RING_RADIUS = 17;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/** 수단 아이콘을 둘러싼 테두리가 그 사람 색으로 차오르며 얼마나 왔는지 보여 주고, 가는 동안은 차오르는 끝에서 물결이 퍼진다 */
const ProgressRing = ({ progress, color, isMoving, children }: { progress: number; color: string; isMoving: boolean; children: ReactNode }) => {
  const ratio = Math.min(1, Math.max(0, progress));
  const filled = RING_LENGTH * ratio;
  const angle = ratio * 2 * Math.PI;
  return (
    <span className="relative flex size-10 shrink-0 items-center justify-center">
      <svg aria-hidden viewBox="0 0 40 40" className="absolute inset-0 size-10 -rotate-90 overflow-visible">
        <circle cx="20" cy="20" r={RING_RADIUS} fill="#fffdf8" stroke="#e8e1d6" strokeWidth="3" />
        <circle
          cx="20"
          cy="20"
          r={RING_RADIUS}
          fill="none"
          stroke={color}
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={RING_LENGTH}
          strokeDashoffset={RING_LENGTH - filled}
        />
        {/* 차오르는 끝에 사람 색 점을 두고 거기서 물결이 퍼진다. svg를 -90도 돌려 두어서 0도가 12시 방향이다. */}
        {isMoving && (
          <g transform={`translate(${20 + RING_RADIUS * Math.cos(angle)} ${20 + RING_RADIUS * Math.sin(angle)})`}>
            <circle r="3" fill={color} className="origin-center animate-[ring-tip_1.6s_ease-out_infinite] [transform-box:fill-box] motion-reduce:hidden" />
            <circle r="2.5" fill={color} stroke="#fff" strokeWidth="1" />
          </g>
        )}
      </svg>
      <span className="relative">{children}</span>
    </span>
  );
};

const TripPillText = ({ title, caption }: { title: string; caption: string }) => (
  <span className="min-w-0 leading-tight">
    <span className="block truncate text-[0.7rem] text-[#736f68]">{title}</span>
    <span className="block truncate text-[0.8rem] font-bold">{caption}</span>
  </span>
);

/**
 * 지도 왼쪽 아래 알약 하나에 가는 것마다 누가 보낸 무엇이 어디를 지나는지 구분선으로 나눠 보여 주고, 누르면 지도가 그것을 따라간다. 내 것이 왼쪽, 상대 것이 오른쪽이다.
 * 둘이 실 위에서 만나 머무는 동안은 한 칸으로 합친다
 */
/** followedId가 이 값이면 수단 대신 내 위치를 따라간다. 앱도 follow 동작에서 같은 값을 알아본다 */
const FOLLOW_ME = "me";
/** 지도가 이 각도(도) 안쪽으로만 돌아가 있으면 북쪽이 위라고 본다. 손으로 북쪽에 맞추면 조금씩 어긋난다 */
const NORTH_TOLERANCE = 1;

const TripButtons = ({ trips, pace, clockOffset, meeting, partnerName, colors, followedId, onFocus, onFocusMeeting, rightInsetRem }: ITripButtonsProps) => {
  const measureRef = useRef<HTMLDivElement>(null);
  const [hostWidth, setHostWidth] = useState(0);
  const [isCompact, setCompact] = useState(false);
  const [now, setNow] = useState(() => Date.now() + clockOffset);
  useEffect(() => {
    setNow(Date.now() + clockOffset);
    // 지역과 테두리는 천천히 바뀌어서 1초마다 다시 봐도 충분하다.
    const timer = window.setInterval(() => setNow(Date.now() + clockOffset), 1000);
    return () => clearInterval(timer);
  }, [clockOffset]);

  const items = [...trips]
    .sort((a, b) => Number(b.fromMe) - Number(a.fromMe))
    .flatMap(trip => {
      const traveler = travelerOf(trip);
      if (!traveler) return [];
      const Icon = TRAVELER_ICONS[traveler.id];
      const ratio = tripRatio(trip, pace, now, meeting);
      const isMoving = now < Date.parse(trip.arrivesAt) && !isTripPaused(trip, pace, now);
      const ring = (
        <ProgressRing progress={ratio} color={trip.fromMe ? colors.mine : colors.partner} isMoving={isMoving}>
          <Icon className="size-7" />
        </ProgressRing>
      );
      return [{ trip, traveler, ratio, ring }];
    });

  let renderPill = (compact: boolean) => (
    <>
      {items.map(({ trip, traveler, ratio, ring }, index) => {
        const title = `${trip.fromMe ? "내" : `${partnerName}님의`} ${traveler.name}`;
        const caption = now >= Date.parse(trip.arrivesAt) ? "도착했어요" : (regionAt(trip.regions, ratio) ?? "가는 중");
        const isFollowed = trip.id === followedId;
        return (
          <Fragment key={trip.id}>
            {index > 0 && <span aria-hidden className="h-7 w-px shrink-0 bg-[#e8e1d6]" />}
            <button
              type="button"
              aria-label={`${title} 따라가기, ${caption}`}
              aria-pressed={isFollowed}
              onClick={() => onFocus(trip)}
              className={cx(TRIP_PILL_BUTTON_CLASS, "rounded-full", compact ? "px-1" : "pr-3 pl-1")}
              // 알약 바탕이 늘 밝아서 사람 색 고리가 어두운 테마에서도 보인다.
              style={isFollowed ? { boxShadow: `inset 0 0 0 2.5px ${trip.fromMe ? colors.mine : colors.partner}` } : undefined}
            >
              {ring}
              {!compact && <TripPillText title={title} caption={caption} />}
            </button>
          </Fragment>
        );
      })}
    </>
  );

  const together = meeting && trips.length === 2 && trips.every(trip => meetsAt(trip, meeting) && isTripPaused(trip, pace, now)) ? meeting : undefined;
  const mine = trips.find(trip => trip.fromMe);
  if (together && mine) {
    // 서버는 만난 자리를 위도와 경도로 따로 나눠 적어서, 그대로 옮기면 먼 거리일수록 지도에 그은 실과 하트에서 비껴 난다.
    const meetRatio = ratioBetween(mine.from, mine.to, together.at);
    const place = regionAt(mine.regions, meetRatio);
    renderPill = compact => (
      <button
        type="button"
        aria-label={`${partnerName}님과 만난 곳 보기${place ? `, ${place}` : ""}`}
        onClick={() => onFocusMeeting({ from: mine.from, to: mine.to, ratio: meetRatio })}
        className={cx(TRIP_PILL_BUTTON_CLASS, compact ? "px-1" : "pr-3 pl-1")}
      >
        <span className="flex shrink-0">
          {items.map((item, index) => (
            <span key={item.trip.id} className={cx(index > 0 && "-ml-2.5")}>
              {item.ring}
            </span>
          ))}
        </span>
        {!compact && <TripPillText title={`${partnerName}님과 만나는 중`} caption={place ?? "실 위에서 만났어요"} />}
      </button>
    );
  }

  useEffect(() => {
    const host = measureRef.current?.offsetParent;
    if (!host) return;
    const observer = new ResizeObserver(() => setHostWidth(host.clientWidth));
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  // 지역 이름이 바뀌면 글씨 폭도 달라져서 그릴 때마다 다시 잰다. 같은 값이면 다시 그리지 않는다.
  useLayoutEffect(() => {
    const measure = measureRef.current;
    if (!measure || !hostWidth) return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    setCompact(measure.offsetLeft + measure.offsetWidth > hostWidth - rightInsetRem * rem);
  });

  return (
    <>
      <div data-map-block className={TRIP_PILL_CLASS}>
        {renderPill(isCompact)}
      </div>
      {/* 글씨까지 다 넣었을 때의 폭을 재는 보이지 않는 사본. 아이콘만 둔 동안에도 다시 넓혀도 되는지 알 수 있다. */}
      <div ref={measureRef} aria-hidden inert className={cx(TRIP_PILL_CLASS, "pointer-events-none invisible w-max max-w-none")}>
        {renderPill(false)}
      </div>
    </>
  );
};

interface ICompleted {
  traveler: ITraveler;
  distanceKm: number;
  reward: number;
  /** 거리가 아무리 짧아도 완주 보상이 없는 수단(로켓, 빛)인지 */
  isRewardless: boolean;
}

/** 내 것이 완주했을 때 띄우는 팝업. 연인 키우기의 레벨 보상 팝업과 같은 모양이다 */
const TripCompleted = ({ traveler, distanceKm, reward, isRewardless, onClose }: ICompleted & { onClose: () => void }) => {
  const Icon = TRAVELER_ICONS[traveler.id];
  let note = `${josa(traveler.name, "은", "는")} 완주 보상이 없어요`;
  if (reward > 0) note = `실타래 ${reward.toLocaleString("ko-KR")}개를 받았어요`;
  else if (!isRewardless) note = `${josa(traveler.name, "은", "는")} 오늘 이미 보상을 받았어요`;
  return (
    <Modal label="완주" onClose={onClose}>
      <div className="flex animate-[gift-open_320ms_ease-out] flex-col items-center pt-2 text-center">
        {/* 아이콘 선이 검정이라 어두운 테마에서도 보이게 밝은 바탕을 깐다. */}
        <span className="my-4 flex size-28 items-center justify-center rounded-full bg-[#fff6ec]">
          <Icon className="size-20" />
        </span>
        <p className="text-[1.05rem] font-bold">완주에 성공했어요!</p>
        <p className="mt-1.5 flex items-center justify-center gap-1.5 font-bold break-keep">
          {reward > 0 && <YarnIcon className="size-5 shrink-0" />}
          <span>{note}</span>
          {reward > 0 && <HeartIcon filled className="size-5 shrink-0 text-thread" />}
        </p>
        <p className="mt-1.5 text-[0.9rem] break-keep text-muted">
          {traveler.name} · {formatDistance(distanceKm)}, {formatTravelTime(travelSeconds(distanceKm, traveler.kmh))} 걸렸어요
        </p>
      </div>
      <div className="mt-6 flex justify-center">
        <Button variant="primary" onClick={onClose}>
          {reward > 0 ? "고마워요" : "확인"}
        </Button>
      </div>
    </Modal>
  );
};

interface ISwitching {
  current: ITraveler;
  /** 가던 것이 완주했으면 받았을 실타래 */
  reward: number;
  next: ITraveler;
}

/** 내 것이 가는 중에 다른 수단을 고르면 바꾸기 전에 묻는다. 바꾸면 가던 것은 사라지고 완주 보상도 없다 */
const SwitchTraveler = ({ current, reward, next, onConfirm, onClose }: ISwitching & { onConfirm: () => void; onClose: () => void }) => {
  const CurrentIcon = TRAVELER_ICONS[current.id];
  const NextIcon = TRAVELER_ICONS[next.id];
  const isSame = current.id === next.id;
  return (
    <Modal label="수단 바꾸기" onClose={onClose}>
      <div className="flex flex-col items-center pt-2 text-center">
        <span className="my-4 flex items-center gap-3">
          {/* 아이콘 선이 검정이라 어두운 테마에서도 보이게 밝은 바탕을 깐다. */}
          <span className="flex size-16 items-center justify-center rounded-full bg-[#fff6ec]">
            <CurrentIcon className="size-12" />
          </span>
          {!isSame && (
            <>
              <span className="text-muted">
                <ChevronIcon direction="right" />
              </span>
              <span className="flex size-16 items-center justify-center rounded-full bg-[#fff6ec]">
                <NextIcon className="size-12" />
              </span>
            </>
          )}
        </span>
        <p className="text-[1.05rem] font-bold break-keep">{josa(current.name, "이", "가")} 가는 중이에요</p>
        <p className="mt-1 break-keep">{isSame ? "처음부터 다시 보낼까요?" : `${josa(next.name, "으로", "로")} 바꿀까요?`}</p>
        <p className="mt-3 text-[0.85rem] break-keep text-thread">
          {reward > 0
            ? `바꾸면 가던 ${josa(current.name, "은", "는")} 사라지고 완주 보상 실타래 ${reward.toLocaleString("ko-KR")}개를 받을 수 없어요.`
            : `바꾸면 가던 ${josa(current.name, "은", "는")} 사라지고 완주 보상을 받을 수 없어요.`}
        </p>
      </div>
      <div className="mt-6 flex justify-center gap-2">
        <Button onClick={onClose}>그대로 두기</Button>
        <Button variant="primary" onClick={onConfirm}>
          {isSame ? "다시 보내기" : "바꾸기"}
        </Button>
      </div>
    </Modal>
  );
};

/** 두 사람이 등록한 위치를 카카오 지도에 프로필 사진으로 찍고, 꽂아 둔 깃발을 같이 보여 준다. 화면 전체를 쓰려고 하단 탭을 숨긴다 */
// 버튼 n개가 차지하는 폭에 왼쪽 알약과 띄울 0.5rem을 더한다. 오른쪽 아래 버튼은 한 칸(3.5rem)씩 비켜 선다.
const rightInsetRemOf = (count: number) => (count > 0 ? 0.75 + 3.5 * count : 0.75);

type TAddKind = "flag" | "food" | "bucket";

const ADD_CHOICES: { kind: TAddKind; label: string; Icon: TIcon }[] = [
  { kind: "flag", label: "깃발 꽂기", Icon: FlagIcon },
  { kind: "food", label: "먹도감에 담기", Icon: FoodBookIcon },
  { kind: "bucket", label: "버킷리스트에 담기", Icon: BucketIcon },
];

/** 오른쪽 아래 더하기 버튼. 누르면 위로 메뉴를 펼쳐 깃발 꽂기, 먹도감에 담기, 버킷리스트에 담기 중 하나를 고른다. 찾아가기 버튼이 있으면 그 왼쪽에 선다 */
const MapAddMenu = ({ isBesideTravel, isOpen, onOpen, onClose, onPick }: { isBesideTravel: boolean; isOpen: boolean; onOpen: () => void; onClose: () => void; onPick: (kind: TAddKind) => void }) => {
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, isOpen, onClose);
  return (
    <div ref={ref} data-map-block className={cx("absolute bottom-3 z-10 flex flex-col items-end gap-2", isBesideTravel ? "right-[4.25rem]" : "right-3")}>
      {isOpen && (
        <div role="menu" aria-label="지도에 더하기" className="flex flex-col gap-0.5 rounded-2xl bg-card p-1.5 text-ink shadow-[0_4px_16px_rgb(0_0_0/0.25)]">
          {ADD_CHOICES.map(({ kind, label, Icon }) => (
            <button
              key={kind}
              type="button"
              role="menuitem"
              onClick={() => onPick(kind)}
              className="flex items-center gap-2.5 rounded-xl py-1.5 pr-4 pl-1.5 text-left font-bold whitespace-nowrap active:bg-paper"
            >
              {/* 아이콘 선이 검정이라 어두운 테마의 카드 위에서도 보이게 밝은 바탕을 깐다. */}
              <span className="flex size-9 items-center justify-center rounded-full bg-[#fff6ec]">
                <Icon className="size-7" />
              </span>
              {label}
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        aria-label="지도에 더하기"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={isOpen ? onClose : onOpen}
        className="flex size-12 items-center justify-center rounded-full bg-[#fff6ec] shadow-[0_2px_8px_rgb(0_0_0/0.25)] active:opacity-60"
      >
        <AddBadgeIcon className={cx("size-10 transition-transform", isOpen && "rotate-45")} />
      </button>
    </div>
  );
};

// 앱 지도에는 깃발과 같은 통로로 보내서, 누른 것이 먹도감 음식인지 이 머리말로 가린다.
const FOOD_MARK = "food-";

/** focusFoodId를 주면 먹도감을, focusFlagId를 주면 깃발을 켜고 그 자리로 간다 */
export const MapPage = ({
  me,
  colors,
  focusFoodId,
  focusFlagId,
}: {
  me: IMe;
  colors: { mine: string; partner: string };
  focusFoodId?: string;
  focusFlagId?: string;
}) => {
  const people: { who: TWho; user: IUser; color: string; location?: ILocation | null }[] = [
    { who: "mine", user: me.user, color: colors.mine, location: me.location },
    ...(me.partner ? [{ who: "partner" as const, user: me.partner, color: colors.partner, location: me.partnerLocation }] : []),
  ];
  const pins = people.flatMap(({ location, ...person }): IPin[] =>
    typeof location?.lat === "number" && typeof location.lng === "number" ? [{ ...person, lat: location.lat, lng: location.lng }] : [],
  );

  usePageScrollLock();
  const containerRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const mapRef = useRef<IKakaoMap>(undefined);
  const [maps, setMaps] = useState<IKakaoMaps>();
  const [error, setError] = useState<string>();
  // 마커는 React로 그려서 카카오 오버레이가 들고 다닐 상자에 넣는다.
  const [holders] = useState(() => ({ mine: document.createElement("div"), partner: document.createElement("div") }));
  // 마커를 올릴 지도. 처음 만든 뒤에 이동 마커들이 그려지게 상태로도 둔다.
  const [map, setMap] = useState<IKakaoMap>();
  const fitRef = useRef<() => void>(undefined);
  // 왼쪽 아래 알약에서 고른 수단. 지도가 그것을 따라가고, 다시 누르거나 지도를 끌면 풀린다.
  const [followedId, setFollowedId] = useState<string>();
  const [isGuideOpen, setGuideOpen] = useState(false);
  const [isGuideHelpOpen, setGuideHelpOpen] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [completed, setCompleted] = useState<ICompleted>();
  const [switching, setSwitching] = useState<ISwitching>();
  const [layers, setLayers] = useMapLayers();
  // 깃발을 꽂을 때 마지막으로 고른 색. 꽂은 뒤 카드에서 바꾼 색은 상대 깃발에도 쓰여서 세지 않는다.
  const [plantColor, setPlantColor] = useFlagColor();
  const [isFlagDialogOpen, setFlagDialogOpen] = useState(false);
  const [isAddMenuOpen, setAddMenuOpen] = useState(false);
  // 이름을 띄운 깃발. 지도에서 깃발을 누르거나 팝업에서 고르면 바뀐다.
  const [selectedFlagId, setSelectedFlagId] = useState<string>();
  // 카드를 띄운 먹도감 음식. 깃발 카드와 같은 자리라 둘 중 하나만 고른다.
  const [selectedFoodId, setSelectedFoodId] = useState<string>();
  // 먹도감 고치기 창. undefined면 닫혀 있고, null이면 오른쪽 아래 버튼으로 새로 담고, id면 카드의 수정하기로 그 음식을 고친다.
  const [editingFoodId, setEditingFoodId] = useState<string | null>();
  const [isAddingBucket, setAddingBucket] = useState(false);
  const { position: myPosition, heading: myHeading, status: positionStatus, request: requestPosition } = useMyPosition();
  // 내 위치 버튼을 눌렀는데 아직 위치를 받기 전이면, 받는 대로 따라가기를 시작한다.
  const [isLocating, setLocating] = useState(false);
  // 위치 공유는 지도 화면에 있는 동안만 켜고, 다시 들어오면 꺼진 채로 시작해서 켤 때마다 묻는다.
  const [isSharing, setSharing] = useState(false);
  const [isAskingShare, setAskingShare] = useState(false);
  const shareFailedRef = useRef(false);
  useLiveShare(isSharing, myPosition, myHeading, error => {
    // 걷는 동안 실패가 이어져도 한 번만 알린다.
    if (shareFailedRef.current) return;
    shareFailedRef.current = true;
    toast(errorText(error), "error");
  });
  const queryClient = useQueryClient();
  const toast = useToast();
  const mapQuery = useMapState();
  const mapState = mapQuery.data;
  const clockOffset = mapState ? Date.parse(mapState.now) - mapQuery.dataUpdatedAt : 0;
  const trips = mapState?.trips ?? [];
  const flags = mapState?.flags ?? [];
  // 지도에 남길 깃발 표시와 먹도감 음식. 비었으면 모두 보여 준다.
  const [flagFilter, setFlagFilter] = useFlagFilter();
  const [foodFilter, setFoodFilter] = useFoodFilter();
  const visibleFlags = useMemo(() => flags.filter(flag => matchesFlagFilter(flag, flagFilter)), [flags, flagFilter]);
  const foodItems = useFoods().data?.items;
  const placedFoods = useMemo(() => foodItems?.filter(isPlacedFood) ?? [], [foodItems]);
  const visibleFoods = useMemo(() => placedFoods.filter(food => matchesFoodFilter(food, foodFilter)), [placedFoods, foodFilter]);
  const numberedFoods = useMemo(() => (foodItems ? numberFoods(foodItems) : []), [foodItems]);
  const editingFood = numberedFoods.find(food => food.id === editingFoodId);
  const pauseMs = (mapState?.meetPauseSeconds ?? 0) * 1000;
  const boostMs = (mapState?.meetBoostSeconds ?? 0) * 1000;
  const pace = useMemo(() => ({ pauseMs, boostMs }), [pauseMs, boostMs]);
  const partnerName = me.partner?.nickname ?? "상대";
  const yarn = useGifts().data?.points;
  // iOS 앱이 네이티브 지도를 그릴 수 있으면 카카오 JavaScript 지도를 받지 않는다. 앱에 물어보는 동안은 undefined다.
  const [isNative, setIsNative] = useState<boolean | undefined>(HAS_NATIVE_BRIDGE ? undefined : false);
  const [isNativeReady, setNativeReady] = useState(false);
  useEffect(() => {
    if (isNative === undefined) void supports("map").then(setIsNative);
  }, [isNative]);
  // 따라가기를 모르는 예전 앱은 고른 자리로 한 번만 옮긴다.
  const [canNativeFollow, setCanNativeFollow] = useState(false);
  useEffect(() => {
    if (isNative) void supports("mapFollow").then(setCanNativeFollow);
  }, [isNative]);
  // 카메라를 웹이 돌릴 수 있는 앱이면, 지도가 돌아가 있을 때 내 위치 버튼을 다시 누르면 따라가기를 멈추지 않고 북쪽으로 되돌린다.
  const [canNativeCamera, setCanNativeCamera] = useState(false);
  useEffect(() => {
    if (isNative) void supports("mapCamera").then(setCanNativeCamera);
  }, [isNative]);
  /** 앱이 마지막으로 알린 지도의 회전(도). 북쪽이 위면 0이다 */
  const mapRotation = useRef(0);

  const load = useCallback(() => {
    setError(undefined);
    loadKakaoMaps().then(setMaps, (reason: unknown) => setError(errorText(reason)));
  }, []);
  useEffect(() => {
    if (isNative === false) load();
  }, [isNative, load]);
  const isMapReady = isNative ? isNativeReady : maps !== undefined;
  const mine = pins.find(pin => pin.who === "mine");
  const partner = pins.find(pin => pin.who === "partner");
  const distanceKm = me.distanceKm ?? undefined;
  const hasThread = isMapReady && mine !== undefined && partner !== undefined && distanceKm !== undefined && distanceKm > 0;
  // 찾아갈 실이 없으면 스위치에서 찾아가기를 빼고, 그래서 아무것도 안 켜졌으면 깃발을 띄운다.
  const shownLayers: readonly TMapLayer[] = hasThread ? MAP_LAYERS : MAP_LAYERS.filter(layer => layer !== "travel");
  const effectiveOf = (wanted: TMapLayers): TMapLayers => {
    const next = { travel: hasThread && wanted.travel, flag: wanted.flag, food: wanted.food };
    return next.travel || next.flag || next.food ? next : { ...next, flag: true };
  };
  const shown = effectiveOf(layers);
  // hasThread를 앞에 둬야 TypeScript가 distanceKm를 좁혀 준다.
  const canTravel = hasThread && shown.travel;
  const showsFlags = shown.flag;
  const showsFoods = shown.food;
  // 찾아가기를 끄면 깃발과 먹도감만 보게 두 사람 사진과 실, 가는 수단을 지도에서 뺀다. 실이 없을 때는 내 사진은 둔다.
  const hidesPeople = hasThread && !canTravel;
  // 내 위치와 위치 공유는 깃발이나 먹도감 장소를 찾아갈 때 쓰는 것이라 찾아가기만 볼 때는 뺀다.
  const usesMyPosition = showsFlags || showsFoods;
  const pet = usePet().data;
  // 내 위치를 잡고 있으면 실제 자리는 위치 점이 보여 주니, 등록한 위치는 사진 대신 연인 키우기 캐릭터로 그려 둘을 가린다.
  // 상대가 내 캐릭터를 꾸며 주므로 내 캐릭터는 pet.mine에, 상대 캐릭터는 pet 자체에 있다. 성별을 고르기 전이면 아직 없어서 사진으로 둔다.
  const characterOf = (who: TWho) => {
    const owner = who === "mine" ? pet?.mine : pet;
    return owner?.gender ? withGender(sanitizeCharacter(owner.character), owner.gender) : undefined;
  };
  const showsCharacters = usesMyPosition && myPosition !== undefined;
  const lookedPins: IPin[] = showsCharacters ? pins.map(pin => ({ ...pin, character: characterOf(pin.who) })) : pins;
  const pinLookKey = lookedPins.map(pin => (pin.character ? "character" : "photo")).join(",");
  // 두 사람을 화면에 맞춘 좌표. 모드만 바꿨을 때는 보던 화면을 그대로 둔다.
  const fittedSpots = useRef("");

  // 상대가 위치를 바꿔서 좌표가 달라졌을 때만 마커를 다시 찍고 화면을 맞춘다.
  const spots = pins.map(pin => `${pin.who}:${pin.lat},${pin.lng}`).join("|");
  useEffect(() => {
    const container = containerRef.current;
    const [first, second] = pins;
    if (!maps || !container || !first) return;
    const points = pins.map(pin => new maps.LatLng(pin.lat, pin.lng));
    const map = (mapRef.current ??= new maps.Map(container, { center: points[0]!, level: CLOSEST_LEVEL }));
    setMap(map);
    if (hidesPeople) return;
    const shouldFit = fittedSpots.current !== spots;
    fittedSpots.current = spots;
    const isApart = second !== undefined && (first.lat !== second.lat || first.lng !== second.lng);
    // 좌표가 같으면 사진이 겹쳐서 좌우로 나란히 둔다.
    const isStacked = second !== undefined && !isApart;
    // 두 사람 사진은 깃발과 먹도감(0~1)보다 위에 그린다. 가는 수단(3)과 만남 표시(4)는 눌러야 해서 사진보다 위에 둔다.
    const shapes: IKakaoShape[] = pins.map(
      (pin, index) =>
        new maps.CustomOverlay({ map, position: points[index]!, content: holders[pin.who], xAnchor: isStacked ? 1 - index : 0.5, yAnchor: 0.5, zIndex: 2, clickable: true }),
    );
    if (isApart) {
      shapes.push(new maps.Polyline({ map, path: points, strokeWeight: 3, strokeColor: threadColor(), strokeOpacity: 0.9, strokeStyle: "solid" }));
      const fit = () => fitSpots(maps, map, pins, fitTop());
      if (shouldFit) fit();
      fitRef.current = fit;
    } else {
      fitRef.current = undefined;
      if (shouldFit) {
        map.setLevel(CLOSEST_LEVEL);
        map.setCenter(points[0]!);
      }
    }
    return () => shapes.forEach(shape => shape.setMap(null));
    // pins는 그릴 때마다 새 배열이라 좌표를 이어 붙인 spots로 바뀐 때를 가린다. 사진과 캐릭터는 크기가 달라서 바뀌면 오버레이를 다시 단다.
  }, [maps, spots, holders, hidesPeople, pinLookKey]);

  // 글꼴이 늦게 들어오면 아래 칸 높이가 바뀌면서 지도 칸도 달라져서, 그때 타일을 다시 채운다.
  useEffect(() => {
    const container = containerRef.current;
    if (!maps || !container) return;
    const observer = new ResizeObserver(() => mapRef.current?.relayout());
    observer.observe(container);
    return () => observer.disconnect();
  }, [maps]);


  // 상대가 보낸 것을 이 화면에서 봤으면 이것저것 탭의 빨간 점을 끈다.
  const partnerTripId = trips.find(trip => !trip.fromMe)?.id;
  useEffect(() => {
    if (partnerTripId) markTripSeen(me.user.id, partnerTripId);
  }, [me.user.id, partnerTripId]);

  // 이 화면을 보는 동안 두 사람이 보낸 것이 만나면 바로 알린다. 화면 밖에서는 서버가 푸시로 알린다.
  const meeting = mapState?.meeting;
  useEffect(() => {
    if (!meeting) return;
    const wait = Date.parse(meeting.metAt) - (Date.now() + clockOffset);
    if (wait < 0 || wait > 2 ** 31 - 1) return;
    const timer = window.setTimeout(() => toast("만났어요! 5분 동안 꽁냥대다 다시 출발해요"), wait);
    return () => clearTimeout(timer);
  }, [meeting, clockOffset, toast]);

  const saveMapState = (next: IMapState) => queryClient.setQueryData(queryKeys.map, next);

  const pick = (next: ITraveler) => {
    const moving = trips.find(trip => trip.fromMe && Date.parse(trip.arrivesAt) > Date.now() + clockOffset);
    const current = moving && travelerOf(moving);
    if (moving && current) setSwitching({ current, reward: moving.reward, next });
    else void send(next);
  };

  const send = async (traveler: ITraveler) => {
    setIsStarting(true);
    try {
      saveMapState(await startTrip(traveler.id));
      setGuideOpen(false);
      if (isNative) void nativeApp.map({ action: "fit", top: fitTop() });
      else fitRef.current?.();
    } catch (error) {
      toast(errorText(error), "error");
      void queryClient.invalidateQueries({ queryKey: queryKeys.map });
    } finally {
      setIsStarting(false);
    }
  };

  const claim = async (trip: IMapTrip) => {
    const traveler = travelerOf(trip);
    try {
      const result = await claimTrip(trip.id);
      saveMapState(result.map);
      queryClient.setQueryData<IGifts>(queryKeys.gifts, previous => (previous ? { ...previous, points: result.points } : previous));
      if (!traveler) return;
      haptic("success");
      const isRewardless = mapState?.rewards.find(reward => reward.traveler === trip.traveler)?.points === 0;
      setCompleted({ traveler, distanceKm: trip.distanceKm, reward: result.reward, isRewardless });
    } catch (error) {
      toast(errorText(error), "error");
      void queryClient.invalidateQueries({ queryKey: queryKeys.map });
    }
  };

  const plant = async (flag: TPlantFlag) => {
    const next = await plantFlag(flag);
    setPlantColor(flag.color);
    saveMapState(next);
    setFlagDialogOpen(false);
    // 꽂은 순서로 와서 마지막 내 것이 방금 꽂은 깃발이다.
    const planted = next.flags?.findLast(candidate => candidate.mine);
    if (planted) showFlag(planted);
    toast("깃발을 꽂았어요");
  };

  /** 지도에서 담은 버킷리스트에 위치를 붙였으면 그 자리에 꽂힌 깃발로 간다 */
  const showBucketFlag = async (saved: IBucketItem) => {
    const flagId = saved.place?.flagId;
    if (!flagId) return;
    await queryClient.invalidateQueries({ queryKey: queryKeys.map });
    const planted = queryClient.getQueryData<IMapState>(queryKeys.map)?.flags?.find(candidate => candidate.id === flagId);
    if (planted) showFlag(planted);
  };

  const partnerLive = mapState?.partnerLive ?? undefined;
  const toggleShare = () => {
    if (!isSharing) {
      setAskingShare(true);
      return;
    }
    setSharing(false);
    toast("위치 공유를 멈췄어요");
  };

  const togglePick = <T extends string>(previous: T[], id: T) => (previous.includes(id) ? previous.filter(other => other !== id) : [...previous, id]);
  const layerFilters: Partial<Record<TMapLayer, ILayerFilter>> = {
    ...(flags.length > 0 && {
      flag: {
        options: FLAG_MARKS.map(mark => ({ id: mark, Icon: FLAG_MARK_ICONS[mark], label: FLAG_MARK_LABELS[mark], count: flags.filter(flag => flag.marks?.includes(mark)).length })),
        picked: flagFilter,
        onToggle: id => setFlagFilter(previous => togglePick(previous, id as TFlagMark)),
        onClear: () => setFlagFilter([]),
      },
    }),
    ...(placedFoods.length > 0 && {
      food: {
        options: FOOD_EATEN_FILTERS.map(id => ({ id, Icon: FOOD_EATEN_ICONS[id], label: FOOD_EATEN_LABELS[id], count: placedFoods.filter(food => matchesFoodFilter(food, [id])).length })),
        picked: foodFilter,
        onToggle: id => setFoodFilter(previous => togglePick(previous, id as TFoodEatenFilter)),
        onClear: () => setFoodFilter([]),
      },
    }),
  };

  /** 스위치의 아이콘을 켜고 끈다. 모두 끄면 지도에 볼 것이 없어서 마지막 하나는 끄지 않는다 */
  const toggleLayer = (layer: TMapLayer) => {
    const wanted = { ...layers, [layer]: !shown[layer] };
    const next = { travel: hasThread && wanted.travel, flag: wanted.flag, food: wanted.food };
    if (!next.travel && !next.flag && !next.food) {
      haptic("warning");
      return;
    }
    setLayers(wanted);
    if (!next.flag) {
      setSelectedFlagId(undefined);
      setFlagDialogOpen(false);
    }
    if (!next.food) setSelectedFoodId(undefined);
    if (!next.travel) setGuideOpen(false);
    // 위치 버튼이 사라지니 켜 둔 것도 같이 끈다. 안 끄면 다시 켜기 전까지 멈출 방법이 없다.
    if (!next.flag && !next.food) {
      if (followedId === FOLLOW_ME) setFollowedId(undefined);
      if (isSharing) {
        setSharing(false);
        toast("위치 공유를 멈췄어요");
      }
    }
  };

  const flagColor = (flag: IMapFlag) => flag.color || (flag.mine ? colors.mine : colors.partner);
  const selectedFlag = flags.find(flag => flag.id === selectedFlagId);

  const recolor = async (flag: IMapFlag, color: string) => {
    try {
      saveMapState(await setFlagColor(flag.id, color));
    } catch (error) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.map });
      throw error;
    }
  };

  const remark = async (flag: IMapFlag, marks: TFlagMark[]) => {
    try {
      saveMapState(await setFlagMarks(flag.id, marks));
    } catch (error) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.map });
      throw error;
    }
  };

  const rememo = async (flag: IMapFlag, memo: string) => {
    try {
      saveMapState(await setFlagMemo(flag.id, memo));
    } catch (error) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.map });
      throw error;
    }
  };

  const rename = async (flag: IMapFlag, name: string) => {
    try {
      saveMapState(await renameFlag(flag.id, name));
    } catch (error) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.map });
      throw error;
    }
  };

  const pullOut = async (flag: IMapFlag) => {
    try {
      saveMapState(await removeFlag(flag.id));
    } catch (error) {
      // 상대가 먼저 뽑았으면 목록을 새로 받아 그 깃발을 지운다.
      void queryClient.invalidateQueries({ queryKey: queryKeys.map });
      throw error;
    }
  };

  const focus = (spot: TMapSpot, { zoom }: { zoom: boolean }) => {
    setFollowedId(undefined);
    if (isNative) {
      void nativeApp.map({ action: "focus", at: spot, zoom });
      return;
    }
    const map = mapRef.current;
    if (!maps || !map) return;
    const point = "ratio" in spot ? threadOf(maps, spot.from, spot.to)(spot.ratio) : new maps.LatLng(spot.lat, spot.lng);
    if (zoom && map.getLevel() > FOCUS_LEVEL) map.setLevel(FOCUS_LEVEL, { anchor: point });
    map.panTo(point);
  };
  // 멀리 보고 있으면 FOCUS_LEVEL까지 확대하고, 이미 가까이 보고 있으면 축척을 그대로 둔다. 따라가는 수단은 보던 축척을 두고 옮기기만 한다.
  const moveTo = (spot: TMapSpot) => focus(spot, { zoom: false });
  const zoomTo = (spot: TMapSpot) => focus(spot, { zoom: true });
  const showFlag = (flag: IMapFlag) => {
    // 목록이나 알림에서 고른 깃발이 걸러져 있으면 거르기를 풀어서 지도에 보이게 한다.
    if (!matchesFlagFilter(flag, flagFilter)) setFlagFilter([]);
    setSelectedFoodId(undefined);
    setSelectedFlagId(flag.id);
    zoomTo(flag);
  };
  /** 장소가 있는 음식이면 먹도감을 켜고 그 자리로 확대해 가며 카드를 띄운다 */
  const showFood = (food: IFoodItem) => {
    if (!food.place) return;
    // 먹도감에서 고른 음식이 걸러져 있으면 거르기를 풀어서 지도에 보이게 한다.
    if (!matchesFoodFilter(food, foodFilter)) setFoodFilter([]);
    setLayers(previous => ({ ...previous, food: true }));
    setGuideOpen(false);
    setSelectedFlagId(undefined);
    setSelectedFoodId(food.id);
    zoomTo(food.place);
  };
  const selectedFood = showsFoods ? visibleFoods.find(food => food.id === selectedFoodId) : undefined;
  // 깃발과 먹도감을 둘 다 볼 때만 같은 자리의 둘을 겹쳐 그린다. 하나만 켜면 원래 자리에 그대로 둔다.
  const flagPairs = useMemo(() => (showsFlags && showsFoods ? pairFlagsWithFoods(visibleFlags, visibleFoods) : new Map<string, string>()), [showsFlags, showsFoods, visibleFlags, visibleFoods]);
  const pairedFoodIds = useMemo(() => new Set(flagPairs.values()), [flagPairs]);
  const flagNudge = (flag: IMapFlag) => (flagPairs.has(flag.id) ? FLAG_PAIR_NUDGE : undefined);
  const foodNudge = (food: TPlacedFood) => (pairedFoodIds.has(food.id) ? FOOD_PAIR_NUDGE : undefined);
  // 먹도감에서 "지도에서 보기"로 들어왔으면 지도와 음식 목록이 다 온 뒤에 한 번만 그 음식으로 간다.
  const focusedFoodRef = useRef(false);
  useEffect(() => {
    if (!focusFoodId || focusedFoodRef.current || !isMapReady) return;
    const food = placedFoods.find(candidate => candidate.id === focusFoodId);
    if (!food) return;
    focusedFoodRef.current = true;
    showFood(food);
    // showFood는 그릴 때마다 새로 만들어져서 지도 준비와 음식 목록이 바뀔 때만 본다.
  }, [focusFoodId, isMapReady, placedFoods]);
  // 깃발 알림을 눌러 들어왔으면 깃발을 켜고 그 깃발로 한 번만 간다. 그새 뽑힌 깃발이면 지도만 연다.
  const focusedFlagRef = useRef(false);
  useEffect(() => {
    if (!focusFlagId || focusedFlagRef.current || !isMapReady || !mapState) return;
    focusedFlagRef.current = true;
    const flag = flags.find(candidate => candidate.id === focusFlagId);
    if (!flag) return;
    setLayers(previous => ({ ...previous, flag: true }));
    setGuideOpen(false);
    showFlag(flag);
    // showFlag는 그릴 때마다 새로 만들어져서 지도 준비와 지도 데이터가 바뀔 때만 본다.
  }, [focusFlagId, isMapReady, mapState]);
  /** 지도의 먹도감 음식을 누르면 카드를 띄우며 그리로 옮기고, 이미 고른 것이면 닫는다 */
  const pressFood = (food: TPlacedFood) => {
    setAddMenuOpen(false);
    if (food.id === selectedFoodId) {
      setSelectedFoodId(undefined);
      return;
    }
    setGuideOpen(false);
    setSelectedFlagId(undefined);
    setSelectedFoodId(food.id);
    zoomTo(food.place);
  };
  /** 지도의 깃발을 누르면 이름과 색 고르기 카드를 띄우며 그리로 옮기고, 이미 고른 깃발이면 닫는다 */
  const pressFlag = (flag: IMapFlag) => {
    setAddMenuOpen(false);
    if (flag.id === selectedFlagId) {
      setSelectedFlagId(undefined);
      return;
    }
    // 찾아가기 카드와 같은 자리에 떠서 하나만 둔다.
    setGuideOpen(false);
    setSelectedFoodId(undefined);
    setSelectedFlagId(flag.id);
    zoomTo(flag);
  };
  /** 내 위치로 확대해 가고 위치가 바뀌는 대로 따라간다. 수단 따라가기와 같은 자리를 써서 둘 중 하나만 따라간다 */
  const followMe = (at: ILatLng) => {
    if (isNative && !canNativeFollow) zoomTo(at);
    else if (!isNative && maps && map) {
      const point = new maps.LatLng(at.lat, at.lng);
      if (map.getLevel() > FOCUS_LEVEL) map.setLevel(FOCUS_LEVEL, { anchor: point });
      map.panTo(point);
    }
    setFollowedId(FOLLOW_ME);
  };
  /** 한 번 누르면 내 위치를 따라가고, 따라가는 중에 누르면 돌려 둔 지도를 북쪽으로 되돌린다. 북쪽이 이미 위면 따라가기를 멈춘다 */
  const locate = () => {
    if (followed === FOLLOW_ME) {
      const isTurned = Math.min(mapRotation.current, 360 - mapRotation.current) > NORTH_TOLERANCE;
      if (canNativeCamera && isTurned) void nativeApp.map({ action: "camera", rotation: 0 });
      else setFollowedId(undefined);
      return;
    }
    if (myPosition) {
      followMe(myPosition);
      return;
    }
    setLocating(true);
    void requestPosition();
  };
  useEffect(() => {
    if (!isLocating) return;
    if (myPosition) {
      setLocating(false);
      followMe(myPosition);
    } else if (positionStatus === "denied") {
      setLocating(false);
      toast("위치 권한이 꺼져 있어요. 설정에서 위치를 허용해 주세요", "error", undefined, () => void nativeApp.openSettings("app"));
    } else if (positionStatus === "unsupported") {
      setLocating(false);
      toast("앱을 업데이트하면 내 위치를 볼 수 있어요", "error");
    }
    // followMe는 그릴 때마다 새로 만들어져서 위치와 권한이 바뀔 때만 본다.
  }, [isLocating, myPosition, positionStatus]);
  // 처음 화면은 나와 상대가 한 화면에 들어오게 맞춘다. 나는 GPS 위치를, 상대는 위치 공유 중인 실제 위치를 먼저 쓰고, 없으면 등록 위치를 쓴다.
  // 위치는 화면을 연 뒤에야 들어와서, 잠깐 안에 새로 들어오면 그 좌표로 한 번 더 맞춘다. 그 뒤에 들어오거나 지도를 끌었으면 보던 화면을 그대로 둔다.
  // 알림이나 먹도감에서 고른 곳으로 들어왔으면 맞추지 않는다.
  const startedAt = useRef<number>(undefined);
  const startSpots = [myPosition ?? pins.find(pin => pin.who === "mine"), partnerLive ?? pins.find(pin => pin.who === "partner")].flatMap(spot =>
    spot ? [{ lat: spot.lat, lng: spot.lng }] : [],
  );
  const startKey = `${myPosition ? "gps" : "pin"},${partnerLive ? "live" : "pin"},${startSpots.length}`;
  useEffect(() => {
    if (!isMapReady || focusFoodId || focusFlagId || startSpots.length === 0) return;
    if (startedAt.current === undefined) startedAt.current = Date.now();
    else if (Date.now() - startedAt.current > START_POSITION_WAIT) return;
    if (isNative) {
      void nativeApp.map({ action: "fit", top: fitTop(), points: startSpots });
      return;
    }
    const map = mapRef.current;
    if (maps && map) fitSpots(maps, map, startSpots, fitTop());
    // 좌표를 받는 곳이 바뀐 때만 본다. 위치가 조금씩 움직일 때마다 다시 맞추지 않는다.
  }, [isMapReady, startKey]);
  // 지도를 끌면 이후에 들어오는 위치로는 다시 맞추지 않는다.
  useEffect(() => {
    if (!maps || !map) return;
    const stop = () => (startedAt.current = 0);
    maps.event.addListener(map, "dragstart", stop);
    return () => maps.event.removeListener(map, "dragstart", stop);
  }, [maps, map]);
  const tripSpotNow = (trip: IMapTrip): TMapSpot =>({ from: trip.from, to: trip.to, ratio: tripRatio(trip, pace, Date.now() + clockOffset, mapState?.meeting ?? null) });
  const fitTop = () => (backRef.current?.getBoundingClientRect().bottom ?? 0) + EDGE;

  /** 처음 열었을 때처럼 두 사람이 다 보이게 줄인다 */
  const resetView = () => {
    if (isNative) {
      void nativeApp.map({ action: "fit", top: fitTop() });
      return;
    }
    if (fitRef.current) fitRef.current();
    else if (maps && map && pins[0]) {
      map.setLevel(CLOSEST_LEVEL);
      map.setCenter(new maps.LatLng(pins[0].lat, pins[0].lng));
    }
  };

  const toggleFollow = (trip: IMapTrip) => {
    if (trip.id === followedId) {
      setFollowedId(undefined);
      resetView();
      return;
    }
    if (isNative && !canNativeFollow) zoomTo(tripSpotNow(trip));
    // 웹 지도는 마커가 다음 프레임부터 지도 가운데를 맞추니 확대만 먼저 한다.
    else if (!isNative && map && map.getLevel() > FOCUS_LEVEL) map.setLevel(FOCUS_LEVEL);
    setFollowedId(trip.id);
  };

  // 도착한 것을 받아서 목록에서 빠지면 따라가기도 끝난다.
  const followed =
    followedId === FOLLOW_ME ? (myPosition ? FOLLOW_ME : undefined) : !hidesPeople && trips.some(trip => trip.id === followedId) ? followedId : undefined;
  // 웹 지도는 위치를 받을 때마다 가운데를 옮긴다. 네이티브 지도는 me 동작을 받을 때 앱이 옮긴다.
  useEffect(() => {
    if (isNative || followed !== FOLLOW_ME || !maps || !map || !myPosition) return;
    map.panTo(new maps.LatLng(myPosition.lat, myPosition.lng));
  }, [isNative, followed, maps, map, myPosition?.lat, myPosition?.lng]);
  useEffect(() => {
    if (isNative && canNativeFollow) void nativeApp.map({ action: "follow", id: followed ?? null });
  }, [isNative, canNativeFollow, followed]);

  // 지도를 직접 끌어서 다른 곳을 보면 따라가기를 멈춘다.
  useEffect(() => {
    if (!maps || !map) return;
    const stop = () => setFollowedId(undefined);
    maps.event.addListener(map, "dragstart", stop);
    return () => maps.event.removeListener(map, "dragstart", stop);
  }, [maps, map]);

  // 네이티브 지도에서 누른 마커. 핀이면 그 사람에게, 깃발이면 이름을 띄우고, 이동 수단이면 그 자리로 옮기고 내 것이 도착했으면 완주를 확인한다.
  const handleNativeTap = (id: string) => {
    const [kind, key] = id.split(":");
    const flagId = kind === "flag" ? key : kind === "pin" && key?.startsWith(LEGACY_FLAG_PIN) ? key.slice(LEGACY_FLAG_PIN.length) : undefined;
    if (flagId?.startsWith(FOOD_MARK)) {
      const food = placedFoods.find(candidate => candidate.id === flagId.slice(FOOD_MARK.length));
      if (food) pressFood(food);
      return;
    }
    if (flagId !== undefined) {
      const flag = flags.find(candidate => candidate.id === flagId);
      if (flag) pressFlag(flag);
      return;
    }
    if (kind === "pin") {
      const pin = pins.find(candidate => candidate.who === key);
      if (pin) zoomTo(pin);
      return;
    }
    const trip = trips.find(candidate => candidate.id === key);
    if (!trip) return;
    if (trip.fromMe && Date.now() + clockOffset >= Date.parse(trip.arrivesAt)) void claim(trip);
    else if (trip.id !== followed) moveTo(tripSpotNow(trip));
  };

  // 앱의 지도가 못 뜨면 카카오 JavaScript 지도로 다시 연다.
  const handleNativeError = useCallback(() => {
    setNativeReady(false);
    setIsNative(false);
  }, []);

  let notice: string | undefined;
  if (pins.length === 0) notice = "위치를 등록하면 지도에 보여요";
  else if (error) notice = error;
  else if (!isMapReady) notice = "지도를 불러오는 중이에요";

  const showsPositionButtons = isMapReady && !notice && usesMyPosition && !isAddMenuOpen && !isGuideOpen && !selectedFood && !(selectedFlag && showsFlags);
  return (
    <main className="mx-auto flex h-dvh max-w-3xl flex-col overflow-hidden">
      <div className={cx("relative min-h-0 flex-1", !isNative && "bg-line")}>
        {/* 카카오 지도가 안에서 쓰는 z-index가 뒤로 가기 버튼 위로 올라오지 않게 따로 쌓는다. */}
        {/* SDK가 이 요소의 position을 바꿔도 크기가 남게 absolute 대신 부모 크기를 그대로 받는다. */}
        <div ref={containerRef} className="isolate size-full" />
        {notice && (
          <div data-map-block className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-paper px-6 text-center text-[0.9rem] text-muted">
            <p className="break-keep">{notice}</p>
            {error && pins.length > 0 && (
              <Button variant="primary" onClick={load}>
                다시 시도
              </Button>
            )}
          </div>
        )}
        {isMapReady && !notice && <MapLayerToggle layers={shown} shown={shownLayers} filters={layerFilters} onToggle={toggleLayer} />}
        <DoodleButton
          ref={backRef}
          data-map-block
          data-map-logo
          label="나가기"
          onClick={goBack}
          className="absolute! top-[max(0.75rem,env(safe-area-inset-top))] left-3 z-10"
        >
          <DoorIcon className="size-8" />
        </DoodleButton>
        {canTravel && !notice && (
          <>
            {isGuideOpen && (
              <section
                data-map-block
                id="travel-guide"
                className="absolute right-3 bottom-[4.25rem] z-10 w-[min(19rem,calc(100%-1.5rem))] rounded-2xl bg-card p-3 text-ink shadow-[0_4px_16px_rgb(0_0_0/0.25)]"
              >
                <div className="flex items-center gap-1 pl-1">
                  <p className="min-w-0 flex-1 font-bold">상대방 찾아가기</p>
                  {yarn !== undefined && (
                    <p aria-label={`내 실타래 ${yarn.toLocaleString("ko-KR")}개`} className="flex shrink-0 items-center gap-1 text-[0.9rem] font-bold tabular-nums">
                      <YarnIcon className="size-[18px]" />
                      {yarn.toLocaleString("ko-KR")}
                    </p>
                  )}
                  <button
                    type="button"
                    aria-label="이동 수단 설명"
                    onClick={() => setGuideHelpOpen(true)}
                    className="-my-1 shrink-0 rounded-full p-1 text-muted hover:text-ink active:opacity-60"
                  >
                    <HelpCircleIcon />
                  </button>
                </div>
                <TravelerList distanceKm={distanceKm} rewards={mapState?.rewards} isDisabled={isStarting} onPick={pick} />
              </section>
            )}
            {isGuideHelpOpen && (
              <Modal label="이동 수단 설명" title="이동 수단 설명" onClose={() => setGuideHelpOpen(false)}>
                <p className="text-[0.95rem] break-keep text-muted">
                  직선으로 {formatDistance(distanceKm)}, 쉬지 않고 간다면 걸리는 시간이에요. 누르면 출발하고 {partnerName}님 화면에도 보여요. 서로 보낸 것이 실 위에서
                  만나면 실타래 {mapState?.meetPoints ?? 20}개를 받아요{mapState?.meetRewardsPerDay ? `(하루 ${mapState.meetRewardsPerDay}번까지)` : ""}.
                </p>
              </Modal>
            )}
            <button
              data-map-block
              type="button"
              aria-label="상대방 찾아가기"
              aria-expanded={isGuideOpen}
              aria-controls="travel-guide"
              onClick={() => {
                setSelectedFlagId(undefined);
                setSelectedFoodId(undefined);
                setAddMenuOpen(false);
                setGuideOpen(open => !open);
              }}
              // 오른쪽 위 지도 버튼의 찾아가기와 같은 운동화를 쓰고, 다른 지도 버튼처럼 밝은 바탕을 깐다.
              className="absolute right-3 bottom-3 z-10 flex size-12 items-center justify-center rounded-full bg-[#fff6ec] shadow-[0_2px_8px_rgb(0_0_0/0.25)] active:opacity-60"
            >
              <SneakerIcon className="size-9" />
            </button>
          </>
        )}
        {(showsFlags || showsFoods) && isMapReady && !notice && (
          <MapAddMenu
            isBesideTravel={canTravel}
            isOpen={isAddMenuOpen}
            onOpen={() => {
              setGuideOpen(false);
              setSelectedFlagId(undefined);
              setSelectedFoodId(undefined);
              setAddMenuOpen(true);
            }}
            onClose={() => setAddMenuOpen(false)}
            onPick={kind => {
              setAddMenuOpen(false);
              // 꺼 둔 쪽을 골랐으면 더한 것이 지도에 보이게 켠다. 버킷리스트에 붙인 위치는 깃발로 꽂힌다.
              setLayers(previous => ({ ...previous, [kind === "food" ? "food" : "flag"]: true }));
              if (kind === "flag") {
                setFlagDialogOpen(true);
                return;
              }
              if (kind === "bucket") {
                setAddingBucket(true);
                return;
              }
              setSelectedFoodId(undefined);
              setEditingFoodId(null);
            }}
          />
        )}
        {/* 오른쪽 아래 버튼 위에 세로로 쌓는다. 카드나 더하기 메뉴가 같은 자리에 뜨면 그동안 감춘다. */}
        {showsPositionButtons && (
          <button
            data-map-block
            type="button"
            aria-label="내 위치 따라가기"
            aria-pressed={followed === FOLLOW_ME}
            aria-busy={isLocating}
            onClick={locate}
            className={cx(
              "absolute right-4 bottom-[4.25rem] z-10 flex size-10 items-center justify-center rounded-full bg-[#fff6ec] shadow-[0_2px_8px_rgb(0_0_0/0.25)] active:opacity-60",
              followed === FOLLOW_ME && "ring-[2.5px] ring-[#3b82f6]",
            )}
          >
            <LocateIcon className={cx("size-7", isLocating && "animate-pulse")} />
          </button>
        )}
        {showsPositionButtons && myPosition && me.partner && (
          <button
            data-map-block
            type="button"
            aria-label={isSharing ? "위치 공유 멈추기" : "상대에게 내 위치 보여 주기"}
            aria-pressed={isSharing}
            onClick={toggleShare}
            className={cx(
              "absolute right-4 bottom-[7.25rem] z-10 flex size-10 items-center justify-center rounded-full bg-[#fff6ec] shadow-[0_2px_8px_rgb(0_0_0/0.25)] active:opacity-60",
              isSharing && "ring-[2.5px] ring-[#3b82f6]",
            )}
          >
            <EyeIcon isSlashed={!isSharing} className="size-7" />
          </button>
        )}
        {selectedFood && isMapReady && !notice && (
          <FoodPlaceCard food={selectedFood} today={me.today} onEdit={food => setEditingFoodId(food.id)} onClose={() => setSelectedFoodId(undefined)} />
        )}
        {selectedFlag && showsFlags && isMapReady && !notice && (
          <FlagCard
            // 다른 깃발을 고르면 고치던 이름을 버리고 새로 띄운다.
            key={selectedFlag.id}
            flag={selectedFlag}
            color={flagColor(selectedFlag)}
            onColor={recolor}
            onRename={rename}
            onMemo={rememo}
            onMarks={remark}
            onRemove={pullOut}
            onClose={() => setSelectedFlagId(undefined)}
          />
        )}
        {isMapReady && !notice && !hidesPeople && trips.length > 0 && (
          <TripButtons
            trips={trips}
            pace={pace}
            clockOffset={clockOffset}
            meeting={mapState?.meeting ?? null}
            partnerName={partnerName}
            colors={colors}
            followedId={followed}
            onFocus={toggleFollow}
            onFocusMeeting={zoomTo}
            rightInsetRem={rightInsetRemOf((canTravel ? 1 : 0) + (showsFlags || showsFoods ? 1 : 0))}
          />
        )}
      </div>
      {/* 지도를 넓게 보이게 나, 운명의 실 거리, 상대를 한 줄에 둔다. */}
      <section className="flex shrink-0 items-center gap-1 border-t border-line bg-paper px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))]">
        {people.map(({ who, user, color, location }) => {
          const pin = pins.find(p => p.who === who);
          const isMine = who === "mine";
          // 상대가 위치를 공유하는 동안은 등록한 곳 대신 지금 있는 곳으로 간다.
          const live = isMine ? undefined : partnerLive;
          return (
            <button
              key={who}
              type="button"
              disabled={!(live ?? pin) || !isMapReady}
              onClick={() => {
                const spot = live ?? pin;
                if (spot) zoomTo(spot);
              }}
              className={cx(
                "flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1.5 py-1 enabled:active:bg-line disabled:cursor-default",
                isMine ? "text-left" : "order-2 flex-row-reverse text-right",
              )}
            >
              <Avatar user={user} color={color} size={28} />
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-[0.75rem] font-bold">{isMine ? "나" : user.nickname}</span>
                {live ? (
                  <span className="block truncate text-[0.8rem] font-bold text-[#3b82f6]">지금 위치 보는 중</span>
                ) : (
                  <span className={cx("block truncate text-[0.8rem]", !location && "text-muted")}>{location?.label ?? "아직 등록 전이에요"}</span>
                )}
              </span>
            </button>
          );
        })}
        {me.distanceKm != null && (
          <p className="order-1 shrink-0 px-1 text-center leading-tight">
            <span className="block text-[0.7rem] text-muted">운명의 실</span>
            <span className="block text-[0.9rem] font-bold text-thread">{formatDistance(me.distanceKm)}</span>
          </p>
        )}
      </section>
      {lookedPins.map(pin => createPortal(<Pin pin={pin} onFocus={zoomTo} />, holders[pin.who], pin.who))}
      {maps &&
        map &&
        !notice &&
        !hidesPeople &&
        trips.map(trip => (
          <TripMarker
            key={trip.id}
            maps={maps}
            map={map}
            trip={trip}
            other={trips.find(t => t.fromMe !== trip.fromMe)}
            clockOffset={clockOffset}
            pace={pace}
            meeting={mapState?.meeting ?? null}
            color={trip.fromMe ? colors.mine : colors.partner}
            isFollowed={trip.id === followed}
            onClaim={claim}
            onFocus={spot => trip.id !== followed && moveTo(spot)}
          />
        ))}
      {maps &&
        map &&
        !notice &&
        showsFlags &&
        visibleFlags.map(flag => (
          <FlagMarker
            key={flag.id}
            maps={maps}
            map={map}
            flag={flag}
            color={flagColor(flag)}
            isSelected={flag.id === selectedFlagId}
            nudge={flagNudge(flag)}
            onPress={pressFlag}
          />
        ))}
      {maps &&
        map &&
        !notice &&
        showsFoods &&
        visibleFoods.map(food => (
          <FoodMarker key={food.id} maps={maps} map={map} food={food} isSelected={food.id === selectedFoodId} nudge={foodNudge(food)} onPress={pressFood} />
        ))}
      {maps && map && !notice && usesMyPosition && myPosition && <MyLocationMarker maps={maps} map={map} at={myPosition} heading={myHeading} />}
      {maps && map && !notice && partnerLive && (
        <MyLocationMarker maps={maps} map={map} at={partnerLive} heading={partnerLive.heading ?? undefined} color={colors.partner} />
      )}
      {maps && map && !notice && !hidesPeople && mapState?.meeting && pauseMs > 0 && (
        <MeetingHearts maps={maps} map={map} metAt={mapState.meeting.metAt} at={meetingSpot(maps, trips, mapState.meeting)} pauseMs={pauseMs} clockOffset={clockOffset} />
      )}
      {isNative && pins.length > 0 && (
        <NativeMapLayer
          containerRef={containerRef}
          pins={hidesPeople ? [] : lookedPins}
          flags={[
            ...(showsFlags ? visibleFlags : []).map(flag => ({
              id: flag.id,
              lat: flag.lat,
              lng: flag.lng,
              name: flag.name,
              color: flagColor(flag),
              marks: flag.marks,
              hasBucket: Boolean(flag.bucket),
              isSelected: flag.id === selectedFlagId,
              nudge: flagNudge(flag),
            })),
            ...(showsFoods ? visibleFoods : []).map(food => ({
              id: FOOD_MARK + food.id,
              lat: food.place.lat,
              lng: food.place.lng,
              name: food.name,
              color: "",
              isSelected: food.id === selectedFoodId,
              food: { isEaten: food.eatenOn !== null },
              nudge: foodNudge(food),
            })),
          ]}
          me={usesMyPosition ? myPosition : undefined}
          heading={myHeading}
          partnerLive={partnerLive && { lat: partnerLive.lat, lng: partnerLive.lng, heading: partnerLive.heading ?? undefined, color: colors.partner }}
          trips={hidesPeople ? [] : trips}
          pace={pace}
          clockOffset={clockOffset}
          meeting={hidesPeople ? null : (mapState?.meeting ?? null)}
          colors={colors}
          isBlocked={Boolean(completed ?? switching) || isGuideHelpOpen}
          fitTop={fitTop}
          onReady={() => setNativeReady(true)}
          onError={handleNativeError}
          onTap={handleNativeTap}
          onUnfollow={() => setFollowedId(undefined)}
          onCamera={camera => {
            mapRotation.current = camera.rotation;
          }}
        />
      )}
      {(editingFood || editingFoodId === null) && (
        <FoodEditor
          // 비슷한 음식을 눌러 다른 음식으로 넘어가면 적던 내용을 버리고 새로 연다.
          key={editingFood?.id ?? "new"}
          item={editingFood ?? null}
          items={numberedFoods}
          today={me.today}
          onOpen={food => setEditingFoodId(food.id)}
          onClose={() => setEditingFoodId(undefined)}
          onShowPlace={showFood}
          // 지도에서 담거나 고친 음식은 저장하면 그 장소로 옮겨 카드를 띄운다.
          onSaved={showFood}
        />
      )}
      {isAddingBucket && (
        <BucketEditor
          item={null}
          // 지도에서 담는 것은 갈 곳을 고르려는 것이라 가기를 켜 둔다.
          initialCategories={["go"]}
          onClose={() => setAddingBucket(false)}
          onSaved={saved => void showBucketFlag(saved)}
        />
      )}
      {isFlagDialogOpen && (
        <FlagDialog
          flags={flags}
          colorOf={flagColor}
          myColor={colors.mine}
          plantColor={plantColor}
          onPlant={plant}
          onRemove={pullOut}
          onShow={flag => {
            setFlagDialogOpen(false);
            showFlag(flag);
          }}
          onClose={() => setFlagDialogOpen(false)}
          near={myPosition}
          nearStatus={positionStatus}
          onAskNear={() => void requestPosition()}
        />
      )}
      {isAskingShare && (
        <ConfirmDialog
          title="상대방이 내 위치를 볼 수 있어요"
          description={`지도를 보는 동안 지금 있는 곳과 바라보는 방향이 ${partnerName}님 지도에 실시간으로 보여요. 눈 버튼을 다시 누르거나 지도를 나가면 멈춰요.`}
          confirmLabel="보여 주기"
          onConfirm={() => {
            shareFailedRef.current = false;
            setSharing(true);
            haptic("success");
          }}
          onClose={() => setAskingShare(false)}
        />
      )}
      {completed && <TripCompleted {...completed} onClose={() => setCompleted(undefined)} />}
      {switching && (
        <SwitchTraveler
          {...switching}
          onConfirm={() => {
            setSwitching(undefined);
            void send(switching.next);
          }}
          onClose={() => setSwitching(undefined)}
        />
      )}
    </main>
  );
};

const HelpCircleIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.6 9.4a2.4 2.4 0 1 1 3.3 2.2c-.6.3-.9.7-.9 1.3v.4M12 16.5v.1" />
  </svg>
);
