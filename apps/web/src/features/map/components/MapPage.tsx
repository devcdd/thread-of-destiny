import { useQueryClient } from "@tanstack/react-query";
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { addressAt, FLAG_MARKS, shownFlags, type TFlagMark, type IMapFlag, type IMapState, type IMapTrip, type TPlantFlag } from "@/features/map/api";
import { type IBucketItem } from "@/features/bucket/api";
import { type IFoodItem } from "@/features/foods/api";
import { type ILatLng, type ILocation, type IMe, type IPlace, type IUser } from "@/shared/api/types";
import { formatDistance } from "@/shared/lib/distance";
import { josa } from "@/shared/lib/josa";
import { departureText, formatSpeed, formatTravelTime, hiddenTravelOf, isTripPaused, labelAway, markTripSeen, meetsAt, ratioBetween, regionAt, rewardRuleText, TRAVELERS, travelSeconds, tripMovingMs, tripRatio, type IMeetPace, type ITraveler, type TTravelerId } from "@/features/map/travel";
import { loadKakaoMaps, type IKakaoLatLng, type IKakaoMap, type IKakaoMaps, type IKakaoShape } from "@/shared/lib/kakaoMap";
import { haptic } from "@/shared/lib/haptics";
import { nativeApp, supports } from "@/shared/lib/nativeApp";
import { usePageScrollLock } from "@/shared/lib/pageScrollLock";
import { hasPremiumLevel } from "@/shared/lib/premium";
import { queryKeys } from "@/shared/api/queryClient";
import { useFoods } from "@/features/foods/queries";
import { usePlays } from "@/features/plays/queries";
import { PLAY_SEEN_FILTERS, PLAY_SEEN_LABELS, matchesPlaySeenFilter, type TPlaySeenFilter } from "@/features/plays/plays";
import { type IPlayItem } from "@/features/plays/api";
import { PlayEditor } from "@/features/plays/components/PlayDex";
import { useSchedulePlaces } from "@/features/calendar/queries";
import { useGifts } from "@/features/gifts/queries";
import { useMapState, useMapWeather, weatherSpotKey } from "@/features/map/queries";
import { usePet } from "@/features/pet/queries";
import { useAskPartnerLocationMutation, useClaimTripMutation, useDeletePulledFlagMutation, usePlantFlagMutation, usePullPlaceMutation, useRenameFlagMutation, useReplantPlaceMutation, useSetFlagColorMutation, useSetFlagMarksMutation, useSetFlagMemoMutation, useStartTripMutation } from "@/features/map/mutations";
import { sanitizeCharacter, withGender } from "@/features/pet/components/Character";
import { BUST_VIEW } from "@/features/pet/crops";
import { usePortraitImage } from "@/features/pet/usePortraitImage";
import { MAP_HINTS, useClosedMapHints, useFlagFilter, useFoodFilter, useMapLayers, useMapPlayFilter, type TMapHint } from "@/shared/lib/settings";
import { clusterCenter, expansionLevel, LABEL_LEVEL, layoutPlaces, metersPerPixel, nativeLevelOfWeb, nudgeFromPeople, tailOf, webLevelOfNative, type IPlaceCluster, type IPlaceSpread } from "@/features/map/mapClusters";
import { flagColorRuleOf, flagColorsOf } from "@/features/map/flagColors";
import { autoVisitedBy, groupMapPlaces, groupPulledPlaces, isPlaceDone, isPlacedFood, isPlacedPlay, metersBetween, nearestPlace, placeAt, placedSchedulesOf, placeIdsOf, placeRatingOf, placeName, placeOf, plantedFlagOf, pulledSchedulesOf, shownMarksOf, toggledMarks, type IMapPlace, type TPlacedSchedule } from "@/features/map/mapPlaces";
import { HAS_NATIVE_BRIDGE } from "@/shared/lib/shell";
import { FLAG_MARK_ICONS, MeetingHeartsRise, MeetingPill, PIN_SIZE, PinFace, TripIcon, TripLabel } from "./mapMarkers";
import { travelerOf, tripFrame, tripLabel, type IPin, type TMapSpot, type TWho } from "@/features/map/mapTrip";
import { useMyPosition } from "@/features/map/myPosition";
import { useLiveShare } from "@/features/map/liveShare";
import { isLiveShareAllowed, rememberLiveShareAllowed } from "@/features/map/liveSharePermission";
import { drawThreadLine } from "@/features/map/threadLine";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { AUTO_VISITED_HINTS, FLAG_MARK_LABELS, FOOD_EATEN_ICONS, FOOD_EATEN_LABELS, MAP_LAYERS, MapLayerChips, matchesFlagFilter, PLAY_SEEN_ICONS, type ILayerFilter, MyLocationMarker, type TMapLayer, type TMapLayers } from "./MapFlags";
import { FLAG_MEMO_MAX, PLACE_CARD_MAX_REM, PlaceCard, PlaceDialog, PlaceMarker, pulledSpotOf, SpotMarker, TailMarker } from "./MapPlaces";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { MapHint } from "./MapHint";
import { MapSearch } from "./MapSearch";
import { BucketEditor } from "@/features/bucket/components/BucketEditor";
import { LocationSetting } from "@/features/account/components/LocationSetting";
import { FoodEditor } from "@/features/foods/components/FoodDex";
import { FOOD_EATEN_FILTERS, matchesFoodFilter, numberFoods, type TFoodEatenFilter } from "@/features/foods/foods";
import type { TEatenAt } from "@/features/foods/eatenDayRows";
import { LEGACY_FLAG_PIN, NativeMapLayer, RAISED_LAYER, SPOT_LAYER } from "./NativeMapLayer";
import { isScheduleOver } from "@/features/calendar/scheduleTime";
import { goBackOr } from "@/shared/ui/PageHeader";
import { useToast } from "@/shared/ui/Toast";
import { FlagColorSettings } from "./FlagColorSettings";
import { EyeIcon, FlagGearIcon, LocateIcon, SneakerIcon, TRAVELER_ICONS } from "./TravelIcons";
import { WeatherBadge } from "./WeatherBadge";
import { DoodleBlob, DoodleButton, DoorIcon } from "@/features/pet/components/PetIcons";
import { Avatar, Button, ChevronIcon, CloseIcon, cx, HeartIcon, Modal, TAP_AREA, TAP_AREA_Y, YarnIcon } from "@/shared/ui/ui";
import { errorText } from "@/shared/lib/errorText";
import { ApiError } from "@/shared/api/client";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import { useNow } from "@/shared/hooks/useNow";
import { dropQueryParam } from "@/app/router";

const goBack = goBackOr("/gifts");

// 두 사람이 아주 가까워도 동네가 보이게 이보다 더 확대해서 시작하지 않는다. 카카오 지도의 확대 단계 4는 축척 100m쯤이다.
const CLOSEST_LEVEL = 4;
// 아래 목록이나 왼쪽 아래의 가는 것 버튼을 누르면 이 단계(축척 50m쯤)로 확대해서 그 자리로 간다.
const FOCUS_LEVEL = 3;
// 마커를 누르거나 목록, 알림에서 그 자리로 갈 때는 둘레 동네가 보이게 이 단계(축척 500m쯤)까지만 확대한다.
const MARKER_LEVEL = 6;
// 따라가기와 위치 공유가 켜져 있을 때 블롭 안을 칠하는 색. 내 위치 점과 같은 파랑을 옅게 쓴다.
const PRESSED_FILL = "#dbe7fd";
// 앱 지도가 한 번 누른 것을 두 이벤트로 나눠 알릴 때 둘 사이로 보는 시간(ms)
const NATIVE_TAP_GAP = 80;
// 브라우저 지도에서 이만큼(ms) 손가락을 대고 있으면 길게 누른 것으로 본다. 그사이 이만큼(px) 넘게 움직이면 끄는 것이다.
const LONG_PRESS_MS = 500;
const LONG_PRESS_SLOP = 10;
// 주소가 없는 곳(바다, 산속)을 길게 눌렀을 때 붙이는 이름
const PRESSED_SPOT_LABEL = "지도에서 고른 곳";

// 길게 누른 화면 자리를 좌표로 바꿀 때만 써서, 공용 타입에 없는 Point와 coordsFromContainerPoint를 여기서 붙인다.
type TPointMaps = IKakaoMaps & { Point: new (x: number, y: number) => unknown };
type TPointProjection = { coordsFromContainerPoint: (point: unknown) => IKakaoLatLng };
/** 지도를 연 뒤 이 시간(ms) 안에 내 위치가 잡혀야 처음 화면을 내 위치로 옮긴다 */
const START_POSITION_WAIT = 3000;
// 두 사람 다 위치를 등록하지 않았고 기기 위치도 모를 때 처음 보여 줄 곳(서울시청)과 확대 단계(축척 2km쯤)
const DEFAULT_CENTER = { lat: 37.5665, lng: 126.978 };
const DEFAULT_LEVEL = 8;
// 두 사람을 화면에 맞출 때 프로필 사진이 가장자리에 잘리지 않게 두는 여백(px)
const EDGE = PIN_SIZE / 2 + 24;
// 찾아가기 버튼(bottom-2, 이름까지 3.5rem쯤)과 알약이 덮는 지도 아래 높이(px). 화면을 맞춘 뒤에 생기기도 해서 찾아가기를 쓰는 동안은 늘 비워 둔다.
const TRAVEL_BAR = 8 + 58;
/** 좌표들이 위 여백 top과 아래 여백 bottom 사이 칸에 다 들어오는 가장 큰 확대 단계로 맞춘다. 좌표가 한 곳이면 CLOSEST_LEVEL로 그 자리를 가운데에 둔다 */
const fitSpots = (maps: IKakaoMaps, map: IKakaoMap, spots: readonly ILatLng[], top: number, bottom = EDGE) => {
  const [first] = spots;
  if (!first) return;
  if (spots.every(spot => spot.lat === first.lat && spot.lng === first.lng)) {
    map.setLevel(CLOSEST_LEVEL);
    map.setCenter(new maps.LatLng(first.lat, first.lng));
    return;
  }
  const bounds = new maps.LatLngBounds();
  spots.forEach(spot => bounds.extend(new maps.LatLng(spot.lat, spot.lng)));
  map.setBounds(bounds, top, EDGE, bottom, EDGE);
  // 가운데를 붙잡고 줄여야 위쪽 여백 때문에 올려 둔 중심이 밀리지 않는다.
  if (map.getLevel() < CLOSEST_LEVEL) {
    const lats = spots.map(spot => spot.lat);
    const lngs = spots.map(spot => spot.lng);
    map.setLevel(CLOSEST_LEVEL, { anchor: new maps.LatLng((Math.min(...lats) + Math.max(...lats)) / 2, (Math.min(...lngs) + Math.max(...lngs)) / 2) });
  }
};
/** point를 화면 가운데로 옮긴다. level을 주면 그보다 멀리 보고 있을 때만 거기까지 확대하고, 더 가까이 보고 있으면 축척을 둔다 */
const zoomInTo = (map: IKakaoMap, point: IKakaoLatLng, level = map.getLevel()) => {
  const steps = map.getLevel() - level;
  // setLevel 뒤에 panTo를 부르면 확대가 뚝 끊긴 뒤에 옮겨 가서, 두 단계까지는 jump로 확대와 이동을 한 동작에 잇는다.
  // 그보다 멀면 늘린 타일이 심하게 뭉개져 보여서 확대는 바로 바꾸고 이동만 부드럽게 한다.
  if (steps > 0 && steps <= 2) {
    map.jump(point, level, { animate: true });
    return;
  }
  if (steps > 0) map.setLevel(level, { anchor: point });
  map.panTo(point);
};
/** 아래 정보 줄의 이름 옆 점. GPS로 지금 위치를 알고 있다는 표시라 옅은 테두리를 둘러 살아 있는 느낌을 준다 */
const LiveDot = ({ color, label }: { color: string; label: string }) => (
  <span role="img" aria-label={label} className="relative block size-3 shrink-0">
    <span className="absolute inset-0 rounded-full opacity-25" style={{ background: color }} />
    <span className="absolute inset-[3px] rounded-full" style={{ background: color }} />
  </span>
);

/** 아래 정보 줄의 이름 밑에서, 그 사람이 지금 위치를 보여 주고 있다고 알린다. 좁은 화면이나 큰 글자에서는 말줄임표로 잘리지 않게 앞말을 뺀다 */
const SharingLabel = ({ color }: { color: string }) => (
  <span className="block truncate text-[0.8rem] font-bold" style={{ color }}>
    <span className="@max-[4.4rem]:hidden">위치 </span>
    공유 중
  </span>
);

const LineHomeIcon = ({ className, label }: { className?: string; label: string }) => (
  <svg role="img" aria-label={label} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M4 11 12 4l8 7" />
    <path d="M6 10v9h12v-9" />
    <path d="M10 19v-5h4v5" />
  </svg>
);

const LineLocateIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" className={className} aria-hidden>
    <circle cx="12" cy="12" r="6" />
    <circle cx="12" cy="12" r="2" fill="currentColor" />
    <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />
  </svg>
);

const Pin = ({ pin, onFocus }: { pin: IPin; onFocus: (point: ILatLng) => void }) => (
  <button
    type="button"
    aria-label={pin.isHome ? `${pin.user.nickname}의 집으로 옮기기` : `${pin.user.nickname} 위치로 옮기기`}
    onClick={() => onFocus(pin)}
    className="block rounded-full active:opacity-60"
  >
    <PinFace pin={pin} />
  </button>
);

interface ITravelerListProps {
  distanceKm: number;
  /** 지금 가고 있는 내 수단 */
  moving: TTravelerId | undefined;
  rewards: IMapState["rewards"] | undefined;
  isDisabled: boolean;
  onPick: (traveler: ITraveler) => void;
}

