import { useEffect, useRef, useState, type PointerEvent as TReactPointerEvent, type RefObject } from "react";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import { haptic } from "@/shared/lib/haptics";
import { keepInView, NO_ZOOM, ZOOM_DOUBLE_TAP, zoomBetween, type IPoint, type ISize, type IZoom } from "@/shared/lib/zoom";

// 두 번 누른 것으로 보는 간격과 거리
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_PX = 30;
// 이보다 오래 눌렀으면 원본을 보려고 누른 것이라 탭으로 세지 않는다.
const TAP_MS = 250;
const TAP_SLOP_PX = 8;
// 손을 뗐을 때 배율이 이보다 작으면 원래 크기로 돌린다.
const SNAP_BACK = 1.05;
const WHEEL_SPEED = 0.0015;

type TGesture = { kind: "pan"; zoom: IZoom; from: IPoint } | { kind: "pinch"; zoom: IZoom; from: IPoint; distance: number };

const middleOf = (a: IPoint, b: IPoint): IPoint => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const distanceOf = (a: IPoint, b: IPoint) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * 옆으로 넘기는 미리보기(stage) 가운데에 놓인 card 크기의 사진을 키운다. 두 손가락으로 벌리거나 두 번 누르거나 휠을 굴리면 커지고, 키운 채로 끌면 옮겨진다.
 * 확대하지 않은 동안 한 손가락은 stage의 가로 스크롤에 맡긴다. 확대한 자리를 옮기거나 벌리기 시작하면 onDrag를 부른다
 */
export const usePreviewZoom = (stageRef: RefObject<HTMLDivElement | null>, card: ISize, onDrag: () => void) => {
  const [zoom, setZoom] = useState<IZoom>(NO_ZOOM);
  // 두 번 누르거나 제자리로 돌아갈 때만 부드럽게 움직인다.
  const [isSettling, setIsSettling] = useState(false);
  const zoomRef = useLatestRef(zoom);
  const cardRef = useLatestRef(card);
  const pointersRef = useRef(new Map<number, IPoint>());
  const gestureRef = useRef<TGesture>(undefined);
  const downRef = useRef<{ at: number; point: IPoint }>(undefined);
  const isTapRef = useRef(false);
  const lastTapRef = useRef<{ at: number; point: IPoint }>(undefined);
  const isZoomed = zoom.scale > 1;

  const put = (next: IZoom, settles = false) => {
    const box = stageRef.current?.getBoundingClientRect();
    if (!box) return;
    const fitted = keepInView(next, cardRef.current, box);
    // 다시 그리기 전에 휠이나 손가락이 또 움직여도 방금 값에서 이어 간다.
    zoomRef.current = fitted;
    setIsSettling(settles);
    setZoom(fitted);
  };
  const reset = () => put(NO_ZOOM, true);
  const centerOf = (): IPoint => {
    const box = stageRef.current!.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  };

  // React는 wheel과 touchmove를 passive로 들어서 막지 못한다.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const handleWheel = (event: WheelEvent) => {
      const current = zoomRef.current;
      // 확대하지 않았을 때 트랙패드로 옆으로 미는 것은 사진을 넘기는 스크롤이다.
      if (current.scale === 1 && !event.ctrlKey && Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      event.preventDefault();
      const at = { x: event.clientX, y: event.clientY };
      // 트랙패드로 벌리면 ctrlKey가 켜진 채로 훨씬 작은 값이 온다.
      put(zoomBetween(current, at, at, current.scale * Math.exp(-event.deltaY * WHEEL_SPEED * (event.ctrlKey ? 6 : 1)), centerOf()));
    };
    const isOurs = (event: TouchEvent) => event.touches.length > 1 || zoomRef.current.scale > 1;
    // 화면 가장자리에서 벌리거나 끌어도 뒤로 가기 넘기기로 올라가지 않게 막는다.
    const handleTouchStart = (event: TouchEvent) => isOurs(event) && event.stopPropagation();
    const handleTouchMove = (event: TouchEvent) => {
      if (!isOurs(event)) return;
      event.stopPropagation();
      if (event.cancelable) event.preventDefault();
    };
    stage.addEventListener("wheel", handleWheel, { passive: false });
    stage.addEventListener("touchstart", handleTouchStart, { passive: true });
    stage.addEventListener("touchmove", handleTouchMove, { passive: false });
    return () => {
      stage.removeEventListener("wheel", handleWheel);
      stage.removeEventListener("touchstart", handleTouchStart);
      stage.removeEventListener("touchmove", handleTouchMove);
    };
  }, []);

  // 손가락 수가 바뀔 때마다 지금 상태에서 제스처를 새로 시작한다.
  const begin = () => {
    const [a, b] = [...pointersRef.current.values()];
    const current = zoomRef.current;
    if (a && b) gestureRef.current = { kind: "pinch", zoom: current, from: middleOf(a, b), distance: Math.max(1, distanceOf(a, b)) };
    else gestureRef.current = a ? { kind: "pan", zoom: current, from: a } : undefined;
  };

  const tap = (point: IPoint) => {
    const last = lastTapRef.current;
    const now = performance.now();
    if (!last || now - last.at > DOUBLE_TAP_MS || distanceOf(last.point, point) > DOUBLE_TAP_PX) {
      lastTapRef.current = { at: now, point };
      return;
    }
    lastTapRef.current = undefined;
    haptic("light");
    if (zoomRef.current.scale > 1) reset();
    else put(zoomBetween(NO_ZOOM, point, point, ZOOM_DOUBLE_TAP, centerOf()), true);
  };

  const onPointerDown = (event: TReactPointerEvent) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const point = { x: event.clientX, y: event.clientY };
    pointersRef.current.set(event.pointerId, point);
    isTapRef.current = pointersRef.current.size === 1;
    if (isTapRef.current) downRef.current = { at: performance.now(), point };
    else onDrag();
    // 확대한 사진을 끌다가 사진 밖으로 나가도 이어서 옮긴다.
    if (zoomRef.current.scale > 1) event.currentTarget.setPointerCapture(event.pointerId);
    begin();
  };

  const onPointerMove = (event: TReactPointerEvent) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    const point = { x: event.clientX, y: event.clientY };
    pointersRef.current.set(event.pointerId, point);
    if (downRef.current && distanceOf(downRef.current.point, point) > TAP_SLOP_PX) isTapRef.current = false;
    const gesture = gestureRef.current;
    const [a, b] = [...pointersRef.current.values()];
    if (gesture?.kind === "pinch" && a && b) {
      put(zoomBetween(gesture.zoom, gesture.from, middleOf(a, b), (gesture.zoom.scale * distanceOf(a, b)) / gesture.distance, centerOf()));
    } else if (gesture?.kind === "pan" && a && gesture.zoom.scale > 1 && !isTapRef.current) {
      onDrag();
      put({ ...gesture.zoom, x: gesture.zoom.x + a.x - gesture.from.x, y: gesture.zoom.y + a.y - gesture.from.y });
    }
  };

  const onPointerEnd = (event: TReactPointerEvent) => {
    if (!pointersRef.current.delete(event.pointerId)) return;
    begin();
    if (pointersRef.current.size > 0) return;
    if (zoomRef.current.scale > 1 && zoomRef.current.scale < SNAP_BACK) reset();
    const down = downRef.current;
    if (event.type === "pointerup" && isTapRef.current && down && performance.now() - down.at < TAP_MS) tap({ x: event.clientX, y: event.clientY });
  };

  return { zoom, isZoomed, isSettling, reset, onPointerDown, onPointerMove, onPointerEnd };
};
