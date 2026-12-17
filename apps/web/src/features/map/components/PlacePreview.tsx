import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ILatLng } from "@/shared/api/types";
import { loadKakaoMaps, type IKakaoMap, type IKakaoMaps } from "@/shared/lib/kakaoMap";
import { cx } from "@/shared/ui/ui";

// 웹 카카오 지도의 확대 단계 3(축척 50m쯤). 골목과 건물 이름이 보여서 고른 곳이 맞는지 알아볼 수 있다.
const PREVIEW_LEVEL = 3;

const errorText = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));

/** 고른 곳을 찍은 바늘 모양 표시. 바늘 끝이 좌표에 놓인다 */
const PreviewPin = () => (
  <svg viewBox="0 0 32 40" className="block h-10 w-8 drop-shadow-[0_2px_3px_rgb(0_0_0/0.35)]" aria-hidden>
    <path d="M16 39C16 39 3 24.5 3 15.5a13 13 0 0 1 26 0C29 24.5 16 39 16 39Z" fill="#d2453b" stroke="#fff" strokeWidth={2.5} />
    <circle cx="16" cy="15.5" r="5" fill="#fff" />
  </svg>
);

/**
 * 고른 장소를 작은 카카오 지도로 미리 보여 준다. 저장하기 전에 맞는 곳인지 확인하려고 끌고 확대할 수 있다.
 * 곳이 바뀌면 그 자리로 다시 맞춘다
 */
export const PlacePreview = ({ at, label, className }: { at: ILatLng; label: string; className?: string }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [holder] = useState(() => document.createElement("div"));
  const [maps, setMaps] = useState<IKakaoMaps>();
  const [map, setMap] = useState<IKakaoMap>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    let isLive = true;
    loadKakaoMaps().then(
      loaded => isLive && setMaps(loaded),
      (reason: unknown) => isLive && setError(errorText(reason)),
    );
    return () => {
      isLive = false;
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!maps || !container || map) return;
    setMap(new maps.Map(container, { center: new maps.LatLng(at.lat, at.lng), level: PREVIEW_LEVEL }));
    // 지도는 처음 한 번만 만들고, 곳이 바뀌면 아래에서 옮긴다.
  }, [maps]);

  useEffect(() => {
    if (!maps || !map) return;
    const point = new maps.LatLng(at.lat, at.lng);
    map.setLevel(PREVIEW_LEVEL);
    map.setCenter(point);
    const overlay = new maps.CustomOverlay({ map, position: point, content: holder, xAnchor: 0.5, yAnchor: 1 });
    return () => overlay.setMap(null);
  }, [maps, map, holder, at.lat, at.lng]);

  return (
    <div className={cx("relative h-44 overflow-hidden rounded-xl border border-line bg-line", className)}>
      {/* 카카오 지도가 안에서 쓰는 z-index가 모달 위로 올라오지 않게 따로 쌓는다. */}
      <div ref={containerRef} role="img" aria-label={`${label} 위치 미리보기`} className="isolate size-full" />
      {createPortal(<PreviewPin />, holder)}
      {!map && <p className="absolute inset-0 flex items-center justify-center px-4 text-center text-[0.85rem] break-keep text-muted">{error ?? "지도를 불러오는 중이에요"}</p>}
    </div>
  );
};