/** 수단마다 걸리는 시간과 완주 보상을 보여 주는 목록. 한 줄이 3.25rem이라 아홉 줄까지 보이고 나머지는 안에서 넘긴다. 낮은 화면에서는 화면 높이의 55%까지만 쓴다 */
const TravelerList = ({ distanceKm, moving, rewards, isDisabled, onPick }: ITravelerListProps) => {
  const [isAtEnd, setAtEnd] = useState(false);
  const measure = useCallback((list: HTMLUListElement | null) => {
    if (list) setAtEnd(list.scrollTop + list.clientHeight >= list.scrollHeight - 4);
  }, []);
  return (
    <ul
      ref={measure}
      onScroll={event => measure(event.currentTarget)}
      // iOS는 넘길 때만 스크롤바를 보여 줘서, 아래에 더 있는 동안은 끝을 흐리게 해서 알린다. 스크롤바는 카드 여백에 놓는다.
      className={cx("mt-2 -mr-2 flex max-h-[min(29.25rem,55dvh)] min-h-0 flex-col overflow-y-auto overscroll-contain pr-2", !isAtEnd && "mask-b-from-[calc(100%-2.5rem)]")}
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
                {traveler.id === moving ? (
                  <span className="text-[0.75rem] font-bold">지금 가는 중</span>
                ) : (
                  reward && (
                    <span className="flex items-center gap-0.5 text-[0.75rem] text-muted tabular-nums">
                      {reward.points === 0 ? (
                        "보상 없음"
                      ) : reward.rewardedToday ? (
                        "오늘 받음"
                      ) : (
                        // 상점 가격도 같은 그림과 숫자라서, 드는 값이 아니라 받는 것임을 +로 알린다.
                        <>
                          <YarnIcon className="size-3.5" />+{reward.points.toLocaleString("ko-KR")}
                        </>
                      )}
                    </span>
                  )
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
  const regionsRef = useLatestRef(trip.regions);
  const otherRef = useLatestRef(other);
  const otherKey = other ? [other.id, other.startedAt, other.arrivesAt, ...(other.pauses ?? [])].join(",") : "";
  // 배열은 받을 때마다 새로 만들어져서, 내용이 같으면 마커를 다시 만들지 않게 글자로 비교한다.
  const pausesKey = (trip.pauses ?? []).join(",");
  const metAt = meeting?.metAt;
  const metLat = meeting?.at.lat;
  const metLng = meeting?.at.lng;
  const followedRef = useLatestRef(isFollowed);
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

  // 가는 중인 수단은 눌러도 아무 일이 없어서, 밑에 깔린 깃발이나 사람이 눌리게 상자째 손짓을 흘려보낸다. 따라가기는 왼쪽 아래 알약으로 한다.
  const isClaimable = arrived && trip.fromMe;
  useEffect(() => {
    holder.style.pointerEvents = isClaimable ? "" : "none";
  }, [holder, isClaimable]);

  const traveler = travelerOf(trip);
  if (!traveler) return null;
  const Icon = TRAVELER_ICONS[traveler.id];
  const parts = tripLabel(trip.fromMe, traveler.name, { ...shown, ratio: 0, until: 0 });
  const away = isOtherAhead === undefined ? undefined : labelAway(from, to, isOtherAhead ? 0 : 1, isOtherAhead ? 1 : 0);
  const body = (
    <>
      {/* 상자의 크기는 아이콘만으로 정해서, 아이콘 한가운데가 실 위의 좌표에 놓이게 한다. */}
      {/* 가는 동안의 이름표는 지도를 가려서, 왼쪽 아래 알약으로 따라갈 때만 단다. */}
      {!isPaused && (arrived || isFollowed) && <TripLabel parts={parts} color={color} away={away} isClaim={arrived && trip.fromMe} />}
      <TripIcon Icon={Icon} isFlipped={to.lng < from.lng} isPaused={isPaused} arrived={arrived} isBoosting={isBoosting} />
    </>
  );
  return createPortal(
    arrived && trip.fromMe ? (
      <button type="button" aria-label={`${traveler.name} 완주 확인`} onClick={() => onClaim(trip)} className="relative block active:opacity-60">
        {body}
      </button>
    ) : (
      <span className="relative block">{body}</span>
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
  /** 도착한 내 것을 눌렀다 */
  onClaim: (trip: IMapTrip) => void;
  onFocusMeeting: (spot: TMapSpot) => void;
  /** 알약이 비워 둘 오른쪽 폭(rem). 알약이 여기까지 닿으면 글씨를 빼고 아이콘만 둔다 */
  rightInsetRem: number;
}

// 아이콘 선이 검정이라 어두운 테마에서도 보이게 밝은 바탕에 어두운 글씨로 쓴다.
const TRIP_PILL_CLASS =
  "absolute bottom-3 left-3 z-10 flex h-10 items-center overflow-hidden rounded-full bg-[#fff6ec] text-[#2d2b28] shadow-[0_2px_8px_rgb(0_0_0/0.25)]";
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
const FOLLOW_PARTNER = "partner";
// 상대를 따라가는 동안 사람이 지도를 이만큼(px) 넘게 끌어 가운데가 상대에게서 벗어나면 따라가기를 멈춘다. 확대만 했을 때는 그대로 둔다.
const PARTNER_DRIFT_PX = 40;
/** 지도가 이 각도(도) 안쪽으로만 돌아가 있으면 북쪽이 위라고 본다. 손으로 북쪽에 맞추면 조금씩 어긋난다 */
const NORTH_TOLERANCE = 1;

const TripButtons = ({ trips, pace, clockOffset, meeting, partnerName, colors, followedId, onFocus, onClaim, onFocusMeeting, rightInsetRem }: ITripButtonsProps) => {
  const measureRef = useRef<HTMLDivElement>(null);
  const [hostWidth, setHostWidth] = useState(0);
  const [isCompact, setCompact] = useState(false);
  // 지역과 테두리는 천천히 바뀌어서 1초마다 다시 봐도 충분하다.
  const now = useNow(1000, clockOffset);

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
        const arrived = now >= Date.parse(trip.arrivesAt);
        // 도착한 내 것은 완주를 확인해야 새로 보낼 수 있어서, 따라가기 대신 바로 완주를 확인한다.
        const isClaim = arrived && trip.fromMe;
        const caption = isClaim ? "눌러서 완주 확인" : arrived ? "도착했어요" : (regionAt(trip.regions, ratio) ?? "가는 중");
        const isFollowed = trip.id === followedId;
        return (
          <Fragment key={trip.id}>
            {index > 0 && <span aria-hidden className="h-7 w-px shrink-0 bg-[#e8e1d6]" />}
            <button
              type="button"
              aria-label={isClaim ? `${title} 완주 확인` : `${title} 따라가기, ${caption}`}
              aria-pressed={isClaim ? undefined : isFollowed}
              onClick={() => (isClaim ? onClaim(trip) : onFocus(trip))}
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
      <div data-map-block data-map-bottom className={TRIP_PILL_CLASS}>
        {renderPill(isCompact)}
      </div>
      {/* 글씨까지 다 넣었을 때의 폭을 재는 보이지 않는 사본. 아이콘만 둔 동안에도 다시 넓혀도 되는지 알 수 있다. */}
      <div ref={measureRef} aria-hidden inert className={cx(TRIP_PILL_CLASS, "pointer-events-none invisible w-max")}>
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

/** 오른쪽 아래에서 찾아가기 창을 여는 버튼. 신발 그림만으로는 무엇인지 알 수 없어서 이름을 아래에 겹쳐 붙인다 */
const TravelButton = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <button type="button" data-map-block aria-haspopup="dialog" onClick={onPress} className="absolute right-2 bottom-2 z-10 flex flex-col items-center drop-shadow-sm active:scale-90">
    <span className="relative flex size-11 items-center justify-center">
      <DoodleBlob className="absolute inset-0 size-full" />
      <SneakerIcon className="relative size-7" />
    </span>
    {/* 바탕이 늘 흰색이라 어두운 테마에서도 글씨는 어둡게 쓴다. */}
    <span className="relative -mt-2 rounded-full border-[1.5px] border-[#2d2b28] bg-white px-1.5 text-[0.75rem] leading-[1.4] font-bold whitespace-nowrap text-[#2d2b28]">{label}</span>
  </button>
);

// 왼쪽 알약이 비워 둘 폭(rem). 버튼과 오른쪽 여백에 사이 0.5rem을 더한 값이고, 이름이 긴 버튼은 그만큼 더 비켜 선다.
const TRAVEL_BUTTON_INSET_REM = 4.5;
const COMING_BUTTON_INSET_REM = 6;

/** 누른 자리를 가리키는 값. 깃발을 꽂거나 뽑아 자리의 key가 바뀌어도 같은 자리를 찾게 깃발이나 음식, 놀도감 작품, 일정 장소의 id로 든다 */
type TPlacePick = { flagId: string } | { foodId: string } | { playId: string } | { schedulePlaceId: string };

const pickOf = ({ flag, foods: [food], plays: [play], schedules: [schedule] }: IMapPlace): TPlacePick | undefined => {
  if (flag) return { flagId: flag.id };
  if (food) return { foodId: food.id };
  if (play) return { playId: play.id };
  return schedule && { schedulePlaceId: schedule.placeId };
};

const pickKey = (pick: TPlacePick) => ("flagId" in pick ? pick.flagId : "foodId" in pick ? pick.foodId : "playId" in pick ? pick.playId : pick.schedulePlaceId);

const isPickOf = (place: IMapPlace, pick: TPlacePick) => {
  if ("flagId" in pick) return place.flag?.id === pick.flagId;
  if ("foodId" in pick) return place.foods.some(food => food.id === pick.foodId);
  if ("playId" in pick) return place.plays.some(play => play.id === pick.playId);
  return place.schedules.some(schedule => schedule.placeId === pick.schedulePlaceId);
};

/**
 * 두 사람이 등록한 위치를 카카오 지도에 프로필 사진으로 찍고, 꽂아 둔 깃발을 같이 보여 준다. 화면 전체를 쓰려고 하단 탭을 숨긴다.
 * focusFoodId를 주면 먹도감을, focusPlayId를 주면 놀도감을, focusFlagId를 주면 깃발을, focusSchedulePlaceId를 주면 일정을 켜고 그 자리로 간다
 */
export const MapPage = ({
  me,
  colors,
  focusFoodId,
  focusPlayId,
  focusFlagId,
  focusSchedulePlaceId,
  opensTravel = false,
  opensRegister = false,
}: {
  me: IMe;
  colors: { mine: string; partner: string };
  focusFoodId?: string;
  focusPlayId?: string;
  focusFlagId?: string;
  /** 일정 장소의 id. 일정 보기 창에서 장소를 눌러 들어온다 */
  focusSchedulePlaceId?: string;
  /** 찾아가기 알림을 눌러 들어왔다. 꺼 둔 운명의 실을 켜서 알림이 말한 수단이 보이게 한다 */
  opensTravel?: boolean;
  /** 위치를 등록해 달라는 알림을 눌러 들어왔다. 내 위치를 등록하는 창을 바로 연다 */
  opensRegister?: boolean;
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
  const backRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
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
  // 지도에서 바로 내 위치를 등록하는 창. 설정 화면의 내 위치 칸을 그대로 띄운다.
  const [isRegistering, setRegistering] = useState(false);
  // 안내 하나를 닫으면 이번에는 다른 안내도 띄우지 않는다. 닫은 안내는 다음에 지도를 열어도 나오지 않는다.
  const [isHintClosed, setHintClosed] = useState(false);
  const [closedHints, setClosedHints] = useClosedMapHints();
  const [isGuideHelpOpen, setGuideHelpOpen] = useState(false);
  const [completed, setCompleted] = useState<ICompleted>();
  const [switching, setSwitching] = useState<ISwitching>();
  const [layers, setLayers] = useMapLayers();
  useEffect(() => {
    if (!opensTravel) return;
    setLayers(previous => (previous.travel ? previous : { ...previous, travel: true }));
    // 지도를 보다가 알림을 눌렀으면 다른 곳을 보고 있을 수 있어서 두 사람 사이로 옮긴다. 막 열었으면 처음 화면 맞추기가 옮긴다.
    if (isMapReady) resetView();
    // 주소에 남겨 두면 다음 찾아가기 알림을 눌러도 주소가 그대로라 아무 일도 일어나지 않는다.
    dropQueryParam("travel");
  }, [opensTravel, setLayers]);
  useEffect(() => {
    if (!opensRegister) return;
    if (!me.location) setRegistering(true);
    dropQueryParam("register");
    // 알림을 누른 때만 본다. 등록한 뒤에 다시 열리지 않게 위치는 보지 않는다.
  }, [opensRegister]);
  const [isFlagColorsOpen, setFlagColorsOpen] = useState(false);
  const [isSearchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  // 검색에서 고르거나 지도를 길게 눌러 고른 곳. 고르면 그 자리에 무엇을 더할지 고르는 팝업을 띄운다.
  const [searchPicked, setSearchPicked] = useState<IPlace>();
  // 고른 곳에 꽂아 두는 임시 핀. 팝업을 닫아도 남아서 누르면 팝업을 다시 연다. place가 없으면 길게 누른 자리의 주소를 찾는 중이다.
  // 검색으로 고른 핀은 찾는 말을 지울 때, 길게 눌러 고른 핀은 팝업을 닫을 때 치운다. 그 자리에 무엇을 더해도 치운다.
  const [spot, setSpot] = useState<{ at: ILatLng; place?: IPlace; isPressed: boolean }>();
  // 이 폭부터는 깃발 카드를 찾아가기 알약 옆에 같이 둘 자리가 있다.
  const isWide = useMediaQuery("(min-width: 640px)");
  // 카드를 띄운 자리. 지도에서 깃발을 누르거나 팝업에서 고르면 바뀐다.
  const [picked, setPicked] = useState<TPlacePick>();
  // 먹도감 고치기 창. undefined면 닫혀 있고, 장소면 그 자리에 새로 추가하고, id면 카드에서 고른 음식을 고친다.
  // 깃발 자리에서 열었으면 place가 그 자리다. 비슷한 기존 음식으로 넘어가도 들고 가서 그 음식을 이 자리에 붙인다. eatenAt은 그때 같이 들고 가는 먹은 날이다.
  const [foodDraft, setFoodDraft] = useState<{ id: string; place?: IPlace; eatenAt?: TEatenAt } | { place: IPlace }>();
  // 놀도감 창. 장소면 그 자리에 새로 추가하고, id면 카드에서 고른 작품을 고친다.
  const [playDraft, setPlayDraft] = useState<{ id: string } | { place: IPlace }>();
  // 버킷리스트에 담을 자리. 고르면 그 장소를 채운 창을 띄운다.
  const [bucketPlace, setBucketPlace] = useState<{ place: IPlace; hasFood: boolean }>();
  const { position: myPosition, heading: myHeading, status: positionStatus, request: requestPosition } = useMyPosition();
  // 내 위치 버튼이나 눈 버튼을 눌렀는데 아직 위치를 받기 전이면, 받는 대로 따라가거나 위치를 보여 줄지 묻는다.
  const [locatingFor, setLocatingFor] = useState<"follow" | "share">();
  // 위치 공유는 지도 화면에 있는 동안만 켠다. 지도를 열 때마다 허용해 두었으면 열 때 바로 켜고, 아니면 켤 때마다 묻는다.
  const [isSharing, setSharing] = useState(false);
  // 권한이 꺼져 있거나 아직 위치를 못 잡았으면 켜 두었어도 상대에게 보이는 것이 없다.
  const isShowingMe = isSharing && myPosition !== undefined;
  const [shareStep, setShareStep] = useState<"confirm" | "scope">();
  const shareFailedRef = useRef(false);
  // 서버가 받은 마지막 공유 위치의 weatherSpotKey. 날씨는 위치가 서버에 올라간 뒤에 다시 받아야 등록 위치 날씨에 머물지 않는다.
  const [sharedSpotKey, setSharedSpotKey] = useState<string>();
  // 껐다 켜면 서버의 공유 위치가 지워졌다가 다시 올라가서, 새로 올라갈 때까지는 등록 위치로 본다.
  useEffect(() => setSharedSpotKey(undefined), [isSharing]);
  useLiveShare(
    isSharing,
    myPosition,
    myHeading,
    error => {
      if (error instanceof ApiError && error.status === 409) {
        setSharing(false);
        toast("다른 기기에서 위치 공유를 켜서 여기서는 멈췄어요");
        return;
      }
      // 걷는 동안 실패가 이어져도 한 번만 알린다.
      if (shareFailedRef.current) return;
      shareFailedRef.current = true;
      toast(errorText(error), "error");
    },
    at => setSharedSpotKey(weatherSpotKey(at)),
  );
  const queryClient = useQueryClient();
  const startTripMutation = useStartTripMutation();
  const claimTripMutation = useClaimTripMutation();
  const askLocationMutation = useAskPartnerLocationMutation();
  const plantFlagMutation = usePlantFlagMutation();
  const setFlagColorMutation = useSetFlagColorMutation();
  const setFlagMarksMutation = useSetFlagMarksMutation();
  const setFlagMemoMutation = useSetFlagMemoMutation();
  const renameFlagMutation = useRenameFlagMutation();
  const pullPlaceMutation = usePullPlaceMutation();
  const replantPlaceMutation = useReplantPlaceMutation();
  const deletePulledFlagMutation = useDeletePulledFlagMutation();
  const toast = useToast();
  const mapQuery = useMapState();
  const mapState = mapQuery.data;
  const clockOffset = mapState ? Date.parse(mapState.now) - mapQuery.dataUpdatedAt : 0;
  const trips = mapState?.trips ?? [];
  // 뽑아서 숨긴 깃발과 음식, 놀도감 작품, 일정은 지도에 띄우지 않는다. 검색이나 길게 누르기로 그 자리를 고르면 점선 깃발로만 보여 준다.
  const flags = useMemo(() => shownFlags(mapState?.flags), [mapState?.flags]);
  const flagsMax = mapState?.flagsMax ?? 0;
  const isFlagsFull = flagsMax > 0 && flags.length >= flagsMax;
  // 지도에 남길 깃발 표시와 먹도감 음식, 놀도감 작품. 비었으면 모두 보여 준다.
  const [flagFilter, setFlagFilter] = useFlagFilter();
  const [foodFilter, setFoodFilter] = useFoodFilter();
  const [playFilter, setPlayFilter] = useMapPlayFilter();
  const foodItems = useFoods().data?.items;
  const placedFoods = useMemo(() => foodItems?.filter(isPlacedFood).filter(food => !food.mapHidden) ?? [], [foodItems]);
  const playItems = usePlays().data?.items;
  const placedPlays = useMemo(() => playItems?.filter(isPlacedPlay).filter(play => !play.mapHidden) ?? [], [playItems]);
  const editingPlay = playDraft && "id" in playDraft ? playItems?.find(play => play.id === playDraft.id) : undefined;
  // 켜 둔 것과 거르기에 상관없이 먼저 묶어야, 감춘 깃발 자리에 깃발을 또 꽂지 않고 자리의 key도 그대로다.
  const scheduleItems = useSchedulePlaces(true).data;
  const placedSchedules = useMemo(() => (scheduleItems ? placedSchedulesOf(scheduleItems) : []), [scheduleItems]);
  const places = useMemo(() => groupMapPlaces(flags, placedFoods, placedSchedules, placedPlays), [flags, placedFoods, placedSchedules, placedPlays]);
  const pulledPlaces = useMemo(
    () =>
      groupPulledPlaces(
        places,
        mapState?.flags?.filter(flag => flag.hidden) ?? [],
        foodItems?.filter(isPlacedFood).filter(food => food.mapHidden) ?? [],
        scheduleItems ? pulledSchedulesOf(scheduleItems) : [],
        playItems?.filter(isPlacedPlay).filter(play => play.mapHidden) ?? [],
      ),
    [places, mapState?.flags, foodItems, scheduleItems, playItems],
  );
  const numberedFoods = useMemo(() => (foodItems ? numberFoods(foodItems) : []), [foodItems]);
  const editingFood = foodDraft && "id" in foodDraft ? numberedFoods.find(food => food.id === foodDraft.id) : undefined;
  const pauseMs = (mapState?.meetPauseSeconds ?? 0) * 1000;
  const boostMs = (mapState?.meetBoostSeconds ?? 0) * 1000;
  const pace = useMemo(() => ({ pauseMs, boostMs }), [pauseMs, boostMs]);
  const partnerName = me.partner?.nickname ?? "상대";
  const yarn = useGifts().data?.points;
  // 앱이 네이티브 지도를 그릴 수 있으면 카카오 JavaScript 지도를 받지 않는다. 앱에 물어보는 동안은 undefined다.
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
  // 내 위치를 따라갈 때 확대할 단계. 위치 버튼은 FOCUS_LEVEL, 지도의 내 위치를 누르면 MARKER_LEVEL이다.
  const followLevel = useRef(FOCUS_LEVEL);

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
  // 이을 실이 없으면 칩에서 운명의 실을 빼고, 그래서 아무것도 안 켜졌으면 깃발을 띄운다.
  const shownLayers: readonly TMapLayer[] = hasThread ? MAP_LAYERS : MAP_LAYERS.filter(layer => layer !== "travel");
  const effectiveOf = (wanted: TMapLayers): TMapLayers => {
    const next = { ...wanted, travel: hasThread && wanted.travel };
    return Object.values(next).some(Boolean) ? next : { ...next, flag: true };
  };
  const shown = effectiveOf(layers);
  // hasThread를 앞에 둬야 TypeScript가 distanceKm를 좁혀 준다.
  const canTravel = hasThread && shown.travel;
  const showsFlags = shown.flag;
  const showsFoods = shown.food;
  const showsPlays = shown.play;
  const showsSchedules = shown.schedule;
  // 운명의 실을 끄면 깃발과 먹도감을 보기 좋게 실과 가는 수단, 만남 표시를 지도에서 뺀다. 두 사람은 연인 키우기 캐릭터로 남긴다.
  const hidesTravel = hasThread && !canTravel;
  // 내 위치와 위치 공유는 깃발이나 먹도감 장소를 찾아갈 때 쓰는 것이라 운명의 실만 볼 때는 뺀다.
  const usesMyPosition = showsFlags || showsFoods || showsPlays || showsSchedules;
  const pet = usePet().data;
  // 내 위치를 잡고 있으면 실제 자리는 프로필 마커가 보여 주니, 등록한 위치는 그 사람 색 지붕의 집으로 그려 둘을 가린다.
  // 운명의 실을 끄면 두 사람을 연인 키우기 캐릭터로 그린다. 상대가 내 캐릭터를 꾸며 주므로 내 캐릭터는 pet.mine에, 상대 캐릭터는 pet 자체에 있다. 성별을 고르기 전이면 아직 없어서 사진으로 둔다.
  const characterOf = (who: TWho) => {
    const owner = who === "mine" ? pet?.mine : pet;
    // 핀은 머리와 어깨만 보여 주니 잘려서 보일 손에 든 것은 뺀다.
    return owner?.gender ? { ...withGender(sanitizeCharacter(owner.character), owner.gender), left: undefined, right: undefined, both: undefined } : undefined;
  };
  // 핀은 화면 배율 3배까지 또렷하게 보이는 크기로 굽는다.
  const portraits = {
    mine: usePortraitImage(hidesTravel ? characterOf("mine") : undefined, BUST_VIEW, (PIN_SIZE + 8) * 3),
    partner: usePortraitImage(hidesTravel ? characterOf("partner") : undefined, BUST_VIEW, (PIN_SIZE + 8) * 3),
  };
  const showsHomes = usesMyPosition && myPosition !== undefined;
  const partnerLive = mapState?.partnerLive ?? undefined;
  const weather = useMapWeather(isSharing ? sharedSpotKey : undefined, partnerLive);
  // 캐릭터나 집으로 그릴 때 그 사람 자리에 비나 눈이 오면 그 위로 내리게 한다. 사진 동그라미는 얼굴을 가려서 내리지 않는다.
  const fallingOf = (who: TWho) => {
    const kind = weather?.[who]?.kind;
    return kind === "rain" || kind === "snow" ? kind : undefined;
  };
  const lookedPins: IPin[] = pins.map(pin => {
    // 상대가 위치를 보여 주는 동안은 상대 얼굴이 지금 있는 곳에 있어서, 내 위치를 켜지 않았어도 상대가 등록한 곳은 집으로 그린다.
    if (showsHomes || (pin.who === "partner" && partnerLive)) return { ...pin, isHome: true, falling: fallingOf(pin.who) };
    return hidesTravel ? { ...pin, character: characterOf(pin.who), portrait: portraits[pin.who], falling: fallingOf(pin.who) } : pin;
  });
  const pinLookKey = lookedPins.map(pin => (pin.isHome ? `home${pin.falling ?? ""}` : pin.character ? `character${pin.falling ?? ""}` : "photo")).join(",");
  // 두 사람을 화면에 맞춘 좌표. 모드만 바꿨을 때는 보던 화면을 그대로 둔다.
  const fittedSpots = useRef("");

  // 위치를 등록하지 않았어도 깃발과 먹도감, 검색은 쓰게 지도부터 만든다. 처음 가운데는 등록 위치, 기기 위치, 서울 순으로 고른다.
  useEffect(() => {
    const container = containerRef.current;
    if (!maps || !container || mapRef.current) return;
    const start = pins[0] ?? myPosition;
    mapRef.current = new maps.Map(container, {
      center: new maps.LatLng((start ?? DEFAULT_CENTER).lat, (start ?? DEFAULT_CENTER).lng),
      level: start ? CLOSEST_LEVEL : DEFAULT_LEVEL,
    });
    setMap(mapRef.current);
    // 지도는 한 번만 만들고, 위치가 들어오면 아래 효과들이 옮긴다.
  }, [maps]);

  // 상대가 위치를 바꿔서 좌표가 달라졌을 때만 마커를 다시 찍고 화면을 맞춘다.
  const spots = pins.map(pin => `${pin.who}:${pin.lat},${pin.lng}`).join("|");
  useEffect(() => {
    const container = containerRef.current;
    const [first, second] = pins;
    if (!maps || !map || !container || !first) return;
    const points = pins.map(pin => new maps.LatLng(pin.lat, pin.lng));
    // 운명의 실을 끈 동안은 맞춘 좌표를 기억하지 않아서, 그사이 위치가 바뀌었으면 다시 켤 때 화면을 맞춘다.
    const shouldFit = !hidesTravel && fittedSpots.current !== spots;
    if (!hidesTravel) fittedSpots.current = spots;
    const isApart = second !== undefined && (first.lat !== second.lat || first.lng !== second.lng);
    // 좌표가 같으면 사진이 겹쳐서 좌우로 나란히 둔다.
    const isStacked = second !== undefined && !isApart;
    // 두 사람 사진은 깃발과 먹도감(0~1)보다 위에 그린다. 가는 수단(3)과 만남 표시(4)는 눌러야 해서 사진보다 위에 둔다.
    const shapes: IKakaoShape[] = pins.map(
      (pin, index) =>
        new maps.CustomOverlay({ map, position: points[index]!, content: holders[pin.who], xAnchor: isStacked ? 1 - index : 0.5, yAnchor: 0.5, zIndex: 2, clickable: true }),
    );
    if (hidesTravel) {
      fitRef.current = undefined;
    } else if (isApart) {
      shapes.push(drawThreadLine(maps, map, container, points[0]!, points[1]!, first.color, second.color));
      const fit = () => fitSpots(maps, map, pins, fitTop(), fitBottom());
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
    // pins는 그릴 때마다 새 배열이라 좌표를 이어 붙인 spots로 바뀐 때를 가린다. 운명의 실을 끄면 실과 화면 맞추기만 빼고 캐릭터는 그대로 단다. 사진과 캐릭터는 크기가 달라서 바뀌면 오버레이를 다시 단다.
  }, [maps, map, spots, holders, hidesTravel, pinLookKey]);

  // 글꼴이 늦게 들어오면 아래 칸 높이가 바뀌면서 지도 칸도 달라져서, 그때 타일을 다시 채운다.
  useEffect(() => {
    const container = containerRef.current;
    if (!maps || !container) return;
    const observer = new ResizeObserver(() => mapRef.current?.relayout());
    observer.observe(container);
    return () => observer.disconnect();
  }, [maps]);

  // 지도에서 띄운 창으로 내 위치를 등록하면 창을 닫고 알린다. 지도는 새 위치로 바로 맞춰진다.
  const myLocationLabel = me.location?.label;
  useEffect(() => {
    if (!isRegistering || !myLocationLabel) return;
    setRegistering(false);
    toast("내 위치를 등록했어요");
    // 등록한 순간에만 본다.
  }, [myLocationLabel]);

  // 상대가 보낸 것을 이 화면에서 봤으면 이것저것 탭의 빨간 점을 끈다. 운명의 실을 꺼 두면 수단을 그리지 않아서 본 것으로 치지 않는다.
  const partnerTripId = trips.find(trip => !trip.fromMe)?.id;
  const drawsTrips = isMapReady && !error && !hidesTravel;
  useEffect(() => {
    if (partnerTripId && drawsTrips) markTripSeen(me.user.id, partnerTripId);
  }, [me.user.id, partnerTripId, drawsTrips]);
  // 실을 꺼 둔 동안 놓치는 것과 찾아가기 버튼의 이름은 수단이 도착할 때 바뀌어서, 가장 가까운 도착 때에 한 번 다시 그린다.
  const [, recheckArrival] = useState(0);
  const travelNow = Date.now() + clockOffset;
  const nextArrival = Math.min(...trips.map(trip => Date.parse(trip.arrivesAt)).filter(at => at > travelNow));
  useEffect(() => {
    if (!Number.isFinite(nextArrival)) return;
    // 타이머가 조금 일찍 울려도 도착한 뒤로 따지게 여유를 둔다.
    const wait = nextArrival - (Date.now() + clockOffset) + 100;
    const timer = window.setTimeout(() => recheckArrival(count => count + 1), Math.min(wait, 2 ** 31 - 1));
    return () => clearTimeout(timer);
  }, [nextArrival, clockOffset]);
  const hiddenTravel = hidesTravel ? hiddenTravelOf(trips, travelNow) : undefined;
  const movingTrips = trips.filter(trip => Date.parse(trip.arrivesAt) > travelNow);
  const myMovingTrip = movingTrips.find(trip => trip.fromMe);
  // 상대 것만 오는 중이면 지금 출발해서 실 위에서 만날 수 있다.
  const comingTrip = myMovingTrip ? undefined : movingTrips.find(trip => !trip.fromMe);
  const comingTraveler = comingTrip && travelerOf(comingTrip);

  const pick = async (next: ITraveler) => {
    const now = Date.now() + clockOffset;
    // 도착한 내 것이 남아 있으면 서버가 새로 보내기를 막아서, 완주부터 확인하고 이어서 보낸다.
    const arrived = trips.find(trip => trip.fromMe && Date.parse(trip.arrivesAt) <= now);
    if (arrived) {
      if (await claim(arrived)) await send(next);
      return;
    }
    const moving = trips.find(trip => trip.fromMe && Date.parse(trip.arrivesAt) > now);
    const current = moving && travelerOf(moving);
    if (moving && current) setSwitching({ current, reward: moving.reward, next });
    else void send(next);
  };

  const send = async (traveler: ITraveler) => {
    try {
      const next = await startTripMutation.mutateAsync(traveler.id);
      setGuideOpen(false);
      const started = next.trips.find(trip => trip.fromMe);
      const departure = started && departureText(started);
      if (departure) toast(departure);
      if (isNative) void nativeApp.map({ action: "fit", top: fitTop(), bottom: fitBottom() });
      else fitRef.current?.();
    } catch (error) {
      toast(errorText(error), "error");
    }
  };

  /** 도착한 내 것의 완주를 확인하고 보상 팝업을 띄운다. 실패하면 알리고 false를 돌려준다 */
  const claim = async (trip: IMapTrip) => {
    const traveler = travelerOf(trip);
    try {
      const result = await claimTripMutation.mutateAsync(trip.id);
      if (!traveler) return true;
      haptic("success");
      const isRewardless = mapState?.rewards.find(reward => reward.traveler === trip.traveler)?.points === 0;
      setCompleted({ traveler, distanceKm: trip.distanceKm, reward: result.reward, isRewardless });
      return true;
    } catch (error) {
      toast(errorText(error), "error");
      return false;
    }
  };

  const plant = async (flag: TPlantFlag) => {
    const next = await plantFlagMutation.mutateAsync(flag);
    setSearchPicked(undefined);
    setSpot(undefined);
    const planted = plantedFlagOf(next);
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

  const partnerId = me.partner?.id;
  const startShare = (always: boolean) => {
    if (partnerId) rememberLiveShareAllowed(partnerId, always);
    shareFailedRef.current = false;
    setSharing(true);
    setShareStep(undefined);
    haptic("success");
  };
  const toggleShare = () => {
    if (!myPosition) {
      setLocatingFor("share");
      void requestPosition();
      return;
    }
    if (!isSharing) {
      setShareStep("confirm");
      return;
    }
    setSharing(false);
    if (partnerId && isLiveShareAllowed(partnerId)) {
      rememberLiveShareAllowed(partnerId, false);
      toast("위치 공유를 멈췄어요. 다음에 켤 때 다시 물어볼게요");
    } else toast("위치 공유를 멈췄어요");
  };
  // 묻지 않고 켰으면, 위치를 받아서 정말로 보여 주기 시작할 때 한 번 알린다.
  const tellsAutoShareRef = useRef(false);
  useEffect(() => {
    // 처음 열 때 한 번만 본다. 위치 버튼이 보이는 지도에서만 켜서 끌 방법이 늘 있다.
    if (!partnerId || !usesMyPosition || !isLiveShareAllowed(partnerId)) return;
    tellsAutoShareRef.current = true;
    shareFailedRef.current = false;
    setSharing(true);
  }, []);
  useEffect(() => {
    if (!isShowingMe || !tellsAutoShareRef.current) return;
    tellsAutoShareRef.current = false;
    toast(`지도를 보는 동안 ${partnerName}님에게 내 위치를 보여 주고 있어요`);
  }, [isShowingMe]);

  const togglePick = <T extends string>(previous: T[], id: T) => (previous.includes(id) ? previous.filter(other => other !== id) : [...previous, id]);
  const flagFilterActions = { onToggle: (id: string) => setFlagFilter(previous => togglePick(previous, id as TFlagMark)), onClear: () => setFlagFilter([]) };
  const layerFilters: Partial<Record<TMapLayer, ILayerFilter>> = {
    ...(flags.length > 0 && {
      flag: {
        ...flagFilterActions,
        options: FLAG_MARKS.map(mark => ({ id: mark, Icon: FLAG_MARK_ICONS[mark], label: FLAG_MARK_LABELS[mark], count: places.filter(place => place.flag && shownMarksOf(place).includes(mark)).length })),
        picked: flagFilter,
        setting: { Icon: FlagGearIcon, label: "깃발 색 정하기", onPress: () => setFlagColorsOpen(true) },
      },
    }),
    ...(mapState &&
      flags.length === 0 && {
        flag: {
          ...flagFilterActions,
          options: [],
          picked: [],
          guide: { label: "깃발 꽂는 방법", text: "지도에 꽂은 깃발이 없어요. 장소를 찾거나 지도를 길게 눌러 꽂아 보세요.", action: "장소 찾기", onAction: () => startSearch() },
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
    ...(placedPlays.length > 0 && {
      play: {
        options: PLAY_SEEN_FILTERS.map(id => ({ id, Icon: PLAY_SEEN_ICONS[id], label: PLAY_SEEN_LABELS[id], count: placedPlays.filter(play => matchesPlaySeenFilter(play, [id])).length })),
        picked: playFilter,
        onToggle: id => setPlayFilter(previous => togglePick(previous, id as TPlaySeenFilter)),
        onClear: () => setPlayFilter([]),
      },
    }),
  };

  /** 스위치의 아이콘을 켜고 끈다. 모두 끄면 지도에 볼 것이 없어서 마지막 하나는 끄지 않는다 */
  const toggleLayer = (layer: TMapLayer) => {
    const wanted = { ...layers, [layer]: !shown[layer] };
    const next = { ...wanted, travel: hasThread && wanted.travel };
    if (!Object.values(next).some(Boolean)) {
      // iOS 사파리는 진동이 없어서 햅틱만으로는 왜 안 꺼지는지 모른다.
      toast("하나는 켜 둬야 해요", "warning");
      return;
    }
    setLayers(wanted);
    if (!next.travel) setGuideOpen(false);
    // 위치 버튼이 사라지니 켜 둔 것도 같이 끈다. 안 끄면 다시 켜기 전까지 멈출 방법이 없다.
    if (!next.flag && !next.food && !next.play && !next.schedule) {
      if (followedId === FOLLOW_ME) setFollowedId(undefined);
      if (isSharing) {
        setSharing(false);
        toast("위치 공유를 멈췄어요");
      }
    }
  };

  const flagColors = flagColorsOf(mapState?.flagColors, colors);
  const autoColorOf = (place: IMapPlace) => flagColors[flagColorRuleOf(place, me.user.id, me.today)];
  const placeColor = (place: IMapPlace) => place.flag?.color || autoColorOf(place);
  // 깃발을 켰으면 깃발이 꽂힌 자리를, 먹도감이나 놀도감을 켰으면 음식이나 작품이 붙은 자리를 보여 준다. 보이는 자리는 붙은 것을 다 단 채로 그린다.
  const visiblePlaces = useMemo(
    () =>
      places.filter(
        place =>
          (showsFlags && place.flag !== undefined && matchesFlagFilter(shownMarksOf(place), flagFilter)) ||
          (showsFoods && place.foods.some(food => matchesFoodFilter(food, foodFilter))) ||
          (showsPlays && place.plays.some(play => matchesPlaySeenFilter(play, playFilter))) ||
          (showsSchedules && place.schedules.length > 0),
      ),
    [places, showsFlags, showsFoods, showsPlays, showsSchedules, flagFilter, foodFilter, playFilter],
  );
  const isPicked = (place: IMapPlace) => picked !== undefined && isPickOf(place, picked);
  const selectedPlace = visiblePlaces.find(isPicked);
  // 카카오 JavaScript 지도 단위의 지금 확대 단계. 앱 지도는 카메라가 멈출 때 알려 준다.
  const [mapLevel, setMapLevel] = useState<number>();
  useEffect(() => {
    if (!maps || !map) return;
    const update = () => setMapLevel(map.getLevel());
    update();
    maps.event.addListener(map, "zoom_changed", update);
    return () => maps.event.removeListener(map, "zoom_changed", update);
  }, [maps, map]);
  // 확대해도 갈라지지 않는 묶음을 눌러 그 자리에서 펼쳐 둔 것. 축척이 바뀌면 펼친 간격이 안 맞아서 다시 모은다.
  const [spread, setSpread] = useState<IPlaceSpread>();
  useEffect(() => setSpread(undefined), [mapLevel]);
  const laidOut = useMemo(() => layoutPlaces(visiblePlaces, mapLevel, selectedPlace?.key, spread), [visiblePlaces, mapLevel, selectedPlace?.key, spread]);
  // 등록 위치뿐 아니라 기기 위치로 그린 프로필 밑에서도 비켜 그린다. 가게에 가 있으면 그 가게 깃발이 내 사진에 가려진다.
  const personSpots: ILatLng[] = [...pins, ...(usesMyPosition && myPosition ? [myPosition] : []), ...(partnerLive ? [partnerLive] : [])];
  // personSpots는 그릴 때마다 새 배열이라 좌표를 이어 붙인 personSpotsKey로 바뀐 때를 가린다.
  const personSpotsKey = personSpots.map(({ lat, lng }) => `${lat},${lng}`).join("|");
  const clusters = useMemo(() => nudgeFromPeople(laidOut, personSpots, mapLevel), [laidOut, mapLevel, personSpotsKey]);
  const isRaised = (place: IMapPlace) => place.key === selectedPlace?.key || (spread?.keys.includes(place.key) ?? false);
  const clusterColorsOf = ({ lead, others }: IPlaceCluster) => (others.length > 0 ? [lead, ...others].map(placeColor) : []);
  // 고른 마커가 실제 자리에서 비켜나 있으면 그 자리까지 선을 긋는다.
  const selectedCluster = clusters.find(({ lead }) => lead.key === selectedPlace?.key);
  const offset = selectedCluster && tailOf(selectedCluster, mapLevel);
  const tail = selectedCluster?.at && offset && { lat: selectedCluster.at.lat, lng: selectedCluster.at.lng, ...offset, color: placeColor(selectedCluster.lead) };
  const showsNames = mapLevel !== undefined && mapLevel <= LABEL_LEVEL;

  /**
   * 음식이나 놀도감 작품, 일정에만 장소를 붙인 자리는 이름이나 메모, 표시, 색을 처음 남길 때 깃발을 꽂는다. 사람이 꽂은 것이 아니라서 상대에게 알리지 않는다.
   * 그 자리에 뽑아 둔 깃발이 있으면 새로 꽂지 않고 다시 띄운다
   */
  const flagOf = async (place: IMapPlace) => {
    if (place.flag) return place.flag;
    const pulled = nearestPlace(pulledPlaces, place)?.flag;
    if (pulled) {
      await replantPlaceMutation.mutateAsync({ flagId: pulled.id, foodIds: [], playIds: [], schedulePlaceIds: [] });
      return pulled;
    }
    const next = await plantFlagMutation.mutateAsync({ ...placeOf(place), name: placeName(place), color: "", memo: "", quiet: true });
    const planted = plantedFlagOf(next);
    if (!planted) throw new Error("깃발을 꽂지 못했어요. 다시 해 주세요");
    return planted;
  };
  const recolor = async (place: IMapPlace, color: string) => void (await setFlagColorMutation.mutateAsync({ id: (await flagOf(place)).id, color }));
  // 뽑아 둔 깃발이 다시 떴으면 화면에 안 보이던 표시가 남아 있어서, 덮어쓰지 않고 더한다. 메모도 그렇다.
  const remark = async (place: IMapPlace, marks: TFlagMark[]) => {
    const flag = await flagOf(place);
    const kept = place.flag ? [] : (flag.marks ?? []);
    await setFlagMarksMutation.mutateAsync({ id: flag.id, marks: FLAG_MARKS.filter(mark => marks.includes(mark) || kept.includes(mark)) });
  };
  /** 검색 화면의 등록한 곳 목록에서 갔던 곳 표시를 바로 켜고 끈다 */
  const toggleVisited = (place: IMapPlace) => {
    const autoVisited = autoVisitedBy(place);
    // 먹은 음식이나 본 작품, 체크한 버킷리스트 때문에 켜진 것은 깃발 표시를 떼도 꺼지지 않아서 까닭만 알린다.
    if (autoVisited) {
      toast(AUTO_VISITED_HINTS[autoVisited]);
      return;
    }
    remark(place, toggledMarks(place.flag?.marks ?? [], "visited")).catch((error: unknown) => toast(errorText(error), "error"));
  };
  const rememo = async (place: IMapPlace, memo: string) => {
    const kept = place.flag ? undefined : nearestPlace(pulledPlaces, place)?.flag?.memo;
    const next = kept ? `${kept}\n${memo}` : memo;
    // 깃발부터 다시 띄우고 저장에 실패하면, 줄여서 다시 저장할 때 전 메모를 덮어쓴다.
    if (kept && [...next].length > FLAG_MEMO_MAX) throw new Error(`여기에 뽑아 둔 깃발의 메모와 더하면 ${FLAG_MEMO_MAX}자를 넘어요. 조금 줄여 주세요`);
    await setFlagMemoMutation.mutateAsync({ id: (await flagOf(place)).id, memo: next });
  };
  const rename = async (place: IMapPlace, name: string) => void (await renameFlagMutation.mutateAsync({ id: (await flagOf(place)).id, name }));
  const pullOut = async (place: IMapPlace) => {
    await pullPlaceMutation.mutateAsync(placeIdsOf(place));
    setPicked(undefined);
    toast(`${place.flag ? "깃발을" : "지도에서"} 뽑았어요. 누르면 되돌려요`, "light", undefined, () => {
      replant(place, "되돌렸어요").catch((error: unknown) => toast(errorText(error), "error"));
    });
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
    zoomInTo(map, point, zoom ? FOCUS_LEVEL : undefined);
  };
  // 멀리 보고 있으면 FOCUS_LEVEL까지 확대하고, 이미 가까이 보고 있으면 축척을 그대로 둔다.
  const zoomTo = (spot: TMapSpot) => focus(spot, { zoom: true });
  /** 장소를 골라 그 자리를 화면 가운데에 두고 간다. keepsLevel이면 축척은 두고 옮기기만 하고, 아니면 MARKER_LEVEL까지만 확대한다 */
  const focusPlace = (at: ILatLng, { keepsLevel }: { keepsLevel: boolean }) => {
    setFollowedId(undefined);
    if (isNative) {
      const current = mapLevel ?? CLOSEST_LEVEL;
      const level = keepsLevel ? current : Math.min(current, MARKER_LEVEL);
      void nativeApp.map({ action: "focus", at, zoom: !keepsLevel, level: nativeLevelOfWeb(level) });
      return;
    }
    const map = mapRef.current;
    if (!maps || !map) return;
    zoomInTo(map, new maps.LatLng(at.lat, at.lng), keepsLevel ? undefined : MARKER_LEVEL);
  };
  const showFlag = (flag: IMapFlag) => {
    // 목록이나 알림에서 고른 깃발이 걸러져 있으면 거르기를 풀어서 지도에 보이게 한다.
    const place = places.find(each => each.flag?.id === flag.id);
    if (!matchesFlagFilter(place ? shownMarksOf(place) : (flag.marks ?? []), flagFilter)) setFlagFilter([]);
    setLayers(previous => ({ ...previous, flag: true }));
    setGuideOpen(false);
    setPicked({ flagId: flag.id });
    focusPlace(flag, { keepsLevel: false });
  };
  /** 장소가 있는 음식이면 먹도감을 켜고 그 자리로 가며 카드를 띄운다 */
  const showFood = (food: IFoodItem) => {
    if (!food.place) return;
    // 먹도감에서 고른 음식이 걸러져 있으면 거르기를 풀어서 지도에 보이게 한다.
    if (!matchesFoodFilter(food, foodFilter)) setFoodFilter([]);
    setLayers(previous => ({ ...previous, food: true }));
    setGuideOpen(false);
    setPicked({ foodId: food.id });
    focusPlace(food.place, { keepsLevel: false });
  };
  /** 장소가 있는 작품이면 놀도감을 켜고 그 자리로 가며 카드를 띄운다 */
  const showPlay = (play: IPlayItem) => {
    if (!play.place) return;
    if (!matchesPlaySeenFilter(play, playFilter)) setPlayFilter([]);
    setLayers(previous => ({ ...previous, play: true }));
    setGuideOpen(false);
    setPicked({ playId: play.id });
    focusPlace(play.place, { keepsLevel: false });
  };
  const showSchedule = (schedule: TPlacedSchedule) => {
    setLayers(previous => ({ ...previous, schedule: true }));
    setGuideOpen(false);
    setPicked({ schedulePlaceId: schedule.placeId });
    focusPlace(schedule.place, { keepsLevel: false });
  };
  const openSearch = () => {
    setGuideOpen(false);
    setSearchOpen(true);
  };
  /** 검색창을 누르지 않고 연다. 바로 적을 수 있게 키보드도 띄운다 */
  const startSearch = () => {
    openSearch();
    searchInputRef.current?.focus();
  };
  /** 검색 화면이나 지도에 더하기 팝업에서 고른 등록한 자리로 간다 */
  const showPlace = (place: IMapPlace) => {
    setSearchPicked(undefined);
    setSpot(undefined);
    if (place.flag) showFlag(place.flag);
    else if (place.foods[0]) showFood(place.foods[0]);
    else if (place.plays[0]) showPlay(place.plays[0]);
    else if (place.schedules[0]) showSchedule(place.schedules[0]);
  };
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
  // 놀도감에서 "지도"를 눌러 들어왔으면 지도와 놀도감 목록이 다 온 뒤에 한 번만 그 작품으로 간다.
  const focusedPlayRef = useRef(false);
  useEffect(() => {
    if (!focusPlayId || focusedPlayRef.current || !isMapReady) return;
    const play = placedPlays.find(candidate => candidate.id === focusPlayId);
    if (!play) return;
    focusedPlayRef.current = true;
    showPlay(play);
    // showPlay는 그릴 때마다 새로 만들어져서 지도 준비와 놀도감 목록이 바뀔 때만 본다.
  }, [focusPlayId, isMapReady, placedPlays]);
  // 일정 보기 창에서 장소를 눌러 들어왔으면 일정 목록이 온 뒤에 한 번만 그 장소로 간다.
  // 지도에서 뽑은 장소는 마커가 없어서 그 자리에 점선 깃발만 그린다. 깃발을 누르면 길게 눌러 고른 곳처럼 지도에 더하기 팝업이 떠서 다시 꽂을 수 있다.
  const focusedSchedulePlaceRef = useRef(false);
  useEffect(() => {
    if (!focusSchedulePlaceId || focusedSchedulePlaceRef.current || !isMapReady || !scheduleItems) return;
    // 놀도감에 본 날을 적어 생긴 일정은 지도에 작품으로만 떠서 그 작품으로 간다.
    const seen = scheduleItems.find(({ fromSeen, places }) => fromSeen && places.some(({ id }) => id === focusSchedulePlaceId));
    if (seen && !playItems) return;
    focusedSchedulePlaceRef.current = true;
    const seenPlay = seen && placedPlays.find(({ id }) => id === seen.playId);
    if (seenPlay) {
      showPlay(seenPlay);
      return;
    }
    const target = placedSchedulesOf(scheduleItems, { withHidden: true }).find(candidate => candidate.placeId === focusSchedulePlaceId);
    if (!target) {
      toast("지도에서 찾을 수 없는 장소예요", "warning");
      return;
    }
    if (placedSchedules.some(candidate => candidate.placeId === focusSchedulePlaceId)) {
      showSchedule(target);
      return;
    }
    const place = { label: target.place.label, address: target.place.address, lat: target.place.lat, lng: target.place.lng };
    setSpot({ at: place, place, isPressed: true });
    focusPlace(place, { keepsLevel: false });
    toast("지도에서 뽑아 둔 곳이에요. 깃발을 누르면 다시 꽂을 수 있어요");
    // showSchedule과 focusPlace는 그릴 때마다 새로 만들어져서 지도 준비와 목록이 바뀔 때만 본다.
  }, [focusSchedulePlaceId, isMapReady, scheduleItems, playItems]);
  // 깃발 알림을 눌러 들어왔으면 깃발을 켜고 그 깃발로 한 번만 간다. 그새 뽑힌 깃발이면 알리고 지도만 연다.
  const focusedFlagRef = useRef(false);
  useEffect(() => {
    if (!focusFlagId || focusedFlagRef.current || !isMapReady || !mapState) return;
    const flag = flags.find(candidate => candidate.id === focusFlagId);
    // 들고 있던 지도는 방금 꽂은 깃발이 없는 옛것일 수 있어서, 새로 받은 뒤에도 없을 때만 뽑혔다고 본다.
    if (!flag && !mapQuery.isFetchedAfterMount) return;
    focusedFlagRef.current = true;
    if (flag) showFlag(flag);
    else toast("이미 뽑힌 깃발이에요", "warning");
    // showFlag는 그릴 때마다 새로 만들어져서 지도 준비와 지도 데이터가 바뀔 때만 본다.
  }, [focusFlagId, isMapReady, mapState, mapQuery.isFetchedAfterMount]);
  /** 지도의 깃발을 누르면 카드를 띄우며 그리로 옮긴다. 이미 고른 자리를 다시 누르면 카드를 둔 채 옮기기만 한다 */
  const pressPlace = (place: IMapPlace) => {
    const isFanned = spread?.keys.includes(place.key) ?? false;
    if (!isFanned) setSpread(undefined);
    // 찾아가기 카드와 같은 자리에 떠서 하나만 둔다.
    setGuideOpen(false);
    if (place.key !== selectedPlace?.key) haptic("selection");
    setPicked(pickOf(place));
    // 고른 마커가 있으면 이것저것 눌러 보는 중이라 보던 축척을 둔다. 펼친 자리는 축척이 바뀌면 다시 모여서 그대로 둔다.
    focusPlace(place, { keepsLevel: selectedPlace !== undefined || isFanned });
  };
  /** 묶인 마커를 누르면 묶음이 갈라지는 단계까지만 확대한다. 끝까지 확대해도 안 갈라지는 묶음은 그 자리에서 펼친다 */
  const pressCluster = (cluster: IPlaceCluster) => {
    if (cluster.others.length === 0) {
      pressPlace(cluster.lead);
      return;
    }
    const level = expansionLevel(cluster, mapLevel ?? CLOSEST_LEVEL);
    const center = clusterCenter(cluster);
    setFollowedId(undefined);
    setSpread(level === undefined ? { keys: [cluster.lead, ...cluster.others].map(place => place.key), center } : undefined);
    if (level === undefined) haptic("selection");
    if (isNative) {
      void nativeApp.map({ action: "focus", at: center, zoom: level !== undefined, ...(level !== undefined && { level: nativeLevelOfWeb(level) }) });
      return;
    }
    if (maps && map) zoomInTo(map, new maps.LatLng(center.lat, center.lng), level);
  };
  /** 빈 지도를 누르면 카드를 닫고 펼친 묶음을 다시 모은다 */
  const pressEmpty = () => {
    setPicked(undefined);
    setSpread(undefined);
  };
  const pressEmptyRef = useLatestRef(pressEmpty);
  useEffect(() => {
    if (!maps || !map) return;
    const press = () => pressEmptyRef.current();
    maps.event.addListener(map, "click", press);
    return () => maps.event.removeListener(map, "click", press);
  }, [maps, map, pressEmptyRef]);
  /** 길게 누른 자리에 핀을 꽂고 그 자리의 이름을 찾아 지도에 더하기 팝업을 띄운다 */
  const pressedRef = useRef(0);
  const pressLong = async (at: ILatLng) => {
    if (searchPicked || isRegistering) return;
    const serial = ++pressedRef.current;
    haptic("medium");
    setPicked(undefined);
    setSpot({ at, isPressed: true });
    // 주소를 못 찾거나 찾기가 막혀도 좌표만으로 깃발을 꽂을 수 있게 이름 없이 넘긴다.
    const found = await addressAt(at).catch(() => null);
    if (serial !== pressedRef.current) return;
    const place = found ?? { label: PRESSED_SPOT_LABEL, address: "", lat: at.lat, lng: at.lng };
    setSpot({ at, place, isPressed: true });
    setSearchPicked(place);
  };
  const pressLongRef = useLatestRef(pressLong);
  // 카카오 JavaScript 지도는 길게 누르기를 알리지 않아서 지도 칸의 터치를 직접 잰다. 마우스는 오른쪽 버튼으로 같은 일을 한다.
  useEffect(() => {
    const container = containerRef.current;
    if (!maps || !map || !container || isNative) return;
    let timer = 0;
    let start: { x: number; y: number } | undefined;
    let firedAt = 0;
    const cancel = () => {
      clearTimeout(timer);
      start = undefined;
    };
    const pressAt = (clientX: number, clientY: number) => {
      const rect = container.getBoundingClientRect();
      const point = new (maps as TPointMaps).Point(clientX - rect.left, clientY - rect.top);
      const latLng = (map.getProjection() as unknown as TPointProjection).coordsFromContainerPoint(point);
      firedAt = Date.now();
      void pressLongRef.current({ lat: latLng.getLat(), lng: latLng.getLng() });
    };
    // 지도 위의 마커와 오버레이는 버튼이라, 버튼을 길게 누른 것은 빈 지도를 누른 것으로 치지 않는다.
    const isOnMarker = (target: EventTarget | null) => target instanceof Element && target.closest("button") !== null;
    const onTouchStart = (event: TouchEvent) => {
      cancel();
      const touch = event.touches[0];
      if (event.touches.length !== 1 || !touch || isOnMarker(event.target)) return;
      start = { x: touch.clientX, y: touch.clientY };
      timer = window.setTimeout(() => {
        if (start) pressAt(start.x, start.y);
        start = undefined;
      }, LONG_PRESS_MS);
    };
    const onTouchMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!start || !touch || event.touches.length > 1 || Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > LONG_PRESS_SLOP) cancel();
    };
    const onContextMenu = (event: MouseEvent) => {
      event.preventDefault();
      // 안드로이드 크롬은 길게 누르면 터치 타이머와 contextmenu를 둘 다 보낸다.
      if (isOnMarker(event.target) || Date.now() - firedAt < 1000) return;
      pressAt(event.clientX, event.clientY);
    };
    container.addEventListener("touchstart", onTouchStart, { passive: true });
    container.addEventListener("touchmove", onTouchMove, { passive: true });
    container.addEventListener("touchend", cancel);
    container.addEventListener("touchcancel", cancel);
    container.addEventListener("contextmenu", onContextMenu);
    return () => {
      cancel();
      container.removeEventListener("touchstart", onTouchStart);
      container.removeEventListener("touchmove", onTouchMove);
      container.removeEventListener("touchend", cancel);
      container.removeEventListener("touchcancel", cancel);
      container.removeEventListener("contextmenu", onContextMenu);
    };
  }, [maps, map, isNative, pressLongRef]);
  const reopenSpot = () => {
    if (spot?.place) setSearchPicked(spot.place);
  };
  // 고른 곳이 뽑아 둔 자리면 임시 핀 대신 점선 깃발로 그린다. 주소를 찾는 중인 자리는 아직 바늘로 둔다.
  const spotFound = spot?.place ? placeAt(spot.at, places, pulledPlaces) : undefined;
  const pulledSpot = spotFound?.isPulled ? pulledSpotOf(spotFound, placeColor(spotFound)) : undefined;
  /** 뽑아 둔 자리의 깃발과 음식, 놀도감 작품, 일정 장소를 지도에 다시 띄우고 그 자리의 카드를 연다 */
  const replant = async (place: IMapPlace, message = "지도에 다시 꽂았어요") => {
    await replantPlaceMutation.mutateAsync(placeIdsOf(place));
    haptic("success");
    toast(message);
    // 되돌리기 토스트는 지도를 나간 뒤에도 누를 수 있다.
    if (containerRef.current) showPlace(place);
  };
  const deletePulled = async (flag: IMapFlag) => {
    await deletePulledFlagMutation.mutateAsync(flag.id);
    setSearchPicked(undefined);
    setSearchQuery("");
    setSpot(undefined);
    toast("깃발을 지웠어요");
  };

  /** 내 위치로 확대해 가고 위치가 바뀌는 대로 따라간다. 수단 따라가기와 같은 자리를 써서 둘 중 하나만 따라간다 */
  const followMe = (at: ILatLng, level = FOCUS_LEVEL) => {
    followLevel.current = level;
    if (isNative && !canNativeFollow) zoomTo(at);
    else if (!isNative && maps && map) zoomInTo(map, new maps.LatLng(at.lat, at.lng), level);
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
    setLocatingFor("follow");
    void requestPosition();
  };
  useEffect(() => {
    if (!locatingFor) return;
    if (myPosition) {
      setLocatingFor(undefined);
      if (locatingFor === "follow") followMe(myPosition);
      // 지도를 열 때마다 허용해 두었으면 위치를 받는 대로 이미 보여 주고 있다.
      else if (!isSharing) setShareStep("confirm");
    } else if (positionStatus === "denied") {
      setLocatingFor(undefined);
      toast("위치 권한이 꺼져 있어요. 설정에서 위치를 허용해 주세요", "error", undefined, () => void nativeApp.openSettings("app"));
    } else if (positionStatus === "unsupported") {
      setLocatingFor(undefined);
      toast("앱을 업데이트하면 내 위치를 볼 수 있어요", "error");
    } else if (positionStatus === "failed") {
      setLocatingFor(undefined);
      toast("지금 위치를 찾지 못했어요. 잠시 뒤에 다시 눌러 주세요", "error");
    }
    // followMe는 그릴 때마다 새로 만들어져서 위치와 권한이 바뀔 때만 본다.
  }, [locatingFor, myPosition, positionStatus]);
  // 처음 화면은 나와 상대가 한 화면에 들어오게 맞춘다. 나는 GPS 위치를, 상대는 위치 공유 중인 실제 위치를 먼저 쓰고, 없으면 등록 위치를 쓴다.
  // 위치는 화면을 연 뒤에야 들어와서, 잠깐 안에 새로 들어오면 그 좌표로 한 번 더 맞춘다. 그 뒤에 들어오거나 지도를 끌었으면 보던 화면을 그대로 둔다.
  // 알림이나 먹도감, 놀도감에서 고른 곳으로 들어왔으면 맞추지 않는다.
  const startedAt = useRef<number>(undefined);
  const startSpots = [myPosition ?? pins.find(pin => pin.who === "mine"), partnerLive ?? pins.find(pin => pin.who === "partner")].flatMap(spot =>
    spot ? [{ lat: spot.lat, lng: spot.lng }] : [],
  );
  const startKey = `${myPosition ? "gps" : "pin"},${partnerLive ? "live" : "pin"},${startSpots.length}`;
  useEffect(() => {
    if (!isMapReady || focusFoodId || focusPlayId || focusFlagId || focusSchedulePlaceId) return;
    if (startSpots.length === 0) {
      // 앱 지도는 앞서 연 화면의 자리에 머물러 있어서, 보여 줄 위치가 하나도 없으면 웹 지도처럼 서울에서 시작한다.
      if (isNative && startedAt.current === undefined) {
        const level = nativeLevelOfWeb(DEFAULT_LEVEL);
        void nativeApp.map(canNativeCamera ? { action: "camera", at: DEFAULT_CENTER, level, durationMs: 0 } : { action: "focus", at: DEFAULT_CENTER, zoom: false });
      }
      return;
    }
    if (startedAt.current === undefined) startedAt.current = Date.now();
    else if (Date.now() - startedAt.current > START_POSITION_WAIT) return;
    if (isNative) {
      void nativeApp.map({ action: "fit", top: fitTop(), bottom: fitBottom(), points: startSpots });
      return;
    }
    const map = mapRef.current;
    if (maps && map) fitSpots(maps, map, startSpots, fitTop(), fitBottom());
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
  /** 지도 아래를 덮은 알약과 버튼(data-map-bottom)에 사진이 가리지 않게 둘 아래 여백(px) */
  const fitBottom = () => {
    const container = containerRef.current;
    if (!container) return EDGE;
    const { bottom } = container.getBoundingClientRect();
    const covers = [...(container.parentElement?.querySelectorAll("[data-map-bottom]") ?? [])].map(element => bottom - element.getBoundingClientRect().top);
    const covered = Math.max(0, canTravel ? TRAVEL_BAR : 0, ...covers);
    return covered > 0 ? Math.max(EDGE, covered + PIN_SIZE / 2 + 8) : EDGE;
  };

  /** 처음 열었을 때처럼 두 사람의 등록 위치가 다 보이게 줄인다. 실을 꺼 두었어도 두 사람을 맞춘다 */
  const resetView = () => {
    setFollowedId(undefined);
    const spots = pins.map(({ lat, lng }) => ({ lat, lng }));
    if (spots.length === 0) return;
    if (isNative) {
      void nativeApp.map({ action: "fit", top: fitTop(), bottom: fitBottom(), points: spots });
      return;
    }
    if (maps && map) fitSpots(maps, map, spots, fitTop(), fitBottom());
  };

  const toggleFollow = (trip: IMapTrip) => {
    if (trip.id === followedId) {
      resetView();
      return;
    }
    if (isNative && !canNativeFollow) zoomTo(tripSpotNow(trip));
    // 웹 지도는 마커가 다음 프레임부터 지도 가운데를 맞추니 확대만 먼저 한다.
    else if (!isNative && map && map.getLevel() > FOCUS_LEVEL) map.setLevel(FOCUS_LEVEL);
    setFollowedId(trip.id);
  };

  // 도착한 것을 받아서 목록에서 빠지면 따라가기도 끝난다. 상대가 위치 공유를 멈춰도 끝난다.
  const followed =
    followedId === FOLLOW_ME
      ? myPosition
        ? FOLLOW_ME
        : undefined
      : followedId === FOLLOW_PARTNER
        ? partnerLive
          ? FOLLOW_PARTNER
          : undefined
        : !hidesTravel && trips.some(trip => trip.id === followedId)
          ? followedId
          : undefined;
  const isPartnerLive = partnerLive !== undefined;
  useEffect(() => {
    if (followedId !== FOLLOW_PARTNER || isPartnerLive) return;
    setFollowedId(undefined);
    toast(`${partnerName}님이 위치 공유를 멈췄어요`);
  }, [followedId, isPartnerLive]);
  // 웹 지도는 위치를 받을 때마다 가운데를 옮긴다. 네이티브 지도는 me 동작을 받을 때 앱이 옮긴다.
  useEffect(() => {
    if (isNative || followed !== FOLLOW_ME || !maps || !map || !myPosition) return;
    map.panTo(new maps.LatLng(myPosition.lat, myPosition.lng));
  }, [isNative, followed, maps, map, myPosition?.lat, myPosition?.lng]);
  // 앱은 나와 수단만 따라갈 줄 알아서, 상대는 위치를 받을 때마다 웹이 가운데를 옮긴다.
  useEffect(() => {
    if (followed !== FOLLOW_PARTNER || !partnerLive) return;
    if (isNative) void nativeApp.map({ action: "focus", at: { lat: partnerLive.lat, lng: partnerLive.lng }, zoom: false });
    else if (maps && map) map.panTo(new maps.LatLng(partnerLive.lat, partnerLive.lng));
  }, [isNative, followed, maps, map, partnerLive?.lat, partnerLive?.lng]);
  useEffect(() => {
    if (!isNative || !canNativeFollow) return;
    const id = followed === FOLLOW_PARTNER ? null : (followed ?? null);
    void nativeApp.map({ action: "follow", id, ...(id === FOLLOW_ME && { level: nativeLevelOfWeb(followLevel.current) }) });
  }, [isNative, canNativeFollow, followed]);

  // 지도를 직접 끌어서 다른 곳을 보면 따라가기를 멈춘다.
  useEffect(() => {
    if (!maps || !map) return;
    const stop = () => setFollowedId(undefined);
    maps.event.addListener(map, "dragstart", stop);
    return () => maps.event.removeListener(map, "dragstart", stop);
  }, [maps, map]);

  const openGuide = () => {
    setPicked(undefined);
    setFollowedId(undefined);
    setGuideOpen(true);
  };

  /** 사람이나 집, 지금 위치를 누르면 그리로 간다. 이미 MARKER_LEVEL보다 가까이 보고 있으면 축척을 두고 옮기기만 한다. 찾아가기는 오른쪽 아래 버튼으로만 연다 */
  const pressPin = ({ lat, lng }: ILatLng) => {
    setFollowedId(undefined);
    const at = { lat, lng };
    if (isNative) void nativeApp.map({ action: "focus", at, zoom: true, level: nativeLevelOfWeb(MARKER_LEVEL) });
    else if (maps && map) zoomInTo(map, new maps.LatLng(at.lat, at.lng), MARKER_LEVEL);
  };

  /** 지금 위치를 누르면 그리로 확대해 가서, 위치가 바뀌는 대로 따라간다 */
  const pressLive = (who: "me" | "partner") => {
    if (who === "me") {
      if (myPosition) followMe(myPosition, Math.min(mapLevel ?? MARKER_LEVEL, MARKER_LEVEL));
      return;
    }
    if (!partnerLive) return;
    pressPin(partnerLive);
    setFollowedId(FOLLOW_PARTNER);
  };

  // 앱이 한 번 누른 것을 마커 누르기와 빈 곳 누르기로 같이 알려도 방금 띄운 카드가 닫히지 않게, 빈 곳 누르기는 잠깐 미뤘다가 그사이 마커 누르기가 없을 때만 받는다.
  const nativeTap = useRef({ at: 0, timer: 0 });
  const handleNativePress = () => {
    clearTimeout(nativeTap.current.timer);
    if (Date.now() - nativeTap.current.at < NATIVE_TAP_GAP) return;
    nativeTap.current.timer = window.setTimeout(() => pressEmptyRef.current(), NATIVE_TAP_GAP);
  };
  // 네이티브 지도에서 누른 마커. 핀이면 그 사람이나 집으로 가고, 깃발이면 카드를 띄우고, 이동 수단이면 내 것이 도착했을 때만 완주를 확인한다.
  const handleNativeTap = (id: string) => {
    clearTimeout(nativeTap.current.timer);
    nativeTap.current.at = Date.now();
    const [kind, key] = id.split(":");
    const placeKey = kind === "flag" || kind === RAISED_LAYER ? key : kind === "pin" && key?.startsWith(LEGACY_FLAG_PIN) ? key.slice(LEGACY_FLAG_PIN.length) : undefined;
    if (placeKey !== undefined) {
      const cluster = clusters.find(candidate => candidate.lead.key === placeKey);
      if (cluster) pressCluster(cluster);
      return;
    }
    if (kind === "pin") {
      const pin = lookedPins.find(candidate => candidate.who === key);
      if (pin) pressPin(pin);
      return;
    }
    if (kind === "dot") {
      if (key === "me" || key === "partner") pressLive(key);
      return;
    }
    if (kind === SPOT_LAYER) {
      reopenSpot();
      return;
    }
    // 수단은 내 것이 도착했을 때만 눌러서 완주를 확인한다. 가는 중인 것은 앱이 눌린 것으로 알려 와도 아무 일도 하지 않는다.
    const trip = trips.find(candidate => candidate.id === key);
    if (trip?.fromMe && Date.now() + clockOffset >= Date.parse(trip.arrivesAt)) void claim(trip);
  };

  // 앱의 지도가 못 뜨면 카카오 JavaScript 지도로 다시 연다.
  const handleNativeError = useCallback(() => {
    setNativeReady(false);
    setIsNative(false);
  }, []);

  let notice: string | undefined;
  if (error) notice = error;
  else if (!isMapReady) notice = "지도를 불러오는 중이에요";

  const showsPositionButtons = isMapReady && !notice && usesMyPosition;
  // 깃발 카드를 띄운 동안은 찾아가기 버튼을 감춘다. 좁은 화면에서는 찾아가기 알약도 감추고 그 자리에 카드를 띄운다.
  const showsTravelButton = isMapReady && !notice && canTravel && !isGuideOpen && !selectedPlace;
  const wantedHints: Record<TMapHint, boolean> = { register: !mine, invite: mine !== undefined && !partner && me.partner != null, flag: showsFlags && mapState?.flags?.length === 0 };
  const hint = isMapReady && !notice && !selectedPlace && !isHintClosed ? MAP_HINTS.find(id => wantedHints[id] && !closedHints.includes(id)) : undefined;
  const isHintRaised = showsTravelButton || (trips.length > 0 && !hidesTravel);
  const closeHint = (id: TMapHint) => {
    setHintClosed(true);
    setClosedHints(previous => [...previous, id]);
  };
  const reopenHint = (id: TMapHint) => {
    setPicked(undefined);
    setHintClosed(false);
    setClosedHints(previous => previous.filter(other => other !== id));
  };
  const askLocation = () =>
    askLocationMutation.mutate(undefined, {
      onSuccess: () => {
        toast(`${partnerName}님에게 등록해 달라고 알렸어요`);
        closeHint("invite");
      },
      onError: reason => toast(errorText(reason), "error"),
    });
  return (
    <main className="mx-auto flex h-dvh max-w-3xl flex-col overflow-hidden">
      <div className={cx("relative min-h-0 flex-1", !isNative && "bg-line")}>
        {/* 카카오 지도가 안에서 쓰는 z-index가 뒤로 가기 버튼 위로 올라오지 않게 따로 쌓는다. */}
        {/* SDK가 이 요소의 position을 바꿔도 크기가 남게 absolute 대신 부모 크기를 그대로 받는다. */}
        {/* 길게 눌러 깃발 자리를 고를 때 iOS 사파리가 글자 고르기와 메뉴를 띄우지 않게 막는다. */}
        <div ref={containerRef} className="isolate size-full select-none [-webkit-touch-callout:none]" />
        {notice && (
          <div data-map-block className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-paper px-6 text-center text-[0.9rem] text-muted">
            <p className="break-keep">{notice}</p>
            {error && (
              <Button variant="primary" onClick={load}>
                다시 시도
              </Button>
            )}
          </div>
        )}
        {isMapReady && !notice ? (
          <MapSearch
            myId={me.user.id}
            isOpen={isSearchOpen}
            onOpen={openSearch}
            onClose={() => setSearchOpen(false)}
            query={searchQuery}
            onQueryChange={query => {
              setSearchQuery(query);
              if (!query) setSpot(current => (current?.isPressed ? current : undefined));
            }}
            inputRef={searchInputRef}
            barRef={backRef}
            places={places}
            pulledPlaces={pulledPlaces}
            colorOf={placeColor}
            onShow={showPlace}
            onToggleVisited={toggleVisited}
            isMarking={setFlagMarksMutation.isPending || plantFlagMutation.isPending}
            onPick={place => {
              setPicked(undefined);
              setSearchPicked(place);
              setSpot({ at: place, place, isPressed: false });
              zoomTo(place);
            }}
            onBack={goBack}
            near={myPosition}
            nearStatus={positionStatus}
            onAskNear={() => void requestPosition()}
          >
            <MapLayerChips
              layers={shown}
              shown={shownLayers}
              filters={layerFilters}
              dots={hiddenTravel && { travel: hiddenTravel === "arrived" ? "내 찾아가기가 도착해서 완주 확인을 기다려요" : `${partnerName}님의 찾아가기가 오는 중이에요` }}
              onToggle={toggleLayer}
            />
            {/* 받은 적 없이 실패하면 깃발과 찾아가기가 빈 채로 보여서 없는 것으로 오해하지 않게 알린다. */}
            {mapQuery.isError && !mapState && (
              <div
                data-map-block
                role="alert"
                className="flex items-center gap-2 self-start rounded-full bg-card py-1 pr-1 pl-3.5 text-[0.85rem] font-bold text-ink shadow-[0_2px_8px_rgb(0_0_0/0.25)]"
              >
                지도 정보를 못 불러왔어요
                <Button size="sm" variant="primary" disabled={mapQuery.isFetching} onClick={() => void mapQuery.refetch()}>
                  {mapQuery.isFetching ? "받는 중" : "다시 받기"}
                </Button>
              </div>
            )}
          </MapSearch>
        ) : (
          <div ref={backRef} data-map-block data-map-logo className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-3 z-10">
            <DoodleButton label="나가기" onClick={goBack} className="size-10!">
              <DoorIcon className="size-7" />
            </DoodleButton>
          </div>
        )}
        {canTravel && !notice && isGuideOpen && (
          // 지도 칸 가운데에 띄우고, 바깥을 누르면 닫는다. aria-modal이라 그동안 앱 지도는 손을 받지 않는다.
          // 검색창 줄(z-30)까지 덮고, 앱 전체 모달(z-[45])보다는 아래에 둔다.
          <div
            role="dialog"
            aria-modal
            aria-label="상대방 찾아가기"
            onClick={event => event.target === event.currentTarget && setGuideOpen(false)}
            onKeyDown={event => event.key === "Escape" && setGuideOpen(false)}
            className="absolute inset-0 z-40 flex items-center justify-center bg-black/30 p-3"
          >
            <section
              id="travel-guide"
              className="flex max-h-[min(30rem,calc(100%-2rem))] w-[min(19rem,100%)] animate-[popover-in_180ms_ease-out] flex-col rounded-2xl bg-card p-3 text-ink shadow-[0_4px_16px_rgb(0_0_0/0.25)] motion-reduce:animate-none"
            >
              <div className="flex shrink-0 items-center gap-1 pl-1">
                <p className="min-w-0 flex-1 font-bold break-keep">상대방 찾아가기</p>
                {yarn !== undefined && (
                  <p aria-label={`내 실타래 ${yarn.toLocaleString("ko-KR")}개`} className="flex shrink-0 items-center gap-1 text-[0.9rem] font-bold tabular-nums">
                    <YarnIcon className="size-[18px]" />
                    {yarn.toLocaleString("ko-KR")}
                  </p>
                )}
                <button
                  type="button"
                  aria-label="수단 설명"
                  onClick={() => setGuideHelpOpen(true)}
                  className={cx("-my-1 shrink-0 rounded-full p-1 text-muted hover:text-ink active:opacity-60", TAP_AREA_Y)}
                >
                  <HelpCircleIcon />
                </button>
                <button
                  type="button"
                  aria-label="찾아가기 닫기"
                  onClick={() => setGuideOpen(false)}
                  className={cx("-my-1 shrink-0 rounded-full p-1 text-muted hover:text-ink active:opacity-60", TAP_AREA_Y)}
                >
                  <CloseIcon />
                </button>
              </div>
              <p className="shrink-0 pr-1 pl-1 text-[0.8rem] break-keep text-muted">
                그냥 보낼 수 있고, 도착하면 실타래를 받아요.
                {comingTraveler && ` 지금 출발하면 ${partnerName}님의 ${josa(comingTraveler.name, "과", "와")} 실 위에서 만나요.`}
              </p>
              <TravelerList distanceKm={distanceKm} moving={myMovingTrip?.traveler} rewards={mapState?.rewards} isDisabled={startTripMutation.isPending || claimTripMutation.isPending} onPick={traveler => void pick(traveler)} />
            </section>
          </div>
        )}
        {isGuideHelpOpen && distanceKm !== undefined && (
          <Modal label="수단 설명" title="수단 설명" onClose={() => setGuideHelpOpen(false)}>
            <p className="text-[0.95rem] break-keep text-muted">
              직선으로 {formatDistance(distanceKm)}, 쉬지 않고 간다면 걸리는 시간이에요. 누르면 실타래를 쓰지 않고 바로 출발하고 {partnerName}님 화면에도 보여요. 두 사람의 찾아가기가 실
              위에서 만나면 실타래 {mapState?.meetPoints ?? 20}개를 받아요{mapState?.meetRewardsPerDay ? `(하루 ${mapState.meetRewardsPerDay}번까지)` : ""}.
            </p>
            <p className="mt-2 text-[0.95rem] break-keep text-muted">{rewardRuleText(mapState?.rewards)}</p>
          </Modal>
        )}
        {showsTravelButton && (
          <TravelButton label={comingTrip ? "마주 찾아가기" : "찾아가기"} onPress={openGuide} />
        )}
        {hint === "register" && (
          <MapHint label="내 위치 등록 안내" action="내 위치 등록하기" isRaised={isHintRaised} onAction={() => setRegistering(true)} onClose={() => closeHint("register")}>
            내 위치를 등록하면 {partnerName}님과 이어진 운명의 실이 보이고 찾아가기를 쓸 수 있어요.
          </MapHint>
        )}
        {hint === "invite" && (
          <MapHint label="상대 위치 등록 안내" action="등록해 달라고 알리기" isBusy={askLocationMutation.isPending} isRaised={isHintRaised} onAction={askLocation} onClose={() => closeHint("invite")}>
            {partnerName}님도 위치를 등록하면 운명의 실이 이어져요.
          </MapHint>
        )}
        {hint === "flag" && (
          <MapHint label="깃발 꽂기 안내" action="장소 찾기" isRaised={isHintRaised} onAction={startSearch} onClose={() => closeHint("flag")}>
            아직 꽂은 깃발이 없어요. 장소를 찾거나 지도를 길게 눌러 꽂아 보세요.
          </MapHint>
        )}
        {selectedPlace && picked && isMapReady && !notice && (
          <PlaceCard
            // 다른 자리를 고르면 고치던 이름과 메모를 버리고 새로 띄운다. 같은 자리에 깃발이 꽂혀도 카드는 그대로 둔다.
            key={pickKey(picked)}
            place={selectedPlace}
            color={placeColor(selectedPlace)}
            autoColor={autoColorOf(selectedPlace)}
            today={me.today}
            partnerName={partnerName}
            fullFlags={isFlagsFull ? flagsMax : undefined}
            onColor={recolor}
            onRename={rename}
            onMemo={rememo}
            onMarks={remark}
            onRemove={pullOut}
            onOpenFood={food => setFoodDraft({ id: food.id })}
            onOpenPlay={play => setPlayDraft({ id: play.id })}
            onAddFood={place => setFoodDraft({ place: placeOf(place) })}
            onAddPlay={place => setPlayDraft({ place: placeOf(place) })}
            onAddBucket={place => setBucketPlace({ place: placeOf(place), hasFood: place.foods.length > 0 })}
            onClose={() => setPicked(undefined)}
            onFocus={() => pressPlace(selectedPlace)}
            isWide={isWide}
          />
        )}
        {isMapReady && !notice && !hidesTravel && (isWide || !selectedPlace) && trips.length > 0 && (
          <TripButtons
            trips={trips}
            pace={pace}
            clockOffset={clockOffset}
            meeting={mapState?.meeting ?? null}
            partnerName={partnerName}
            colors={colors}
            followedId={followed}
            onFocus={toggleFollow}
            onClaim={trip => void claim(trip)}
            onFocusMeeting={zoomTo}
            rightInsetRem={selectedPlace ? 0.75 + 0.5 + PLACE_CARD_MAX_REM : showsTravelButton ? (comingTrip ? COMING_BUTTON_INSET_REM : TRAVEL_BUTTON_INSET_REM) : 0.75}
          />
        )}
      </div>
      {/* 지도를 넓게 보이게 나, 운명의 실 거리, 상대를 한 줄에 둔다. 눈과 내 위치 버튼은 그 밑 줄에 두되, 홈 인디케이터를 쓸어 올리다 잘못 누르지 않게 인디케이터 여백 위에 둔다. */}
      <section
        className={cx(
          "flex shrink-0 flex-col border-t border-line bg-paper px-2 pt-1.5",
          showsPositionButtons ? "pb-[max(0.5rem,env(safe-area-inset-bottom))]" : "pb-[calc(0.375rem+env(safe-area-inset-bottom))]",
        )}
      >
        <div className="flex items-center gap-1">
          {people.map(({ who, user, color, location }) => {
            const pin = pins.find(p => p.who === who);
            const isMine = who === "mine";
            // GPS로 지금 위치를 아는 동안은 등록한 곳 대신 지금 있는 곳으로 가서 따라간다.
            const live = isMine ? myPosition : partnerLive;
            const isFollowing = followed === (isMine ? FOLLOW_ME : FOLLOW_PARTNER);
            const isShared = isMine ? isShowingMe : live !== undefined;
            // 내 위치를 아직 등록하지 않았으면 이 칸이 등록하는 길이다. 따라가기는 내 위치 버튼으로 한다. 위치를 보여 주는 동안은 그 표시를 먼저 둔다.
            const needsRegister = isMine && !location && !isShared;
            // 등록해 달라고 알리는 안내를 닫았으면 상대 칸이 그 안내를 다시 여는 길이다.
            const reopensInvite = !isMine && !live && wantedHints.invite && hint !== "invite";
            return (
              <button
                key={who}
                type="button"
                disabled={needsRegister || reopensInvite ? false : !(live ?? pin) || !isMapReady}
                onClick={() => {
                  if (needsRegister) setRegistering(true);
                  else if (reopensInvite) reopenHint("invite");
                  else if (live) pressLive(isMine ? "me" : "partner");
                  else if (pin) pressPin(pin);
                }}
                className={cx(
                  "flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1.5 py-1 enabled:active:bg-line disabled:cursor-default",
                  isMine ? "text-left" : "order-2 flex-row-reverse text-right",
                )}
              >
                {/* 딱지를 겹쳐 띄우지 않고 쌓아서, 사진과 딱지를 합친 덩어리가 줄 가운데에 오고 딱지 넓이만큼 옆 글자를 민다. */}
                <span className="flex shrink-0 flex-col items-center">
                  <Avatar user={user} color={color} size={34} />
                  {weather?.[who] && <WeatherBadge weather={weather[who]} />}
                </span>
                <span className="@container min-w-0 flex-1 leading-tight">
                  <span className={cx("flex items-center gap-1", !isMine && "justify-end")}>
                    <span className="truncate text-[0.75rem] font-bold">{isMine ? "나" : user.nickname}</span>
                    {live ? (
                      <LiveDot color={color} label="GPS 켜짐" />
                    ) : (
                      location && <LineHomeIcon className="size-[0.8rem] shrink-0 text-muted" label="등록한 위치" />
                    )}
                  </span>
                  {needsRegister ? (
                    <span className="flex items-center text-[0.8rem] font-bold break-keep text-thread [&_svg]:size-3.5">
                      내 위치 등록하기
                      <ChevronIcon direction="right" />
                    </span>
                  ) : isShared && (isMine || !isFollowing) ? (
                    <SharingLabel color={color} />
                  ) : isFollowing ? (
                    <span className={cx("flex items-center gap-0.5 text-[0.8rem] font-bold", !isMine && "justify-end")} style={{ color }}>
                      <LineLocateIcon className="size-3 shrink-0" />
                      따라가는 중
                    </span>
                  ) : (
                    <span className={cx("flex items-center text-[0.8rem]", !isMine && "justify-end", !location && "text-muted")}>
                      <span className="truncate">{location?.label ?? "아직 등록 전이에요"}</span>
                      {reopensInvite && (
                        <span className="shrink-0 [&_svg]:size-3.5">
                          <ChevronIcon direction="right" />
                        </span>
                      )}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
          {me.distanceKm != null && (
            <button
              type="button"
              aria-label={`운명의 실 ${formatDistance(me.distanceKm)}, 두 사람이 다 보이게 지도 맞추기`}
              disabled={!isMapReady || Boolean(notice)}
              onClick={resetView}
              className={cx("order-1 shrink-0 rounded-lg px-1.5 py-0.5 text-center leading-tight enabled:active:bg-line", TAP_AREA_Y)}
            >
              <span className="block text-[0.7rem] text-muted">운명의 실</span>
              <span className="block text-[0.9rem] font-bold text-thread">{formatDistance(me.distanceKm)}</span>
            </button>
          )}
        </div>
        {showsPositionButtons && (
          // 버튼은 작게 그리고 누르는 자리만 넓혀서, 넓힌 만큼 위 줄과 서로 사이를 띄워 겹치지 않게 한다.
          <div className="mt-2 flex justify-center gap-4">
            {me.partner && (
              <DoodleButton
                label={isShowingMe ? "위치 공유 멈추기" : "상대에게 내 위치 보여 주기"}
                aria-pressed={isShowingMe}
                aria-busy={locatingFor === "share"}
                onClick={toggleShare}
                fill={isShowingMe ? PRESSED_FILL : undefined}
                className={cx("size-8!", TAP_AREA)}
              >
                <EyeIcon isSlashed={!isShowingMe} className={cx("size-6", locatingFor === "share" && "animate-pulse")} />
              </DoodleButton>
            )}
            <DoodleButton
              label="내 위치 따라가기"
              aria-pressed={followed === FOLLOW_ME}
              aria-busy={locatingFor === "follow"}
              onClick={locate}
              fill={followed === FOLLOW_ME ? PRESSED_FILL : undefined}
              className={cx("size-8!", TAP_AREA)}
            >
              <LocateIcon className={cx("size-6", locatingFor === "follow" && "animate-pulse")} />
            </DoodleButton>
          </div>
        )}
      </section>
      {lookedPins.map(pin => createPortal(<Pin pin={pin} onFocus={() => pressPin(pin)} />, holders[pin.who], pin.who))}
      {maps &&
        map &&
        !notice &&
        !hidesTravel &&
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
          />
        ))}
      {maps &&
        map &&
        !notice &&
        clusters.map(cluster => (
          <PlaceMarker
            key={cluster.lead.key}
            maps={maps}
            map={map}
            place={cluster.lead}
            at={cluster.at ?? cluster.lead}
            color={placeColor(cluster.lead)}
            clusterColors={clusterColorsOf(cluster)}
            today={me.today}
            showsName={showsNames}
            isSelected={cluster.lead.key === selectedPlace?.key}
            isRaised={isRaised(cluster.lead)}
            onPress={() => pressCluster(cluster)}
          />
        ))}
      {maps && map && !notice && tail && <TailMarker maps={maps} map={map} at={tail} x={tail.x} y={tail.y} color={tail.color} />}
      {maps && map && !notice && spot && <SpotMarker maps={maps} map={map} at={spot.at} pulled={pulledSpot} isPending={!spot.place} onPress={reopenSpot} />}
      {maps && map && !notice && usesMyPosition && myPosition && <MyLocationMarker maps={maps} map={map} at={myPosition} heading={myHeading} color={colors.mine} user={me.user} onPress={() => pressLive("me")} />}
      {maps && map && !notice && partnerLive && (
        <MyLocationMarker maps={maps} map={map} at={partnerLive} heading={partnerLive.heading ?? undefined} color={colors.partner} user={me.partner ?? undefined} onPress={() => pressLive("partner")} />
      )}
      {maps && map && !notice && !hidesTravel && mapState?.meeting && pauseMs > 0 && (
        <MeetingHearts maps={maps} map={map} metAt={mapState.meeting.metAt} at={meetingSpot(maps, trips, mapState.meeting)} pauseMs={pauseMs} clockOffset={clockOffset} />
      )}
      {isNative && (
        <NativeMapLayer
          containerRef={containerRef}
          pins={lookedPins}
          hidesThread={hidesTravel}
          spot={spot && { lat: spot.at.lat, lng: spot.at.lng, pulled: pulledSpot }}
          tail={tail}
          places={clusters.map(({ lead: place, others, at = place }) => ({
            id: place.key,
            lat: at.lat,
            lng: at.lng,
            name: placeName(place),
            color: placeColor(place),
            isDone: isPlaceDone(place),
            hasFood: place.foods.length > 0,
            hasPlay: place.plays.length > 0,
            hasSchedule: place.schedules.length > 0,
            isScheduleOver: place.schedules.every(schedule => isScheduleOver(schedule, me.today)),
            hasBucket: place.buckets.length > 0,
            rating: placeRatingOf(place),
            marks: shownMarksOf(place),
            clusterColors: clusterColorsOf({ lead: place, others }),
            showsName: showsNames,
            isSelected: place.key === selectedPlace?.key,
            isRaised: isRaised(place),
          }))}
          me={usesMyPosition && myPosition ? { ...myPosition, user: me.user, color: colors.mine } : undefined}
          heading={myHeading}
          partnerLive={partnerLive && me.partner ? { lat: partnerLive.lat, lng: partnerLive.lng, heading: partnerLive.heading ?? undefined, color: colors.partner, user: me.partner } : undefined}
          trips={hidesTravel ? [] : trips}
          followedTripId={followed}
          pace={pace}
          clockOffset={clockOffset}
          meeting={hidesTravel ? null : (mapState?.meeting ?? null)}
          colors={colors}
          isBlocked={Boolean(completed ?? switching) || isGuideHelpOpen}
          fitTop={fitTop}
          fitBottom={fitBottom}
          onReady={() => setNativeReady(true)}
          onError={handleNativeError}
          onTap={handleNativeTap}
          onPress={handleNativePress}
          onLongPress={at => void pressLong(at)}
          onUnfollow={() => setFollowedId(undefined)}
          onCamera={camera => {
            mapRotation.current = camera.rotation;
            setMapLevel(webLevelOfNative(camera.level));
            if (followedId === FOLLOW_PARTNER && camera.byUser && partnerLive) {
              const drift = metersBetween(camera, partnerLive) / metersPerPixel(webLevelOfNative(camera.level), partnerLive.lat);
              if (drift > PARTNER_DRIFT_PX) setFollowedId(undefined);
            }
          }}
        />
      )}
      {foodDraft && (editingFood || "place" in foodDraft) && (
        <FoodEditor
          // 비슷한 음식을 눌러 다른 음식으로 넘어가면 적던 내용을 버리고 새로 연다.
          key={editingFood?.id ?? "new"}
          item={editingFood ?? null}
          initialPlace={foodDraft.place}
          added={"id" in foodDraft ? foodDraft.eatenAt : undefined}
          items={numberedFoods}
          me={me}
          isSuper={hasPremiumLevel(me.user, "super")}
          onOpen={(food, eatenAt) => setFoodDraft(current => ({ id: food.id, eatenAt, ...(current?.place && { place: current.place }) }))}
          onClose={() => setFoodDraft(undefined)}
          onShowPlace={showFood}
          // 지도에서 추가하거나 고친 음식은 저장하면 그 장소로 옮겨 카드를 띄운다.
          onSaved={food => {
            setSpot(undefined);
            showFood(food);
          }}
        />
      )}
      {playDraft && (editingPlay || "place" in playDraft) && (
        <PlayEditor
          key={editingPlay?.id ?? "new"}
          item={editingPlay ?? null}
          initialPlace={"place" in playDraft ? playDraft.place : undefined}
          me={me}
          canSearchMovies={hasPremiumLevel(me.user, "super")}
          onClose={() => setPlayDraft(undefined)}
          onShowPlace={showPlay}
          onSaved={play => {
            setSpot(undefined);
            showPlay(play);
          }}
        />
      )}
      {bucketPlace && (
        <BucketEditor
          item={null}
          // 지도에서 담는 것은 갈 곳을 고른 것이라 가기를 켜고 그 장소를 채워 둔다.
          initialCategories={["go"]}
          initialPlace={bucketPlace.place}
          canAddFood={!bucketPlace.hasFood}
          onClose={() => setBucketPlace(undefined)}
          onSaved={saved => {
            setSpot(undefined);
            void showBucketFlag(saved);
          }}
        />
      )}
      {searchPicked && (
        <PlaceDialog
          key={`${searchPicked.lat}-${searchPicked.lng}`}
          picked={searchPicked}
          places={places}
          pulledPlaces={pulledPlaces}
          fullFlags={isFlagsFull ? flagsMax : undefined}
          colorOf={placeColor}
          autoColorOf={autoColorOf}
          onPlant={plant}
          onAddFood={place => {
            setSearchPicked(undefined);
            setFoodDraft({ place });
          }}
          onAddPlay={place => {
            setSearchPicked(undefined);
            setPlayDraft({ place });
          }}
          onAddBucket={(place, hasFood) => {
            setSearchPicked(undefined);
            setBucketPlace({ place, hasFood });
          }}
          onShow={showPlace}
          onReplant={replant}
          onDeletePulled={deletePulled}
          partnerName={partnerName}
          onSearchAgain={
            spot?.isPressed
              ? undefined
              : () => {
                  setSearchPicked(undefined);
                  openSearch();
                }
          }
          onClose={() => {
            setSearchPicked(undefined);
            if (spot?.isPressed) setSpot(undefined);
          }}
        />
      )}
      {shareStep === "confirm" && (
        <ConfirmDialog
          title="상대방이 내 위치를 볼 수 있어요"
          description={`지도를 보는 동안 지금 있는 곳과 바라보는 방향이 ${partnerName}님 지도에 실시간으로 보여요. 눈 버튼을 다시 누르거나 지도를 나가면 멈추고, 앱을 바로 닫으면 2분 안에 사라져요.`}
          confirmLabel="보여 주기"
          onConfirm={() => setShareStep("scope")}
          // ConfirmDialog는 onConfirm 다음에 onClose를 불러서, 다음 창으로 넘어간 때는 닫지 않는다.
          onClose={() => setShareStep(step => (step === "confirm" ? undefined : step))}
        />
      )}
      {shareStep === "scope" && (
        <Modal label="위치를 언제 보여 줄까요" onClose={() => setShareStep(undefined)}>
          <h2 className="text-[1.1rem] font-bold">위치를 언제 보여 줄까요?</h2>
          <p className="mt-1 text-[0.9rem] break-keep text-muted">
            한 번만 허용하면 지도를 나갈 때 멈추고 다음에 다시 물어봐요. 지도를 열 때마다 허용하면 다음부터는 묻지 않고 바로 보여 주고, 설정의 내 위치에서 끌 수 있어요.
          </p>
          <div className="mt-4 flex flex-col gap-2">
            <Button variant="thread" onClick={() => startShare(false)}>
              한 번만 허용
            </Button>
            <Button onClick={() => startShare(true)}>지도를 열 때마다 허용</Button>
            <Button variant="ghost" onClick={() => setShareStep(undefined)}>
              허용 안 함
            </Button>
          </div>
        </Modal>
      )}
      {isFlagColorsOpen && (
        <FlagColorSettings saved={mapState?.flagColors} people={colors} myName={me.user.nickname} partnerName={me.partner?.nickname} onClose={() => setFlagColorsOpen(false)} />
      )}
      {isRegistering && (
        <Modal label="내 위치 등록" title="내 위치" onClose={() => setRegistering(false)}>
          <LocationSetting label={me.location?.label} partnerLabel={me.partnerLocation?.label} distanceKm={me.distanceKm} partnerName={me.partner?.nickname} />
        </Modal>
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
