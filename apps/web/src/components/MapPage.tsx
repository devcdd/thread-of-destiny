import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ILocation, IMe, IUser } from "../api";
import { formatDistance } from "../distance";
import { formatTravelTime, TRAVELERS, travelSeconds, type ITraveler, type TTravelerId } from "../travel";
import { loadKakaoMaps, type IKakaoMap, type IKakaoMaps, type IKakaoShape } from "../kakaoMap";
import { usePageScrollLock } from "../pageScrollLock";
import { goBackOr } from "./PageHeader";
import { QuestionIcon, TRAVELER_ICONS } from "./TravelIcons";
import { Avatar, BackIcon, Button, cx } from "./ui";

const goBack = goBackOr("/settings");

// 두 사람이 아주 가까워도 동네가 보이게 이보다 더 확대해서 시작하지 않는다. 카카오 지도의 확대 단계 4는 축척 100m쯤이다.
const CLOSEST_LEVEL = 4;
// 아래 목록에서 한 사람을 누르면 이 단계(축척 50m쯤)로 확대해서 그 사람에게 간다.
const FOCUS_LEVEL = 3;
const PIN_SIZE = 48;
// 두 사람을 화면에 맞출 때 프로필 사진이 가장자리에 잘리지 않게 두는 여백(px)
const EDGE = PIN_SIZE / 2 + 24;
const FALLBACK_THREAD = "#c4463c";

type TWho = "mine" | "partner";

interface IPin {
  who: TWho;
  user: IUser;
  color: string;
  lat: number;
  lng: number;
}

interface ITrip {
  traveler: ITraveler;
  /** 출발한 때(ms). 같은 것을 다시 눌러도 이 값이 바뀌어서 처음부터 다시 간다 */
  startedAt: number;
}

// 거북이는 한 달 넘게 걸려서, 화면을 닫았다 열어도 이어서 가게 출발한 때를 기기에 남긴다.
const tripStorageKey = (userId: string) => `tod.mapTrip.${userId}`;

const loadTrip = (userId: string): ITrip | undefined => {
  try {
    const stored = JSON.parse(localStorage.getItem(tripStorageKey(userId)) ?? "null") as { travelerId?: TTravelerId; startedAt?: number } | null;
    const traveler = TRAVELERS.find(t => t.id === stored?.travelerId);
    return traveler && typeof stored?.startedAt === "number" ? { traveler, startedAt: stored.startedAt } : undefined;
  } catch {
    return undefined;
  }
};

const saveTrip = (userId: string, trip: ITrip) => {
  try {
    localStorage.setItem(tripStorageKey(userId), JSON.stringify({ travelerId: trip.traveler.id, startedAt: trip.startedAt }));
  } catch {
    // 저장소가 막힌 브라우저에서는 이 화면에 있는 동안만 간다.
  }
};

const errorText = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));

// 폴리라인은 #xxxxxx 꼴의 색만 받아서 테마의 실 색을 계산된 값으로 읽는다.
const threadColor = () => {
  const color = getComputedStyle(document.documentElement).getPropertyValue("--color-thread").trim();
  return /^#[0-9a-f]{6}$/i.test(color) ? color : FALLBACK_THREAD;
};

const Pin = ({ pin }: { pin: IPin }) => (
  <span className="block rounded-full p-0.5 shadow-[0_2px_8px_rgb(0_0_0/0.35)]" style={{ background: pin.color }}>
    <Avatar user={pin.user} color={pin.color} size={PIN_SIZE} />
  </span>
);

