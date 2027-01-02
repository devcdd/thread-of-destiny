import type { TFlagMark } from "@/features/map/api";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { TShownRating } from "@/features/foods/rating";
import type { ILatLng } from "@/shared/api/types";
import type { IMapTrip } from "@/features/map/api";
import { nativeApp, onNativeEvent, supports } from "@/shared/lib/nativeApp";
import { labelAway, meetsAt, ratioBetween, tripMovingMs, tripPaceAt, type IMeetPace } from "@/features/map/travel";
import { headingConeSprite, meetingHeartsSprite, myLocationSprite, meetingPillSprite, pinSprite, placeSprite, spotSprite, spriteHead, tailSprite, tripIconSprite, tripLabelSprite, type ISprite } from "./mapSprites";
import { travelerOf, tripFrame, tripLabel, type IPin, type TMapSpot, type TMeeting } from "@/features/map/mapTrip";
import type { IPulledSpot } from "./MapPlaces";
import { TRAVELER_ICONS } from "./TravelIcons";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import type { IUser } from "@/shared/api/types";

// 앱의 네이티브 카카오 지도(iOS는 NativeMap.swift, Android는 NativeMap.kt)에 무엇을 어디에 그릴지 보낸다.
// 지도는 웹뷰 밑에 깔려서, 이 화면의 지도 칸과 문서 배경이 투명한 동안 비쳐 보인다. 마커의 생김새는 mapSprites가 웹 컴포넌트로 만든다.

// 빠르기가 바뀌거나 만나기 이만큼(ms) 전부터 그때 쓸 그림을 앱이 미리 떠 두게 보낸다.
const SPRITE_AHEAD_MS = 20_000;

/** 폴리라인은 #xxxxxx 꼴의 색만 받아서 테마의 실 색을 계산된 값으로 읽는다 */
const threadColor = () => getComputedStyle(document.documentElement).getPropertyValue("--color-thread").trim();

const rectOf = (element: Element) => {
  const { x, y, width, height } = element.getBoundingClientRect();
  return { x, y, width, height };
};

/** 지도의 한 자리에 그릴 깃발 마커. 깃발과 먹도감 음식이 한자리에 있어도 하나만 보낸다 */
export interface INativePlace {
  /** 누르면 앱이 이 값을 돌려준다 */
  id: string;
  lat: number;
  lng: number;
  name: string;
  color: string;
  /** 다녀온 자리(isPlaceDone)인지 */
  isDone: boolean;
  hasFood: boolean;
  hasPlay: boolean;
  hasSchedule: boolean;
  /** 붙은 일정이 모두 지났는지 */
  isScheduleOver: boolean;
  hasBucket: boolean;
  /** 먹은 음식들의 별점 평균(placeRatingOf) */
  rating: TShownRating | undefined;
  /** 깃발에 단 표시에 저절로 붙는 갔던 곳을 더한 것(shownMarksOf) */
  marks: readonly TFlagMark[];
  /** 가까이 붙어서 이 마커로 묶어 그린 자리들의 색. 묶음이 아니면 비어 있다 */
  clusterColors: readonly string[];
  showsName: boolean;
  isSelected: boolean;
  /** 고르거나 눌러서 펼친 것이라 다른 자리보다 위에 그린다 */
  isRaised: boolean;
}

// 깃발을 따로 받지 못하는 예전 앱에는 깃발을 핀에 섞어 보내고, 누른 것이 깃발인지 이 머리말로 가린다.
export const LEGACY_FLAG_PIN = "flag-";

/** markers로 만드는 층의 그리는 순서. 클수록 위다. 앱이 정한 층은 me 10, pins 20, trips 30, tripLabels 40, meeting 50이라 그 사이에 끼울 수 있다 */
const MARKER_Z = { flag: 0, tail: 1, raised: 2, spot: 5 } as const;

/** 다른 자리보다 위에 그릴 자리를 두는 markers 층. 앱은 한 층 안에서 이미 그린 마커의 순서를 바꾸지 못해서 층을 나눈다. 누르면 앱이 "raised:id"로 알린다 */
export const RAISED_LAYER = "raised";

const TAIL_LAYER = "tail";

