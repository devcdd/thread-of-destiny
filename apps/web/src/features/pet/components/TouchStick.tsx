import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { createStick, STICK_REACH, type IStickSpot } from "@/features/pet/meet/stick";
import { HUD_ZONE } from "@/features/pet/useHudTray";

/** 가운데가 화면 끝에서 이만큼은 떨어져 그려져야 조이스틱과 끝까지 민 손잡이가 잘리지 않는다 */
const EDGE = STICK_REACH + 26;

const keepInside = (at: number, size: number) => Math.min(Math.max(at, EDGE), Math.max(EDGE, size - EDGE));

/**
 * 만나기 풍경을 덮고 손가락을 받는 칸. 어디를 누르든 그 자리에 조이스틱이 나와서 끄는 쪽으로 걷고, 떼면 사라지며 멈춘다.
 * 톡 누른 것은 onTap으로 넘긴다. 버튼 밑에 깔아서 버튼 위에서 시작한 터치는 받지 않는다.
 * canSteer가 거짓이 되거나 이 칸이 사라지면 손을 뗀 것으로 본다
 */
export const TouchStick = ({
  canSteer,
  onSteer,
  onTap,
  onGrab,
}: {
  canSteer: boolean;
  /** 방향과 세기를 길이 0부터 1 사이로 넘긴다. 손을 떼면 0, 0이다 */
  onSteer: (dx: number, dy: number) => void;
  onTap: (x: number, y: number) => void;
  /** 조이스틱이 나왔을 때 */
  onGrab: () => void;
}) => {
  const zoneRef = useRef<HTMLDivElement>(null);
  const baseRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLSpanElement>(null);
  const handlers = useRef({ canSteer, onSteer, onTap, onGrab });
  useLayoutEffect(() => {
    handlers.current = { canSteer, onSteer, onTap, onGrab };
  });

  const [stick] = useState(() => {
    const draw = (spot: IStickSpot | undefined) => {
      const [zone, base, knob] = [zoneRef.current, baseRef.current, knobRef.current];
      if (!zone || !base || !knob) return;
      if (spot && !base.hasAttribute("data-shown")) handlers.current.onGrab();
      base.toggleAttribute("data-shown", !!spot);
      if (!spot) return;
      base.style.translate = `${keepInside(spot.x, zone.clientWidth).toFixed(1)}px ${keepInside(spot.y, zone.clientHeight).toFixed(1)}px`;
      knob.style.translate = `${spot.dx.toFixed(1)}px ${spot.dy.toFixed(1)}px`;
    };
    return createStick({
      canSteer: () => handlers.current.canSteer,
      onSteer: (dx, dy) => handlers.current.onSteer(dx, dy),
      onTap: (x, y) => handlers.current.onTap(x, y),
      onDraw: draw,
    });
  });

  useLayoutEffect(() => {
    if (!canSteer) stick.drop();
  }, [canSteer, stick]);
  useEffect(() => {
    // 다른 창으로 옮기면 손을 뗐다는 소식이 오지 않는다.
    window.addEventListener("blur", stick.drop);
    return () => {
      window.removeEventListener("blur", stick.drop);
      stick.drop();
    };
  }, [stick]);

  const at = (event: PointerEvent<HTMLDivElement>) => {
    const { left, top } = event.currentTarget.getBoundingClientRect();
    return [event.pointerId, event.clientX - left, event.clientY - top] as const;
  };

  return (
    <div
      ref={zoneRef}
      aria-hidden
      // 펼친 묶음이 있을 때 풍경을 누르면 접기만 하고 걷지 않게, 접는 일을 onTap에서 정한다.
      {...HUD_ZONE}
      className="absolute inset-0 touch-none select-none [-webkit-touch-callout:none]"
      onPointerDown={event => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        stick.down(...at(event));
      }}
      onPointerMove={event => stick.move(...at(event))}
      onPointerUp={event => stick.up(event.pointerId)}
      onPointerCancel={event => stick.cancel(event.pointerId)}
      onLostPointerCapture={event => stick.cancel(event.pointerId)}
      onContextMenu={event => event.preventDefault()}
    >
      <div
        ref={baseRef}
        className="pointer-events-none absolute -top-13 -left-13 size-26 rounded-full bg-[#fdf8f1]/45 opacity-0 shadow-[inset_0_0_0_var(--game-line-width)_var(--game-line-day)] transition-opacity duration-150 data-shown:opacity-100 data-shown:duration-75"
      >
        <svg viewBox="0 0 100 100" className="absolute inset-0 size-full fill-(--game-line-day)">
          {[0, 90, 180, 270].map(turn => (
            <path key={turn} d="M50 6.5 55.4 13.6a1 1 0 0 1-.8 1.6h-9.2a1 1 0 0 1-.8-1.6Z" transform={`rotate(${turn} 50 50)`} />
          ))}
        </svg>
        <span ref={knobRef} className="absolute top-1/2 left-1/2 -mt-6 -ml-6 size-12 rounded-full bg-[color-mix(in_oklab,#ffcf8f_78%,var(--game-fade))] shadow-[inset_0_0_0_var(--game-line-width)_var(--game-line-day),var(--game-drop)]" />
      </div>
    </div>
  );
};