// 실 위를 가는 것. 머리 위에 남은 시간을 띄우고, 상대가 왼쪽에 있으면 왼쪽을 보게 뒤집는다.
const Traveler = ({ trip, distanceKm, remaining, flip }: { trip: ITrip; distanceKm: number; remaining: number; flip: boolean }) => {
  const Icon = TRAVELER_ICONS[trip.traveler.id];
  const arrived = remaining <= 0;
  return (
    <div className="relative">
      {/* 상자의 크기는 아이콘만으로 정해서, 아이콘 한가운데가 실 위의 좌표에 놓이게 한다. */}
      <span className="absolute bottom-full left-1/2 mb-0.5 -translate-x-1/2 rounded-full bg-card px-2 py-0.5 text-[0.75rem] font-bold whitespace-nowrap text-ink shadow-[0_1px_4px_rgb(0_0_0/0.3)]">
        {arrived
          ? `도착! ${formatTravelTime(travelSeconds(distanceKm, trip.traveler.kmh))} 걸렸어요`
          : `${trip.traveler.name} · ${formatTravelTime(remaining)} 남음`}
      </span>
      {/* 뒤집기와 갸우뚱을 한 요소에 주면 transform이 서로 덮어써서 감싸는 요소에 따로 준다. */}
      <span className={cx("block", !arrived && "animate-[travel-wobble_0.7s_ease-in-out_infinite]")}>
        <Icon className={cx("block size-12 drop-shadow-[0_1px_2px_rgb(0_0_0/0.35)]", flip && "-scale-x-100")} />
      </span>
    </div>
  );
};