/** 고른 곳의 임시 핀을 그리는 markers 층. 누르면 앱이 "spot:spot"으로 알린다 */
export const SPOT_LAYER = "spot";

/** 앱이 카메라가 멈출 때마다 알리는 지금 화면. rotation은 북쪽에서 시계 방향 도다 */
export interface INativeCamera {
  lat: number;
  lng: number;
  level: number;
  rotation: number;
  byUser: boolean;
}

const cameraOf = (payload: Record<string, unknown>): INativeCamera | undefined => {
  const { lat, lng, level, rotation, byUser } = payload;
  if (typeof lat !== "number" || typeof lng !== "number" || typeof level !== "number" || typeof rotation !== "number") return undefined;
  return { lat, lng, level, rotation, byUser: byUser === true };
};

type IProfile = Pick<IUser, "nickname" | "avatarUrl">;

interface INativeMapLayerProps {
  containerRef: RefObject<HTMLDivElement | null>;
  pins: IPin[];
  /** 운명의 실을 꺼서 두 사람 사이 실을 긋지 않고, 두 사람에 맞춰 화면을 옮기지도 않는다 */
  hidesThread: boolean;
  places: INativePlace[];
  /** 고른 마커를 실제 자리에서 비켜 그렸을 때 그 자리를 가리킬 선. lat과 lng은 마커를 그린 자리다. markers를 아는 앱만 그린다 */
  tail: (ILatLng & { x: number; y: number; color: string }) | undefined;
  /** 검색이나 길게 누르기로 고른 곳. markers를 아는 앱만 그린다. 뽑아 둔 자리(pulled)면 바늘 대신 점선 깃발을 그린다 */
  spot: (ILatLng & { pulled?: IPulledSpot }) | undefined;
  /** 기기 위치에 그리는 내 프로필. 위치를 받는 앱에서만 생긴다 */
  me: (ILatLng & { user: IProfile; color: string }) | undefined;
  /** 바라보는 방향(15도 단위). 모르면 부채꼴 없이 점만 그린다 */
  heading: number | undefined;
  /** 상대가 공유한 실시간 위치. 상대 프로필로 그리고, color는 상대 색이다 */
  partnerLive: (ILatLng & { heading: number | undefined; color: string; user: IProfile }) | undefined;
  trips: IMapTrip[];
  /** 왼쪽 아래 알약으로 따라가는 찾아가기. 이것만 가는 동안 이름표를 단다 */
  followedTripId: string | undefined;
  pace: IMeetPace;
  clockOffset: number;
  meeting: TMeeting;
  colors: { mine: string; partner: string };
  /** 지도 칸을 덮는 웹 팝업이 열려 있으면 지도가 터치를 받지 않는다 */
  isBlocked: boolean;
  /** 두 사람을 화면에 맞출 때 위에 둘 여백(px). 뒤로 가기 버튼 밑까지다 */
  fitTop: () => number;
  /** 두 사람을 화면에 맞출 때 아래에 둘 여백(px). 지도 아래를 덮은 알약과 버튼 위까지다. 예전 앱은 모르고 가장자리 여백만 둔다 */
  fitBottom: () => number;
  onReady: () => void;
  onError: (message: string) => void;
  onTap: (id: string) => void;
  /** 마커가 없는 빈 지도를 눌렀다 */
  onPress: () => void;
  /** 마커가 없는 빈 지도를 길게 눌렀다. 길게 누르기를 알리는 앱만 부른다 */
  onLongPress: (at: ILatLng) => void;
  /** 사람이 지도를 끌어서 앱이 수단 따라가기를 멈췄다 */
  onUnfollow: () => void;
  /** 카메라가 멈췄다. mapCamera를 아는 앱만 보낸다 */
  onCamera: (camera: INativeCamera) => void;
}

