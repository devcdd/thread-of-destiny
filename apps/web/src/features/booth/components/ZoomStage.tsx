import { useEffect, useRef, useState, type PointerEvent as TReactPointerEvent, type ReactNode, type WheelEvent as TReactWheelEvent } from "react";
import { clampZoom, lerpZoom, NO_SHEET_ZOOM, panZoom, SHEET_ZOOM_DOUBLE_TAP, zoomAround, zoomToBox, type IOffset, type ISheetZoom, type IZoomFit } from "@/features/booth/sheetZoom";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import { haptic } from "@/shared/lib/haptics";
import { cx, TAP_AREA } from "@/shared/ui/ui";
import { textZoomBoxOf, userTextBoxOf } from "./Sheet";

// 두 번 누른 것으로 보는 간격과 거리
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_PX = 30;
// 이만큼 움직이지 않고 뗐으면 누른 것으로 본다.
const TAP_SLOP_PX = 8;
// 손을 뗐을 때 배율이 이보다 작으면 한 장 전체로 돌린다.
const SNAP_BACK = 1.05;
const SETTLE_MS = 220;

interface IClientPoint {
  x: number;
  y: number;
}

interface IStage {
  fit: IZoomFit;
  center: IClientPoint;
}

type TGesture = { kind: "pan"; stage: IStage; start: ISheetZoom; from: IClientPoint } | { kind: "pinch"; stage: IStage; start: ISheetZoom; from: IOffset; distance: number };

const middleOf = (a: IClientPoint, b: IClientPoint) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/**
 * 완성본 미리보기를 두 손가락으로 벌려 키우고, 키운 채로 끌어 옮기고, 두 번 눌러 키우거나 되돌린다. PC에서는 휠로 키운다.
 * 그림을 늘리지 않고 Sheet의 viewBox를 바꿔 그려서 키워도 선명하다. hasText면 이름과 멘트, 날짜 줄로 바로 다가가는 버튼을 둔다.
 * resetKey가 바뀌면 한 장 전체로 돌아온다. 프레임을 바꾸면 같은 비율 자리에 다른 그림이 와서 키운 자리가 뜻을 잃는다
 */