/** 두 사람이 등록한 위치를 카카오 지도에 프로필 사진으로 찍어 보여 준다. 화면 전체를 쓰려고 하단 탭을 숨긴다 */
export const MapPage = ({ me, colors }: { me: IMe; colors: { mine: string; partner: string } }) => {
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
  const [holders] = useState(() => ({ mine: document.createElement("div"), partner: document.createElement("div"), trip: document.createElement("div") }));
  const fitRef = useRef<() => void>(undefined);
  const [isGuideOpen, setGuideOpen] = useState(false);
  const [trip, setTrip] = useState(() => loadTrip(me.user.id));
  // 도착까지 남은 시간(초). 마커를 옮길 때마다 같이 줄인다.
  const [remaining, setRemaining] = useState(Infinity);

  const load = useCallback(() => {
    setError(undefined);
    loadKakaoMaps().then(setMaps, (reason: unknown) => setError(errorText(reason)));
  }, []);
  useEffect(load, [load]);

  // 상대가 위치를 바꿔서 좌표가 달라졌을 때만 마커를 다시 찍고 화면을 맞춘다.
  const spots = pins.map(pin => `${pin.who}:${pin.lat},${pin.lng}`).join("|");
  useEffect(() => {
    const container = containerRef.current;
    const [first, second] = pins;
    if (!maps || !container || !first) return;
    const points = pins.map(pin => new maps.LatLng(pin.lat, pin.lng));
    const map = (mapRef.current ??= new maps.Map(container, { center: points[0]!, level: CLOSEST_LEVEL }));
    const isApart = second !== undefined && (first.lat !== second.lat || first.lng !== second.lng);
    // 좌표가 같으면 사진이 겹쳐서 좌우로 나란히 둔다.
    const isStacked = second !== undefined && !isApart;
    const shapes: IKakaoShape[] = pins.map(
      (pin, index) =>
        new maps.CustomOverlay({ map, position: points[index]!, content: holders[pin.who], xAnchor: isStacked ? 1 - index : 0.5, yAnchor: 0.5, zIndex: 2 }),
    );
    if (isApart) {
      shapes.push(new maps.Polyline({ map, path: points, strokeWeight: 3, strokeColor: threadColor(), strokeOpacity: 0.9, strokeStyle: "solid" }));
      const bounds = new maps.LatLngBounds();
      points.forEach(point => bounds.extend(point));
      const fit = () => {
        const top = (backRef.current?.getBoundingClientRect().bottom ?? 0) + EDGE;
        // 두 사람 사이 거리에 맞춰 둘 다 보이는 확대 단계를 고른다.
        map.setBounds(bounds, top, EDGE, EDGE, EDGE);
        // 가운데를 붙잡고 줄여야 위쪽 여백 때문에 올려 둔 중심이 밀리지 않는다.
        if (map.getLevel() < CLOSEST_LEVEL) {
          map.setLevel(CLOSEST_LEVEL, { anchor: new maps.LatLng((first.lat + second.lat) / 2, (first.lng + second.lng) / 2) });
        }
      };
      fit();
      fitRef.current = fit;
    } else {
      fitRef.current = undefined;
      map.setLevel(CLOSEST_LEVEL);
      map.setCenter(points[0]!);
    }
    return () => shapes.forEach(shape => shape.setMap(null));
    // pins는 그릴 때마다 새 배열이라 좌표를 이어 붙인 spots로 바뀐 때를 가린다.
  }, [maps, spots, holders]);

  // 글꼴이 늦게 들어오면 아래 칸 높이가 바뀌면서 지도 칸도 달라져서, 그때 타일을 다시 채운다.
  useEffect(() => {
    const container = containerRef.current;
    if (!maps || !container) return;
    const observer = new ResizeObserver(() => mapRef.current?.relayout());
    observer.observe(container);
    return () => observer.disconnect();
  }, [maps]);

  const mine = pins.find(pin => pin.who === "mine");
  const partner = pins.find(pin => pin.who === "partner");
  const distanceKm = me.distanceKm ?? undefined;
  const canTravel = maps !== undefined && mine !== undefined && partner !== undefined && distanceKm !== undefined && distanceKm > 0;

  // 고른 것이 실제 빠르기 그대로 내 위치에서 실을 따라 상대에게 간다. 출발한 때부터 지난 시간으로 자리를 정한다.
  useEffect(() => {
    const map = mapRef.current;
    if (!maps || !map || !trip || !mine || !partner || distanceKm === undefined) return;
    const total = travelSeconds(distanceKm, trip.traveler.kmh);
    const at = (t: number) => new maps.LatLng(mine.lat + (partner.lat - mine.lat) * t, mine.lng + (partner.lng - mine.lng) * t);
    const overlay = new maps.CustomOverlay({ map, position: at(0), content: holders.trip, xAnchor: 0.5, yAnchor: 0.5, zIndex: 3 });
    let frame = 0;
    let timer = 0;
    const step = () => {
      const elapsed = (Date.now() - trip.startedAt) / 1000;
      const t = Math.min(1, elapsed / total);
      overlay.setPosition(at(t));
      setRemaining(Math.max(0, total - elapsed));
      if (t >= 1) return;
      // 몇 분 안에 닿는 것은 매 프레임 움직이고, 오래 걸리는 것은 1초마다 옮겨도 화면에서 차이가 없다.
      if (total <= 120) frame = requestAnimationFrame(step);
      else timer = window.setTimeout(step, 1000);
    };
    step();
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      overlay.setMap(null);
    };
    // mine, partner는 그릴 때마다 새 객체라 좌표를 이어 붙인 spots로 바뀐 때를 가린다.
  }, [maps, trip, spots, distanceKm, holders]);

  const startTrip = (traveler: ITraveler) => {
    setGuideOpen(false);
    const next = { traveler, startedAt: Date.now() };
    saveTrip(me.user.id, next);
    setTrip(next);
    fitRef.current?.();
  };

  const focus = (pin: IPin) => {
    const map = mapRef.current;
    if (!maps || !map) return;
    const point = new maps.LatLng(pin.lat, pin.lng);
    if (map.getLevel() > FOCUS_LEVEL) map.setLevel(FOCUS_LEVEL, { anchor: point });
    map.panTo(point);
  };

  let notice: string | undefined;
  if (pins.length === 0) notice = "위치를 등록하면 지도에 보여요";
  else if (error) notice = error;
  else if (!maps) notice = "지도를 불러오는 중이에요";

  return (
    <main className="mx-auto flex h-dvh max-w-3xl flex-col overflow-hidden">
      <div className="relative min-h-0 flex-1 bg-line">
        {/* 카카오 지도가 안에서 쓰는 z-index가 뒤로 가기 버튼 위로 올라오지 않게 따로 쌓는다. */}
        {/* SDK가 이 요소의 position을 바꿔도 크기가 남게 absolute 대신 부모 크기를 그대로 받는다. */}
        <div ref={containerRef} className="isolate size-full" />
        {notice && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-paper px-6 text-center text-[0.9rem] text-muted">
            <p className="break-keep">{notice}</p>
            {error && pins.length > 0 && (
              <Button variant="primary" onClick={load}>
                다시 시도
              </Button>
            )}
          </div>
        )}
        <button
          ref={backRef}
          type="button"
          aria-label="뒤로"
          onClick={goBack}
          className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-3 z-10 flex size-10 items-center justify-center rounded-full bg-card text-ink shadow-[0_2px_8px_rgb(0_0_0/0.25)] active:opacity-60"
        >
          <BackIcon />
        </button>
        {canTravel && !notice && (
          <>
            {isGuideOpen && (
              <section
                id="travel-guide"
                className="absolute right-3 bottom-[4.25rem] z-10 w-[min(19rem,calc(100%-1.5rem))] rounded-2xl bg-card p-3 text-ink shadow-[0_4px_16px_rgb(0_0_0/0.25)]"
              >
                <p className="px-1 font-bold">상대에게 가려면 얼마나 걸릴까요?</p>
                <p className="px-1 text-[0.8rem] text-muted">직선으로 {formatDistance(distanceKm)}, 쉬지 않고 간다면요. 누르면 출발해요.</p>
                <ul className="mt-2 flex flex-col">
                  {TRAVELERS.map(traveler => {
                    const Icon = TRAVELER_ICONS[traveler.id];
                    return (
                      <li key={traveler.id}>
                        <button
                          type="button"
                          onClick={() => startTrip(traveler)}
                          className="flex w-full items-center gap-2.5 rounded-xl px-1 py-1 text-left active:bg-line"
                        >
                          {/* 아이콘 선이 검정이라 어두운 테마의 카드 위에서도 보이게 밝은 바탕을 깐다. */}
                          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#fff6ec]">
                            <Icon className="size-9" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-bold">{traveler.name}</span>
                            <span className="block truncate text-[0.75rem] text-muted">{traveler.note}</span>
                          </span>
                          <span className="shrink-0 font-bold text-thread">{formatTravelTime(travelSeconds(distanceKm, traveler.kmh))}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
            <button
              type="button"
              aria-label="상대에게 가는 데 걸리는 시간"
              aria-expanded={isGuideOpen}
              aria-controls="travel-guide"
              onClick={() => setGuideOpen(open => !open)}
              className="absolute right-3 bottom-3 z-10 flex size-12 items-center justify-center rounded-full bg-card shadow-[0_2px_8px_rgb(0_0_0/0.25)] active:opacity-60"
            >
              <QuestionIcon className="size-10" />
            </button>
          </>
        )}
      </div>
      <section className="shrink-0 border-t border-line bg-paper px-5 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <ul className="flex flex-col gap-1">
          {people.map(({ who, user, color, location }) => {
            const pin = pins.find(p => p.who === who);
            return (
              <li key={who}>
                <button
                  type="button"
                  disabled={!pin || !maps}
                  onClick={() => pin && focus(pin)}
                  className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-1 text-left enabled:active:bg-line disabled:cursor-default"
                >
                  <Avatar user={user} color={color} size={32} />
                  <span className="max-w-[40%] shrink-0 truncate font-bold">{who === "mine" ? "나" : user.nickname}</span>
                  <span className={cx("min-w-0 flex-1 truncate text-right", !location && "text-muted")}>{location?.label ?? "아직 등록하지 않았어요"}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {me.distanceKm != null && (
          <p className="mt-3 border-t border-line pt-3 text-right text-[0.85rem] text-muted">
            운명의 실 <span className="font-bold text-thread">{formatDistance(me.distanceKm)}</span>
          </p>
        )}
      </section>
      {pins.map(pin => createPortal(<Pin pin={pin} />, holders[pin.who], pin.who))}
      {trip &&
        distanceKm !== undefined &&
        createPortal(
          <Traveler trip={trip} distanceKm={distanceKm} remaining={remaining} flip={partner !== undefined && mine !== undefined && partner.lng < mine.lng} />,
          holders.trip,
          "trip",
        )}
    </main>
  );
};
