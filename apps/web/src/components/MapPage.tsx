import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ILocation, IMe, IUser } from "../api";
import { formatDistance } from "../distance";
import { loadKakaoMaps, type IKakaoMap, type IKakaoMaps } from "../kakaoMap";
import { usePageScrollLock } from "../pageScrollLock";
import { goBackOr } from "./PageHeader";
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
  const [holders] = useState(() => ({ mine: document.createElement("div"), partner: document.createElement("div") }));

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
    const shapes = pins.map(
      (pin, index) =>
        new maps.CustomOverlay({ map, position: points[index]!, content: holders[pin.who], xAnchor: isStacked ? 1 - index : 0.5, yAnchor: 0.5, zIndex: 2 }),
    );
    if (isApart) {
      shapes.push(new maps.Polyline({ map, path: points, strokeWeight: 3, strokeColor: threadColor(), strokeOpacity: 0.9, strokeStyle: "solid" }));
      const bounds = new maps.LatLngBounds();
      points.forEach(point => bounds.extend(point));
      const top = (backRef.current?.getBoundingClientRect().bottom ?? 0) + EDGE;
      // 두 사람 사이 거리에 맞춰 둘 다 보이는 확대 단계를 고른다.
      map.setBounds(bounds, top, EDGE, EDGE, EDGE);
      // 가운데를 붙잡고 줄여야 위쪽 여백 때문에 올려 둔 중심이 밀리지 않는다.
      if (map.getLevel() < CLOSEST_LEVEL) {
        map.setLevel(CLOSEST_LEVEL, { anchor: new maps.LatLng((first.lat + second.lat) / 2, (first.lng + second.lng) / 2) });
      }
    } else {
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
    </main>
  );
};