/** 네이티브 지도에 핀, 실, 깃발, 이동 수단, 만난 자리를 보내고 누른 것을 받는다. 화면에는 아무것도 그리지 않는다 */
export const NativeMapLayer = ({
  containerRef,
  pins,
  hidesThread,
  places,
  tail,
  spot,
  me,
  heading,
  partnerLive,
  trips,
  followedTripId,
  pace,
  clockOffset,
  meeting,
  colors,
  isBlocked,
  fitTop,
  fitBottom,
  onReady,
  onError,
  onTap,
  onPress,
  onLongPress,
  onUnfollow,
  onCamera,
}: INativeMapLayerProps) => {
  const handlers = useRef({ onReady, onError, onTap, onPress, onLongPress, onUnfollow, onCamera, fitTop, fitBottom });
  handlers.current = { onReady, onError, onTap, onPress, onLongPress, onUnfollow, onCamera, fitTop, fitBottom };

  // 다시 들어오면 앱이 show를 받자마자 ready를 보내서, show를 보내는 아래 layout effect보다 먼저 듣는다.
  useLayoutEffect(
    () =>
      onNativeEvent("map", payload => {
        if (payload.event === "ready") handlers.current.onReady();
        else if (payload.event === "error") handlers.current.onError(String(payload.message ?? "지도를 불러오지 못했어요"));
        else if (payload.event === "tap" && typeof payload.id === "string") handlers.current.onTap(payload.id);
        else if (payload.event === "press" && payload.kind === "tap") handlers.current.onPress();
        else if (payload.event === "press" && payload.kind === "long" && typeof payload.lat === "number" && typeof payload.lng === "number")
          handlers.current.onLongPress({ lat: payload.lat, lng: payload.lng });
        else if (payload.event === "unfollow") handlers.current.onUnfollow();
        else if (payload.event === "camera") {
          const camera = cameraOf(payload);
          if (camera) handlers.current.onCamera(camera);
        }
      }),
    [],
  );

  // 지도가 비쳐 보이게 문서 배경을 비우고, 화면을 떠나면 앱의 지도를 치운다.
  useEffect(() => {
    const { documentElement, body } = document;
    documentElement.style.background = "transparent";
    body.style.background = "transparent";
    return () => {
      documentElement.style.background = "";
      body.style.background = "";
      void nativeApp.map({ action: "hide" });
    };
  }, []);

  // 테마나 글꼴을 바꾸면 html 속성과 스타일시트가 바뀌어서, 앱이 마커를 새 모습으로 다시 뜨게 보낸다.
  useEffect(() => {
    let sent = "";
    const send = () => {
      const head = spriteHead();
      const text = JSON.stringify(head);
      if (text === sent) return;
      sent = text;
      void nativeApp.map({ action: "head", ...head });
    };
    send();
    const mutation = new MutationObserver(send);
    mutation.observe(document.documentElement, { attributes: true });
    mutation.observe(document.head, { childList: true, subtree: true, characterData: true });
    const scheme = matchMedia("(prefers-color-scheme: dark)");
    scheme.addEventListener("change", send);
    return () => {
      mutation.disconnect();
      scheme.removeEventListener("change", send);
    };
  }, []);

  // 지도 칸의 자리와 그 위에 뜬 웹 버튼(data-map-block)의 자리. 버튼이 없는 곳을 누르면 앱이 지도로 넘긴다.
  const isBlockedRef = useLatestRef(isBlocked);
  const sentLayout = useRef("");
  const syncLayout = useRef(() => {});
  syncLayout.current = () => {
    const container = containerRef.current;
    if (!container) return;
    const back = container.parentElement?.querySelector("[data-map-logo]");
    const layout = {
      frame: rectOf(container),
      blocks: [...(container.parentElement?.querySelectorAll("[data-map-block]") ?? [])].map(rectOf),
      // 다른 화면이 띄운 팝업도 지도를 덮어서 문서 전체에서 찾는다.
      interactive: !isBlockedRef.current && !document.querySelector("[aria-modal]"),
      // 맨 위 검색창 줄 바로 아래 가운데에 카카오 로고를 둔다.
      logoTop: back ? back.getBoundingClientRect().bottom + 8 : 12,
    };
    const text = JSON.stringify(layout);
    if (text === sentLayout.current) return;
    // 지도를 보던 중에 웹이 새로 뜨면(백그라운드에서 웹뷰가 정리되거나 새 배포로 새로고침) hide를 못 보내서, 앱은 지도가 열려 있는 줄 알고 ready를 다시 보내지 않는다.
    // 처음 보낼 때 hide부터 보내 앱의 상태를 닫힘으로 맞춘다. 이미 닫혀 있으면 앱이 그냥 넘긴다.
    if (!sentLayout.current) void nativeApp.map({ action: "hide" });
    sentLayout.current = text;
    void nativeApp.map({ action: "show", ...layout });
  };
  useLayoutEffect(() => syncLayout.current());
  useEffect(() => {
    const container = containerRef.current;
    if (!container?.parentElement) return;
    const sync = () => syncLayout.current();
    const resize = new ResizeObserver(sync);
    const watch = () => {
      resize.disconnect();
      resize.observe(container);
      container.parentElement?.querySelectorAll("[data-map-block]").forEach(element => resize.observe(element));
    };
    watch();
    // 버튼과 팝업은 생기고 사라져서, 그때마다 지켜볼 것을 다시 고른다.
    const mutation = new MutationObserver(() => {
      watch();
      sync();
    });
    mutation.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", sync);
    return () => {
      resize.disconnect();
      mutation.disconnect();
      window.removeEventListener("resize", sync);
    };
  }, [containerRef]);

  // 두 손가락으로 돌리는 것은 켜고 기울이는 것은 끈다. gestures를 모르는 예전 앱은 앱에 정해 둔 대로 둔다.
  useEffect(() => {
    void supports("mapCamera").then(hasCamera => {
      if (hasCamera) void nativeApp.map({ action: "gestures", rotate: true, rotateZoom: true, tilt: false });
    });
  }, []);

  // 깃발을 어떻게 보낼지. markers를 아는 앱은 웹이 정한 층으로, 그보다 예전 앱은 flags로, 그보다 더 예전 앱은 핀에 섞어 보낸다.
  // 앱에 물어보는 동안은 undefined라 깃발을 보내지 않는다.
  const [flagChannel, setFlagChannel] = useState<"markers" | "flags" | "pins">();
  useEffect(() => {
    void Promise.all([supports("mapMarkers"), supports("mapFlags")]).then(([hasMarkers, hasFlags]) =>
      setFlagChannel(hasMarkers ? "markers" : hasFlags ? "flags" : "pins"),
    );
  }, []);
  const itemsOf = (list: INativePlace[]) => list.map(({ id, lat, lng, isRaised: _, ...look }) => ({ id, lat, lng, rank: 0, sprite: placeSprite(look) }));
  // 고른 마커는 새 그림을 뜨는 동안 사라져 보이지 않게, 고르기 전 모습을 밑에 깔아 둔다. 이름표는 고른 마커의 것과 어긋나서 뺀다.
  const basePlaces =
    flagChannel === "markers" ? places.filter(place => !place.isRaised || place.isSelected).map(place => (place.isSelected ? { ...place, isSelected: false, isRaised: false, showsName: false } : place)) : places;
  const raisedPlaces = places.filter(place => place.isRaised);
  const flagsKey = JSON.stringify(basePlaces);
  const raisedKey = JSON.stringify(raisedPlaces);
  // 예전 앱은 핀을 모두 화면에 넣어 맞춰서, 깃발이 멀리 있으면 처음 화면이 그만큼 넓게 잡힌다.
  const legacyFlagsKey = flagChannel === "pins" ? flagsKey : "";

  // 좌표가 같을 때만 다시 보내서, 앱이 핀을 다시 찍고 화면을 맞추는 일을 줄인다.
  const [first, second] = pins;
  const isApart = second !== undefined && first !== undefined && (first.lat !== second.lat || first.lng !== second.lng);
  const hasThread = isApart && !hidesThread;
  const sceneKey = JSON.stringify([pins.map(pin => [pin.who, pin.lat, pin.lng, pin.color, pin.user.nickname, pin.user.avatarUrl]), threadColor(), hidesThread]);
  // 원이나 캐릭터로 바꿔 그리거나 비와 눈이 오는 것은 생김새만 바뀌어서 화면을 다시 맞추지 않고 핀만 다시 보낸다.
  const lookKey = JSON.stringify(pins.map(pin => [pin.isHome ?? false, pin.character ?? null, pin.portrait ?? null, pin.falling ?? null]));
  const fittedScene = useRef("");
  useEffect(() => {
    const isStacked = second !== undefined && !isApart;
    // 깃발만 바뀌었거나 깃발 모드로 핀을 뺐다 넣을 때는 보던 화면을 그대로 두게 fitTop을 빼고 보낸다.
    const shouldFit = pins.length > 0 && !hidesThread && fittedScene.current !== sceneKey;
    const fit = shouldFit ? { fitTop: handlers.current.fitTop(), fitBottom: handlers.current.fitBottom() } : {};
    if (shouldFit) fittedScene.current = sceneKey;
    void nativeApp.map({
      action: "scene",
      pins: [
        ...pins.map((pin, index) => ({
          id: pin.who,
          lat: pin.lat,
          lng: pin.lng,
          // 좌표가 같으면 사진이 겹쳐서 좌우로 나란히 둔다.
          sprite: pinSprite(pin, isStacked ? 1 - index : 0.5),
        })),
        ...(legacyFlagsKey ? itemsOf(places).map(flag => ({ ...flag, id: LEGACY_FLAG_PIN + flag.id })) : []),
      ],
      thread: hasThread ? { from: { lat: first.lat, lng: first.lng }, to: { lat: second.lat, lng: second.lng } } : null,
      threadColor: threadColor(),
      // 앱은 실을 내 색에서 상대 색으로 이어 칠한다. 예전 앱은 threadColor 하나로 긋는다.
      ...(hasThread && { threadFrom: first.color, threadTo: second.color }),
      ...fit,
    });
    // pins와 places는 그릴 때마다 새 배열이라 바뀐 때를 sceneKey, lookKey, legacyFlagsKey로 가린다.
  }, [sceneKey, lookKey, legacyFlagsKey]);

  // 방향 부채꼴을 따로 받아 지도에서 돌리는 앱인지. 그런 앱은 내 방향을 나침반에서 바로 받아서 웹이 방향마다 그림을 새로 뜨지 않는다.
  // 앱에 물어보는 동안은 undefined라 점을 보내지 않는다.
  const [hasHeadingLayer, setHasHeadingLayer] = useState<boolean>();
  useEffect(() => {
    void supports("mapHeading").then(setHasHeadingLayer);
  }, []);
  const dotOf = (id: string, at: ILatLng & { color: string; user: IProfile }, heading: number | undefined) =>
    hasHeadingLayer
      ? { id, lat: at.lat, lng: at.lng, sprite: myLocationSprite(undefined, at.color, at.user), cone: headingConeSprite(at.color), ...(heading !== undefined && { heading }) }
      : { id, lat: at.lat, lng: at.lng, sprite: myLocationSprite(heading, at.color, at.user) };

  // 위치를 받는 앱만 me를 알아서, 점이 생긴 뒤에만 보낸다.
  const hasMe = useRef(false);
  const meHeading = hasHeadingLayer ? undefined : heading;
  useEffect(() => {
    if (hasHeadingLayer === undefined || (!me && !hasMe.current)) return;
    hasMe.current = Boolean(me);
    void nativeApp.map({ action: "me", at: me ? dotOf("me", me, meHeading) : null });
  }, [hasHeadingLayer, me?.lat, me?.lng, meHeading, me?.color, me?.user.nickname, me?.user.avatarUrl]);

  const hasPartnerLive = useRef(false);
  useEffect(() => {
    if (hasHeadingLayer === undefined || (!partnerLive && !hasPartnerLive.current)) return;
    hasPartnerLive.current = Boolean(partnerLive);
    void nativeApp.map({ action: "me", id: "partner", at: partnerLive ? dotOf("partner", partnerLive, partnerLive.heading) : null });
  }, [hasHeadingLayer, partnerLive?.lat, partnerLive?.lng, partnerLive?.heading, partnerLive?.color, partnerLive?.user.nickname, partnerLive?.user.avatarUrl]);

  useEffect(() => {
    // markers 층의 이름이 flag라서 앱이 누른 깃발을 예전 flags와 같은 "flag:id"로 알린다.
    if (flagChannel === "markers") void nativeApp.map({ action: "markers", layer: "flag", z: MARKER_Z.flag, items: itemsOf(basePlaces) });
    else if (flagChannel === "flags") void nativeApp.map({ action: "flags", items: itemsOf(places) });
    // places는 그릴 때마다 새 배열이라 바뀐 때를 flagsKey로 가린다.
  }, [flagChannel, flagsKey]);

  // 아래 층들은 처음 만들기 전에 빈 층을 보내지 않으려고, 한 번이라도 그린 뒤에만 지우러 보낸다.
  const hasRaised = useRef(false);
  useEffect(() => {
    if (flagChannel !== "markers" || (raisedPlaces.length === 0 && !hasRaised.current)) return;
    hasRaised.current = raisedPlaces.length > 0;
    void nativeApp.map({ action: "markers", layer: RAISED_LAYER, z: MARKER_Z.raised, items: itemsOf(raisedPlaces) });
    // raisedPlaces는 그릴 때마다 새 배열이라 바뀐 때를 raisedKey로 가린다.
  }, [flagChannel, raisedKey]);

  const hasTail = useRef(false);
  const tailKey = JSON.stringify(tail ?? null);
  useEffect(() => {
    if (flagChannel !== "markers" || (!tail && !hasTail.current)) return;
    hasTail.current = Boolean(tail);
    // 지도를 돌리면 실제 자리도 마커 둘레를 돌아서 선도 지도와 같이 돌린다.
    const items = tail
      ? [{ id: TAIL_LAYER, lat: tail.lat, lng: tail.lng, rank: 0, clickable: false, transform: "absoluteRotation", sprite: tailSprite({ x: tail.x, y: tail.y, color: tail.color }) }]
      : [];
    void nativeApp.map({ action: "markers", layer: TAIL_LAYER, z: MARKER_Z.tail, items });
    // tail은 그릴 때마다 새 객체라 바뀐 때를 tailKey로 가린다.
  }, [flagChannel, tailKey]);

  const hasSpot = useRef(false);
  const pulledSpotKey = JSON.stringify(spot?.pulled ?? null);
  useEffect(() => {
    if (flagChannel !== "markers" || (!spot && !hasSpot.current)) return;
    hasSpot.current = Boolean(spot);
    // 점선 깃발도 앱이 그림으로 뜨는 HTML이라 깃발 마커와 같은 그림을 층만 바꿔 보낸다.
    const sprite = spot?.pulled ? placeSprite({ ...spot.pulled, isPulled: true, isSelected: false }) : spotSprite();
    void nativeApp.map({ action: "markers", layer: SPOT_LAYER, z: MARKER_Z.spot, items: spot ? [{ id: SPOT_LAYER, lat: spot.lat, lng: spot.lng, rank: 0, sprite }] : [] });
    // spot.pulled는 그릴 때마다 새 객체라 바뀐 때를 pulledSpotKey로 가린다.
  }, [flagChannel, spot?.lat, spot?.lng, pulledSpotKey]);

  // 빠르기를 이어 가지 못하는 예전 앱은 소식마다 수단을 옮겨서, 부스터처럼 빠를 때는 자주 보내야 덜 끊긴다.
  const [canGlide, setCanGlide] = useState(false);
  useEffect(() => {
    void supports("mapGlide").then(setCanGlide);
  }, []);

  // 실 위를 가는 것은 웹이 계산해서 보내고, 앱은 빠르기가 바뀔 때까지 그 빠르기로 옮긴다.
  useEffect(() => {
    let timer = 0;
    const tick = () => {
      const sentAt = Date.now();
      const now = sentAt + clockOffset;
      let interval = 1000;
      const frames = trips.flatMap(trip => {
        const traveler = travelerOf(trip);
        if (!traveler) return [];
        const other = trips.find(t => t.fromMe !== trip.fromMe);
        const frame = tripFrame(trip, trip.regions, other, pace, now, meeting);
        if (!frame.arrived) {
          // 1분 안에 닿는 것은 남은 시간을 0.1초까지 보여 줘서 자주 보낸다.
          if (Date.parse(trip.arrivesAt) - now < 60_000 || (frame.isBoosting && !canGlide)) interval = Math.min(interval, 100);
          interval = Math.min(interval, Math.max(16, frame.until - now));
        }
        return [{ trip, traveler, other, frame }];
      });
      const prefetch: ISprite[] = [];
      const items = frames.map(({ trip, traveler, other, frame }) => {
        const moving = tripMovingMs(trip, pace);
        const velocity = frame.arrived || frame.isPaused || moving <= 0 ? 0 : (tripPaceAt(trip, pace, now).rate * 1000) / moving;
        const arrivesAt = Date.parse(trip.arrivesAt);
        const legEnd = Math.min(frame.until, arrivesAt);
        // 다음 빠르기를 미리 알면 앱이 빠르기가 바뀌는 때에 이 소식을 기다리지 않고 바로 이어 간다.
        const upcoming = !frame.arrived && moving > 0 && legEnd < arrivesAt ? tripPaceAt(trip, pace, legEnd) : undefined;
        const iconOf = (state: { isPaused: boolean; arrived: boolean; isBoosting: boolean }) =>
          tripIconSprite({ Icon: TRAVELER_ICONS[traveler.id], isFlipped: trip.to.lng < trip.from.lng, ...state });
        // 부스터는 5초뿐이라 빠르기가 바뀐 뒤에 그림을 새로 뜨면 그동안 앞 그림이 남는다.
        if (!frame.arrived && legEnd - now <= SPRITE_AHEAD_MS && (upcoming || legEnd >= arrivesAt)) {
          prefetch.push(iconOf({ isPaused: upcoming?.rate === 0, arrived: !upcoming, isBoosting: !!upcoming && upcoming.rate > 1 }));
        }
        const away = frame.isOtherAhead === undefined || !other ? undefined : labelAway(trip.from, trip.to, frame.isOtherAhead ? 0 : 1, frame.isOtherAhead ? 1 : 0);
        const color = trip.fromMe ? colors.mine : colors.partner;
        return {
          id: trip.id,
          from: trip.from,
          to: trip.to,
          ratio: frame.ratio,
          velocity,
          interval,
          // 이 빠르기가 맞는 ms. 멈추거나 부스터를 쓰기 시작하는 때까지다.
          hold: Math.max(0, legEnd - now),
          next: upcoming ? { velocity: (upcoming.rate * 1000) / moving, hold: Math.min(upcoming.until, arrivesAt) - legEnd } : null,
          icon: iconOf({ isPaused: frame.isPaused, arrived: frame.arrived, isBoosting: frame.isBoosting }),
          // 가는 동안의 이름표는 지도를 가려서, 왼쪽 아래 알약으로 따라갈 때만 단다.
          label: frame.isPaused || !(frame.arrived || trip.id === followedTripId) ? null : tripLabelSprite({ parts: tripLabel(trip.fromMe, traveler.name, frame), color, away, isClaim: frame.arrived && trip.fromMe }),
        };
      });
      let hearts: { at: TMapSpot; label: ISprite; hearts: ISprite } | null = null;
      let isMeetingAhead = false;
      if (meeting && pace.pauseMs > 0) {
        const metAt = Date.parse(meeting.metAt);
        const end = metAt + pace.pauseMs;
        if (now >= metAt && now < end) {
          // 서버는 만난 자리를 위도와 경도로 따로 나눠 적어서, 실 위의 몫으로 바꿔 앱이 실 위에 놓게 한다.
          const trip = trips.find(candidate => meetsAt(candidate, meeting));
          const at = trip ? { from: trip.from, to: trip.to, ratio: ratioBetween(trip.from, trip.to, meeting.at) } : meeting.at;
          hearts = { at, label: meetingPillSprite((end - now) / 1000), hearts: meetingHeartsSprite() };
          interval = Math.min(interval, 1000, end - now);
        } else if (now < metAt) {
          isMeetingAhead = true;
          interval = Math.min(interval, metAt - now);
          if (metAt - now <= SPRITE_AHEAD_MS) prefetch.push(meetingHeartsSprite(), meetingPillSprite(pace.pauseMs / 1000));
        }
      }
      // 앱은 바쁠 때 늦게 받아도 sentAt(기기 시계)부터 지난 만큼 수단을 앞으로 당긴다.
      void nativeApp.map({ action: "trips", items, meeting: hearts, prefetch, sentAt });
      if (frames.some(({ frame }) => !frame.arrived) || hearts || isMeetingAhead) timer = window.setTimeout(tick, Math.min(interval, 2 ** 31 - 1));
    };
    tick();
    return () => clearTimeout(timer);
  }, [trips, followedTripId, pace, clockOffset, meeting, colors.mine, colors.partner, canGlide]);

  return null;
};
