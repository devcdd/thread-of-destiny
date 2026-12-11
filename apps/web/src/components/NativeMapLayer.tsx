import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { IMapTrip } from "../api";
import { nativeApp, onNativeEvent, supports } from "../nativeApp";
import { labelAway, meetsAt, ratioBetween, tripMovingMs, tripPaceAt, type IMeetPace } from "../travel";
import { meetingHeartsSprite, meetingPillSprite, pinSprite, spriteHead, tripIconSprite, tripLabelSprite, type ISprite } from "./mapSprites";
import { travelerOf, tripFrame, tripLabel, type IPin, type TMapSpot, type TMeeting } from "./mapTrip";
import { TRAVELER_ICONS } from "./TravelIcons";

// iOS 앱의 네이티브 카카오 지도(apps/ios/ThreadOfDestiny/NativeMap.swift)에 무엇을 어디에 그릴지 보낸다.
// 지도는 웹뷰 밑에 깔려서, 이 화면의 지도 칸과 문서 배경이 투명한 동안 비쳐 보인다. 마커의 생김새는 mapSprites가 웹 컴포넌트로 만든다.

// 빠르기가 바뀌거나 만나기 이만큼(ms) 전부터 그때 쓸 그림을 앱이 미리 떠 두게 보낸다.
const SPRITE_AHEAD_MS = 20_000;

/** 폴리라인은 #xxxxxx 꼴의 색만 받아서 테마의 실 색을 계산된 값으로 읽는다 */
const threadColor = () => getComputedStyle(document.documentElement).getPropertyValue("--color-thread").trim();

const rectOf = (element: Element) => {
  const { x, y, width, height } = element.getBoundingClientRect();
  return { x, y, width, height };
};

interface INativeMapLayerProps {
  containerRef: RefObject<HTMLDivElement | null>;
  pins: IPin[];
  trips: IMapTrip[];
  pace: IMeetPace;
  clockOffset: number;
  meeting: TMeeting;
  colors: { mine: string; partner: string };
  /** 지도 칸을 덮는 웹 팝업이 열려 있으면 지도가 터치를 받지 않는다 */
  isBlocked: boolean;
  /** 두 사람을 화면에 맞출 때 위에 둘 여백(px). 뒤로 가기 버튼 밑까지다 */
  fitTop: () => number;
  onReady: () => void;
  onError: (message: string) => void;
  onTap: (id: string) => void;
  /** 사람이 지도를 끌어서 앱이 수단 따라가기를 멈췄다 */
  onUnfollow: () => void;
}

/** 네이티브 지도에 핀, 실, 이동 수단, 만난 자리를 보내고 누른 것을 받는다. 화면에는 아무것도 그리지 않는다 */
export const NativeMapLayer = ({ containerRef, pins, trips, pace, clockOffset, meeting, colors, isBlocked, fitTop, onReady, onError, onTap, onUnfollow }: INativeMapLayerProps) => {
  const handlers = useRef({ onReady, onError, onTap, onUnfollow, fitTop });
  handlers.current = { onReady, onError, onTap, onUnfollow, fitTop };

  // 다시 들어오면 앱이 show를 받자마자 ready를 보내서, show를 보내는 아래 layout effect보다 먼저 듣는다.
  useLayoutEffect(
    () =>
      onNativeEvent("map", payload => {
        if (payload.event === "ready") handlers.current.onReady();
        else if (payload.event === "error") handlers.current.onError(String(payload.message ?? "지도를 불러오지 못했어요"));
        else if (payload.event === "tap" && typeof payload.id === "string") handlers.current.onTap(payload.id);
        else if (payload.event === "unfollow") handlers.current.onUnfollow();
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
  const isBlockedRef = useRef(isBlocked);
  isBlockedRef.current = isBlocked;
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
      logoTop: back ? back.getBoundingClientRect().top + 10 : 12,
    };
    const text = JSON.stringify(layout);
    if (text === sentLayout.current) return;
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

  // 좌표가 같을 때만 다시 보내서, 앱이 핀을 다시 찍고 화면을 맞추는 일을 줄인다.
  const [first, second] = pins;
  const isApart = second !== undefined && first !== undefined && (first.lat !== second.lat || first.lng !== second.lng);
  const sceneKey = JSON.stringify([pins.map(pin => [pin.who, pin.lat, pin.lng, pin.color, pin.user.nickname, pin.user.avatarUrl]), threadColor()]);
  useEffect(() => {
    const isStacked = second !== undefined && !isApart;
    void nativeApp.map({
      action: "scene",
      pins: pins.map((pin, index) => ({
        id: pin.who,
        lat: pin.lat,
        lng: pin.lng,
        // 좌표가 같으면 사진이 겹쳐서 좌우로 나란히 둔다.
        sprite: pinSprite(pin, isStacked ? 1 - index : 0.5),
      })),
      thread: isApart ? { from: { lat: first.lat, lng: first.lng }, to: { lat: second.lat, lng: second.lng } } : null,
      threadColor: threadColor(),
      fitTop: handlers.current.fitTop(),
    });
    // pins는 그릴 때마다 새 배열이라 바뀐 때를 sceneKey로 가린다.
  }, [sceneKey]);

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
          label: frame.isPaused ? null : tripLabelSprite({ parts: tripLabel(trip.fromMe, traveler.name, frame), color, away, isClaim: frame.arrived && trip.fromMe }),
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
  }, [trips, pace, clockOffset, meeting, colors.mine, colors.partner, canGlide]);

  return null;
};