export const ZoomStage = ({ hasText, resetKey, children }: { hasText: boolean; resetKey: string; children: (zoom: ISheetZoom) => ReactNode }) => {
  const [zoom, setZoom] = useState(NO_SHEET_ZOOM);
  const [zoomedKey, setZoomedKey] = useState(resetKey);
  if (zoomedKey !== resetKey) {
    setZoomedKey(resetKey);
    setZoom(NO_SHEET_ZOOM);
  }
  const [hasZoomed, setHasZoomed] = useState(false);
  const zoomRef = useLatestRef(zoom);
  const stageRef = useRef<HTMLDivElement>(null);
  const pointersRef = useRef(new Map<number, IClientPoint>());
  const gestureRef = useRef<TGesture>(undefined);
  const downRef = useRef<IClientPoint>(undefined);
  const hadPinchRef = useRef(false);
  const movedRef = useRef(false);
  const lastTapRef = useRef<{ at: number; point: IClientPoint }>(undefined);
  const frameRef = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frameRef.current), []);
  const isZoomed = zoom.scale > 1.01;
  useEffect(() => {
    if (isZoomed) setHasZoomed(true);
  }, [isZoomed]);

  const svgOf = () => stageRef.current?.querySelector("svg") ?? undefined;
  // Sheet가 확대하지 않았을 때의 크기를 svg에 적어 둔다. 미리보기가 쓸 수 있는 자리는 svg를 감싼 상자다.
  const stageOf = (): IStage | undefined => {
    const svg = svgOf();
    const area = svg?.parentElement?.getBoundingClientRect();
    const w = Number(svg?.dataset.fitW);
    const h = Number(svg?.dataset.fitH);
    if (!area || !w || !h) return undefined;
    return { fit: { w, h, areaW: area.width, areaH: area.height }, center: { x: area.left + area.width / 2, y: area.top + area.height / 2 } };
  };
  const offsetOf = (point: IClientPoint, stage: IStage): IOffset => ({ x: point.x - stage.center.x, y: point.y - stage.center.y });

  const settle = (target: ISheetZoom) => {
    cancelAnimationFrame(frameRef.current);
    const stage = stageOf();
    if (!stage) return;
    const from = zoomRef.current;
    const goal = clampZoom(target, stage.fit);
    const startedAt = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - startedAt) / SETTLE_MS);
      setZoom(lerpZoom(from, goal, 1 - (1 - t) ** 3));
      if (t < 1) frameRef.current = requestAnimationFrame(step);
    };
    frameRef.current = requestAnimationFrame(step);
  };

  // 손가락 수가 바뀔 때마다 지금 상태에서 제스처를 새로 시작한다.
  const begin = () => {
    const [a, b] = [...pointersRef.current.values()];
    const stage = stageOf();
    const start = zoomRef.current;
    if (!stage) gestureRef.current = undefined;
    else if (a && b) gestureRef.current = { kind: "pinch", stage, start, from: offsetOf(middleOf(a, b), stage), distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
    else if (a) gestureRef.current = { kind: "pan", stage, start, from: a };
    else gestureRef.current = undefined;
  };

  const tap = (point: IClientPoint) => {
    const last = lastTapRef.current;
    const now = performance.now();
    if (!last || now - last.at > DOUBLE_TAP_MS || Math.hypot(point.x - last.point.x, point.y - last.point.y) > DOUBLE_TAP_PX) {
      lastTapRef.current = { at: now, point };
      return;
    }
    lastTapRef.current = undefined;
    const stage = stageOf();
    if (!stage) return;
    const at = offsetOf(point, stage);
    haptic("light");
    settle(zoomRef.current.scale > SNAP_BACK ? NO_SHEET_ZOOM : zoomAround(zoomRef.current, stage.fit, at, at, SHEET_ZOOM_DOUBLE_TAP));
  };

  const handleDown = (event: TReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    cancelAnimationFrame(frameRef.current);
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = { x: event.clientX, y: event.clientY };
    pointersRef.current.set(event.pointerId, point);
    if (pointersRef.current.size === 1) {
      downRef.current = point;
      movedRef.current = false;
      hadPinchRef.current = false;
    } else hadPinchRef.current = true;
    begin();
  };

  const handleMove = (event: TReactPointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const down = downRef.current;
    if (down && Math.hypot(event.clientX - down.x, event.clientY - down.y) > TAP_SLOP_PX) movedRef.current = true;
    const gesture = gestureRef.current;
    const [a, b] = [...pointersRef.current.values()];
    if (gesture?.kind === "pinch" && a && b) {
      const scale = (gesture.start.scale * Math.hypot(a.x - b.x, a.y - b.y)) / gesture.distance;
      setZoom(zoomAround(gesture.start, gesture.stage.fit, gesture.from, offsetOf(middleOf(a, b), gesture.stage), scale));
    } else if (gesture?.kind === "pan" && a && gesture.start.scale > 1) setZoom(panZoom(gesture.start, gesture.stage.fit, a.x - gesture.from.x, a.y - gesture.from.y));
  };

  const handleUp = (event: TReactPointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.delete(event.pointerId)) return;
    if (pointersRef.current.size > 0) {
      begin();
      return;
    }
    gestureRef.current = undefined;
    if (hadPinchRef.current) {
      if (zoomRef.current.scale < SNAP_BACK) settle(NO_SHEET_ZOOM);
      return;
    }
    if (!movedRef.current && event.type === "pointerup") tap({ x: event.clientX, y: event.clientY });
  };

  const handleWheel = (event: TReactWheelEvent<HTMLDivElement>) => {
    const stage = stageOf();
    if (!stage) return;
    cancelAnimationFrame(frameRef.current);
    const at = offsetOf({ x: event.clientX, y: event.clientY }, stage);
    const current = zoomRef.current;
    setZoom(zoomAround(current, stage.fit, at, at, current.scale * Math.exp(-event.deltaY * 0.0015)));
  };

  const zoomToText = () => {
    const svg = svgOf();
    const stage = stageOf();
    const frame = { w: Number(svg?.dataset.frameW), h: Number(svg?.dataset.frameH) };
    const text = svg && userTextBoxOf(svg);
    if (!stage || !text || !frame.w || !frame.h) return;
    const box = textZoomBoxOf(text, frame);
    settle(zoomToBox({ x: box.x / frame.w, y: box.y / frame.h, w: box.w / frame.w, h: box.h / frame.h }, stage.fit));
  };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={stageRef}
        className="flex min-h-0 flex-1 touch-none items-center justify-center px-5 pt-3 pb-7 select-none"
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
        onWheel={handleWheel}
        // 화면 가장자리에서 벌려도 뒤로 가기 넘기기로 올라가지 않게 막는다.
        onTouchStart={event => event.stopPropagation()}
        onTouchMove={event => event.stopPropagation()}
      >
        {children(zoom)}
      </div>
      {(isZoomed || hasText) && (
        <div className="absolute top-1 right-4">
          <button
            type="button"
            onClick={() => (isZoomed ? settle(NO_SHEET_ZOOM) : zoomToText())}
            className={cx(TAP_AREA, "rounded-full bg-card/90 px-3 py-1.5 text-[0.8rem] font-bold shadow-[0_0_0_1px_var(--color-line)] active:opacity-70")}
          >
            {isZoomed ? "전체 보기" : "글자 크게"}
          </button>
        </div>
      )}
      {!hasZoomed && <p className="pointer-events-none absolute inset-x-0 bottom-1.5 text-center text-[0.72rem] text-muted">두 번 누르거나 두 손가락으로 벌려 크게 봐요</p>}
    </div>
  );
};
