import { useEffect, useId, useMemo, useRef, useState, type PointerEvent as TReactPointerEvent } from "react";
import { drawFrame, type IFrame, type IFrameSlot, type IFrameText, type TLayoutId } from "@/features/booth/frames";
import type { IBoothPhoto } from "@/features/booth/photos";
import { coverRect, DEFAULT_PLACEMENT, type IPlacement } from "@/features/booth/placement";
import { cx } from "@/shared/ui/ui";

/** 이만큼 넘게 움직여야 끌기로 보고, 그보다 적으면 누른 것으로 본다(화면 px) */
const DRAG_START = 6;

const GRAY_MATRIX = ".36 .58 .12 0 .02 .36 .58 .12 0 .02 .36 .58 .12 0 .02 0 0 0 1 0";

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

interface IDrag {
  index: number;
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  isDragging: boolean;
}

/**
 * 프레임 한 장의 미리보기. 프레임 뒤판과 앞판 사이에 사진을 끼워 SVG로 그려서, 끌 때 사진 자리만 바꿔 그린다.
 * onCellTap과 onCellPan을 주면 칸을 눌러 고르고 끌어서 사진을 옮길 수 있다. 끄는 동안 화면이 스크롤되지 않는다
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
  className,
  onCellTap,
  onCellPan,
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
  className?: string;
  onCellTap?: (index: number) => void;
  /** 프레임 좌표로 이만큼 끌었다. 칸이 돌아가 있으면 칸 기준으로 돌려서 준다 */
  onCellPan?: (index: number, dx: number, dy: number, slot: IFrameSlot) => void;
}) => {
  const uid = `s${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const textKey = JSON.stringify(text);
  const drawn = useMemo(
    () => drawFrame(frame, layout, { tone, text, uid }),
    // text는 매번 새 객체라 내용으로 만든 열쇠만 본다.
    [frame, layout, tone, textKey, uid],
  );
  const { ref, w, h } = useFitSize(drawn.w / drawn.h, max);
  const dragRef = useRef<IDrag | undefined>(undefined);
  const isInteractive = Boolean(onCellTap || onCellPan);

  const toFrame = (dx: number, dy: number, slot: IFrameSlot) => {
    const unit = drawn.w / w;
    if (!slot.rot) return [dx * unit, dy * unit] as const;
    const a = (-slot.rot * Math.PI) / 180;
    return [(dx * Math.cos(a) - dy * Math.sin(a)) * unit, (dx * Math.sin(a) + dy * Math.cos(a)) * unit] as const;
  };

  const handleDown = (index: number) => (event: TReactPointerEvent<SVGPathElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { index, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, lastX: event.clientX, lastY: event.clientY, isDragging: false };
  };
  const handleMove = (event: TReactPointerEvent<SVGPathElement>) => {
    const drag = dragRef.current;
    const slot = drag && drawn.slots[drag.index];
    if (!drag || !slot || drag.pointerId !== event.pointerId || !onCellPan || !cells[drag.index]) return;
    if (!drag.isDragging && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < DRAG_START) return;
    if (!drag.isDragging) {
      drag.isDragging = true;
      if (selected !== drag.index) onCellTap?.(drag.index);
    }
    const [dx, dy] = toFrame(event.clientX - drag.lastX, event.clientY - drag.lastY, slot);
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    onCellPan(drag.index, dx, dy, slot);
  };
  const handleUp = (event: TReactPointerEvent<SVGPathElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = undefined;
    if (!drag.isDragging) onCellTap?.(drag.index);
  };

  const isGray = drawn.photo === "gray";
  const holeMark = Math.min(drawn.w, drawn.h) * 0.035;

  return (
    <div ref={max ? undefined : ref} className={cx("flex items-center justify-center", !max && "size-full min-h-0 min-w-0", className)}>
      {w > 0 && (
        <svg
          viewBox={`0 0 ${drawn.w} ${drawn.h}`}
          width={w}
          height={h}
          className={cx("block shrink-0", isInteractive && "touch-none select-none")}
          role={isInteractive ? "group" : "img"}
          aria-label={`${frame.name} 프레임`}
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
                strokeWidth={(drawn.w / Math.max(1, w)) * 3}
                strokeDasharray={selected === i ? `${(drawn.w / Math.max(1, w)) * 7} ${(drawn.w / Math.max(1, w)) * 5}` : undefined}
                role="button"
                tabIndex={0}
                aria-label={`${i + 1}번 칸${cells[i] ? "" : ", 비어 있음"}`}
                aria-pressed={selected === i}
                className="cursor-pointer outline-none"
                onKeyDown={event => {
                  if (event.key !== "Enter" && event.key !== " ") return;
                  event.preventDefault();
                  onCellTap?.(i);
                }}
                onPointerDown={handleDown(i)}
                onPointerMove={handleMove}
                onPointerUp={handleUp}
                onPointerCancel={() => (dragRef.current = undefined)}
              />
            ))}
        </svg>
      )}
    </div>
  );
};
