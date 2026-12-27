import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as TReactPointerEvent } from "react";
import { drawFrame, type IFrame, type IFrameSlot, type IFrameText, type TLayoutId } from "@/features/booth/frames";
import type { IBoothPhoto } from "@/features/booth/photos";
import { coverRect, DEFAULT_PLACEMENT, type IPlacement } from "@/features/booth/placement";
import { cx } from "@/shared/ui/ui";

/** 이만큼 넘게 움직여야 끌기로 보고, 그보다 적으면 누른 것으로 본다(화면 px) */
const DRAG_START = 6;

export const GRAY_MATRIX = ".36 .58 .12 0 .02 .36 .58 .12 0 .02 .36 .58 .12 0 .02 0 0 0 1 0";

/** 상자 안에 비율을 지켜 가장 크게 들어가는 크기. 상자를 재기 전에는 0이다 */
const useFitSize = (aspect: number, max?: { w: number; h: number }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => {
    if (max) return;
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => entry && setBox({ w: entry.contentRect.width, h: entry.contentRect.height }));
    observer.observe(element);
    return () => observer.disconnect();
  }, [max]);
  const area = max ?? box;
  const w = Math.min(area.w, area.h * aspect);
  return { ref, w, h: w / aspect };
};

interface IBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 프레임 키트가 사용자 글로 표시한 줄을 모두 감싸는 상자(프레임 좌표). 돌리거나 옮긴 묶음 안에 있어도 화면 행렬로 되돌려 잰다 */
const userTextBoxOf = (svg: SVGSVGElement): IBox | undefined => {
  const toSvg = svg.getScreenCTM()?.inverse();
  if (!toSvg) return undefined;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const element of svg.querySelectorAll<SVGGraphicsElement>('[data-text="user"]')) {
    const box = element.getBBox();
    const toScreen = element.getScreenCTM();
    if (!toScreen || box.width === 0) continue;
    const matrix = toSvg.multiply(toScreen);
    const corners = [new DOMPoint(box.x, box.y), new DOMPoint(box.x + box.width, box.y), new DOMPoint(box.x, box.y + box.height), new DOMPoint(box.x + box.width, box.y + box.height)];
    for (const corner of corners) {
      const p = corner.matrixTransform(matrix);
      [x0, y0, x1, y1] = [Math.min(x0, p.x), Math.min(y0, p.y), Math.max(x1, p.x), Math.max(y1, p.y)];
    }
  }
  return x1 > x0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : undefined;
};

/** 글자 상자 둘레에 여백을 두고 프레임 밖으로 나가지 않게 자른다. 너무 납작하면 위아래를 늘려 글자 주변 꾸밈도 조금 보이게 한다 */
const zoomBoxOf = (text: IBox, frame: { w: number; h: number }): IBox => {
  const pad = Math.max(text.h * 0.5, 30);
  const w = Math.min(frame.w, text.w + pad * 2);
  const h = Math.min(frame.h, Math.max(text.h + pad * 2, w / 3.2));
  const x = Math.min(Math.max(0, text.x + text.w / 2 - w / 2), frame.w - w);
  const y = Math.min(Math.max(0, text.y + text.h / 2 - h / 2), frame.h - h);
  return { x, y, w, h };
};

/** 두 번 누른 것으로 보는 간격(ms) */
const DOUBLE_TAP = 320;

interface IPoint {
  x: number;
  y: number;
}

/** 칸 하나를 누른 손가락들. 두 손가락이면 벌리고 오므려 크기를 바꾸고, 한 손가락이면 끌어서 옮긴다 */
interface IGesture {
  index: number;
  points: Map<number, IPoint>;
  start: IPoint;
  last: IPoint;
  isDragging: boolean;
  /** 두 손가락을 댄 때의 거리와 크기. 한 손가락을 떼면 끝나고 남은 손가락으로는 다시 끌지 않는다 */
  pinch?: { distance: number; zoom: number };
  isPinchOver: boolean;
}

const distanceOf = (points: Map<number, IPoint>) => {
  const [a, b] = [...points.values()];
  return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
};

const middleOf = (points: Map<number, IPoint>) => {
  const all = [...points.values()];
  return { x: all.reduce((sum, p) => sum + p.x, 0) / all.length, y: all.reduce((sum, p) => sum + p.y, 0) / all.length };
};

/**
 * 프레임 한 장의 미리보기. 프레임 뒤판과 앞판 사이에 사진을 끼워 SVG로 그려서, 끌 때 사진 자리만 바꿔 그린다.
 * onCellTap과 onCellPan을 주면 칸을 눌러 고르고 끌어서 사진을 옮길 수 있다. 끄는 동안 화면이 스크롤되지 않는다.
 * onCellZoom을 주면 두 손가락으로 크기를 바꾸고, onCellReset을 주면 두 번 눌러 처음 자리로 돌린다.
 * zoomsText를 켜면 이름과 멘트, 날짜 줄이 있는 자리만 크게 보여 줘서 글꼴을 비교하기 쉽다. 그 줄이 없으면 한 장을 다 보여 준다
 */
export const Sheet = ({
  frame,
  layout,
  tone,
  text,
  cells,
  places,
  srcOf,
  selected,
  showsHoles = false,
  max,
  zoomsText = false,
  className,
  onCellTap,
  onCellPan,
  onCellZoom,
  onCellReset,
}: {
  frame: IFrame;
  layout: TLayoutId;
  tone: number;
  text: IFrameText;
  cells: (IBoothPhoto | null)[];
  places?: IPlacement[];
  srcOf: (photo: IBoothPhoto) => string;
  selected?: number;
  /** 빈칸에 더하기 표시를 그린다 */
  showsHoles?: boolean;
  /** 고정 크기 썸네일이면 그 상자 크기를 준다. 없으면 감싼 상자를 재서 채운다 */
  max?: { w: number; h: number };
  zoomsText?: boolean;
  className?: string;
  onCellTap?: (index: number) => void;
  /** 프레임 좌표로 이만큼 끌었다. 칸이 돌아가 있으면 칸 기준으로 돌려서 준다 */
  onCellPan?: (index: number, dx: number, dy: number, slot: IFrameSlot) => void;
  /** 두 손가락을 댄 때의 크기에 벌린 비율을 곱한 값 */
  onCellZoom?: (index: number, zoom: number) => void;
  onCellReset?: (index: number) => void;
}) => {
  const uid = `s${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const textKey = JSON.stringify(text);
  const drawn = useMemo(
    () => drawFrame(frame, layout, { tone, text, uid }),
    // text는 매번 새 객체라 내용으로 만든 열쇠만 본다.
    [frame, layout, tone, textKey, uid],
  );
  const svgRef = useRef<SVGSVGElement>(null);
  const [textBox, setTextBox] = useState<IBox>();
  const view = zoomsText && textBox ? zoomBoxOf(textBox, drawn) : { x: 0, y: 0, w: drawn.w, h: drawn.h };
  const { ref, w, h } = useFitSize(view.w / view.h, max);
  const hasSvg = w > 0;
  // 글꼴을 다 받으면 글자 폭이 바뀌어서 그때 다시 잰다.
  useLayoutEffect(() => {
    if (!zoomsText) return;
    const measure = () => svgRef.current && setTextBox(userTextBoxOf(svgRef.current));
    measure();
    document.fonts.addEventListener("loadingdone", measure);
    return () => document.fonts.removeEventListener("loadingdone", measure);
  }, [zoomsText, drawn, hasSvg]);
  const gestureRef = useRef<IGesture | undefined>(undefined);
  const lastTapRef = useRef<{ index: number; at: number } | undefined>(undefined);
  const isInteractive = Boolean(onCellTap || onCellPan);

  const toFrame = (dx: number, dy: number, slot: IFrameSlot) => {
    const unit = view.w / w;
    if (!slot.rot) return [dx * unit, dy * unit] as const;
    const a = (-slot.rot * Math.PI) / 180;
    return [(dx * Math.cos(a) - dy * Math.sin(a)) * unit, (dx * Math.sin(a) + dy * Math.cos(a)) * unit] as const;
  };

  const beginDrag = (gesture: IGesture) => {
    gesture.isDragging = true;
    if (selected !== gesture.index) onCellTap?.(gesture.index);
  };

  const handleDown = (event: TReactPointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    const gesture = gestureRef.current;
    if (!gesture) {
      const index = Number((event.target as Element).getAttribute("data-cell"));
      if (!Number.isInteger(index) || !drawn.slots[index]) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      const point = { x: event.clientX, y: event.clientY };
      gestureRef.current = { index, points: new Map([[event.pointerId, point]]), start: point, last: point, isDragging: false, isPinchOver: false };
      return;
    }
    if (gesture.points.size !== 1 || gesture.isPinchOver || !onCellZoom || !cells[gesture.index]) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.points.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (!gesture.isDragging) beginDrag(gesture);
    gesture.pinch = { distance: Math.max(1, distanceOf(gesture.points)), zoom: places?.[gesture.index]?.zoom ?? DEFAULT_PLACEMENT.zoom };
    gesture.last = middleOf(gesture.points);
  };

  const handleMove = (event: TReactPointerEvent<SVGSVGElement>) => {
    const gesture = gestureRef.current;
    if (!gesture || !gesture.points.has(event.pointerId) || gesture.isPinchOver) return;
    gesture.points.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const slot = drawn.slots[gesture.index];
    if (!slot || !cells[gesture.index]) return;
    if (gesture.pinch) {
      onCellZoom?.(gesture.index, (gesture.pinch.zoom * distanceOf(gesture.points)) / gesture.pinch.distance);
    } else if (!gesture.isDragging) {
      if (Math.hypot(event.clientX - gesture.start.x, event.clientY - gesture.start.y) < DRAG_START) return;
      beginDrag(gesture);
    }
    // 두 손가락이면 가운데가 움직인 만큼 같이 옮겨서 손가락 밑의 자리가 따라온다.
    const middle = middleOf(gesture.points);
    const [dx, dy] = toFrame(middle.x - gesture.last.x, middle.y - gesture.last.y, slot);
    gesture.last = middle;
    onCellPan?.(gesture.index, dx, dy, slot);
  };

  const handleUp = (event: TReactPointerEvent<SVGSVGElement>) => {
    const gesture = gestureRef.current;
    if (!gesture || !gesture.points.has(event.pointerId)) return;
    gesture.points.delete(event.pointerId);
    if (gesture.pinch) gesture.isPinchOver = true;
    if (gesture.points.size > 0) return;
    gestureRef.current = undefined;
    if (gesture.isDragging) return;
    const now = performance.now();
    const last = lastTapRef.current;
    if (onCellReset && last?.index === gesture.index && now - last.at < DOUBLE_TAP && cells[gesture.index]) {
      lastTapRef.current = undefined;
      onCellReset(gesture.index);
      return;
    }
    lastTapRef.current = { index: gesture.index, at: now };
    onCellTap?.(gesture.index);
  };

  const handleCancel = (event: TReactPointerEvent<SVGSVGElement>) => {
    const gesture = gestureRef.current;
    if (!gesture?.points.has(event.pointerId)) return;
    gestureRef.current = undefined;
  };

  const isGray = drawn.photo === "gray";
  const holeMark = Math.min(drawn.w, drawn.h) * 0.035;

  return (
    <div ref={max ? undefined : ref} className={cx("flex items-center justify-center", !max && "size-full min-h-0 min-w-0", className)}>
      {w > 0 && (
        <svg
          ref={svgRef}
          viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
          width={w}
          height={h}
          className={cx("block shrink-0", isInteractive && "touch-none select-none")}
          role={isInteractive ? "group" : "img"}
          aria-label={`${frame.name} 프레임`}
          onPointerDown={isInteractive ? handleDown : undefined}
          onPointerMove={isInteractive ? handleMove : undefined}
          onPointerUp={isInteractive ? handleUp : undefined}
          onPointerCancel={isInteractive ? handleCancel : undefined}
        >
          <defs dangerouslySetInnerHTML={{ __html: drawn.defs }} />
          <defs>
            {drawn.slots.map((slot, i) => (
              <clipPath key={i} id={`${uid}-c${i}`}>
                <path d={slot.clip} />
              </clipPath>
            ))}
            {isGray && (
              <filter id={`${uid}-bw`} colorInterpolationFilters="sRGB">
                <feColorMatrix type="matrix" values={GRAY_MATRIX} />
              </filter>
            )}
          </defs>
          <g dangerouslySetInnerHTML={{ __html: drawn.back }} />
          {drawn.slots.map((slot, i) => {
            const photo = cells[i];
            const place = places?.[i] ?? DEFAULT_PLACEMENT;
            const rect = photo && coverRect(slot, photo, place);
            return (
              <g key={i} transform={slot.rot ? `rotate(${slot.rot} ${slot.x + slot.w / 2} ${slot.y + slot.h / 2})` : undefined}>
                <g clipPath={`url(#${uid}-c${i})`}>
                  {photo && rect ? (
                    <image
                      href={srcOf(photo)}
                      x={rect.x}
                      y={rect.y}
                      width={rect.w}
                      height={rect.h}
                      preserveAspectRatio="none"
                      transform={place.flip ? `matrix(-1 0 0 1 ${rect.x * 2 + rect.w} 0)` : undefined}
                      filter={isGray ? `url(#${uid}-bw)` : undefined}
                    />
                  ) : (
                    <>
                      <rect x={slot.x} y={slot.y} width={slot.w} height={slot.h} fill="#ebe8e2" />
                      {showsHoles && (
                        <path
                          d={`M${slot.x + slot.w / 2 - holeMark} ${slot.y + slot.h / 2}h${holeMark * 2}M${slot.x + slot.w / 2} ${slot.y + slot.h / 2 - holeMark}v${holeMark * 2}`}
                          stroke="#a8a299"
                          strokeWidth={holeMark * 0.28}
                          strokeLinecap="round"
                        />
                      )}
                    </>
                  )}
                </g>
              </g>
            );
          })}
          <g dangerouslySetInnerHTML={{ __html: drawn.front }} />
          {isInteractive &&
            drawn.slots.map((slot, i) => (
              <path
                key={i}
                d={slot.clip}
                transform={slot.rot ? `rotate(${slot.rot} ${slot.x + slot.w / 2} ${slot.y + slot.h / 2})` : undefined}
                fill="transparent"
                stroke={selected === i ? "#c4463c" : "none"}
                strokeWidth={(view.w / Math.max(1, w)) * 3}
                strokeDasharray={selected === i ? `${(view.w / Math.max(1, w)) * 7} ${(view.w / Math.max(1, w)) * 5}` : undefined}
                role="button"
                tabIndex={0}
                aria-label={`${i + 1}번 칸${cells[i] ? "" : ", 비어 있음"}`}
                aria-pressed={selected === i}
                data-cell={i}
                className="cursor-pointer outline-none"
                onKeyDown={event => {
                  if (event.key !== "Enter" && event.key !== " ") return;
                  event.preventDefault();
                  onCellTap?.(i);
                }}
              />
            ))}
        </svg>
      )}
    </div>
  );
};
