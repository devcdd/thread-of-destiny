import { useRef, type PointerEvent } from "react";

/** 손잡이가 가운데에서 벗어날 수 있는 거리(px) */
const REACH = 38;
/** 이보다 조금 민 것은 손가락 떨림으로 보고 움직이지 않는다 */
const DEAD_ZONE = 7;

/** 만나기에서 내 캐릭터를 모는 조이스틱. onSteer는 방향과 세기를 길이 0부터 1 사이로 넘기고, 손을 떼면 0, 0을 넘긴다 */
export const Joystick = ({ onSteer }: { onSteer: (dx: number, dy: number) => void }) => {
  const knobRef = useRef<HTMLSpanElement>(null);
  const holdRef = useRef<{ id: number; x: number; y: number }>(undefined);

  const move = (event: PointerEvent<HTMLDivElement>) => {
    const hold = holdRef.current;
    if (!hold || hold.id !== event.pointerId) return;
    const dx = event.clientX - hold.x;
    const dy = event.clientY - hold.y;
    const length = Math.hypot(dx, dy);
    const shown = length > REACH ? REACH / length : 1;
    if (knobRef.current) knobRef.current.style.transform = `translate(${(dx * shown).toFixed(1)}px, ${(dy * shown).toFixed(1)}px)`;
    if (length < DEAD_ZONE) return onSteer(0, 0);
    const power = Math.min(1, length / REACH);
    onSteer((dx / length) * power, (dy / length) * power);
  };

  const release = (event: PointerEvent<HTMLDivElement>) => {
    if (holdRef.current?.id !== event.pointerId) return;
    holdRef.current = undefined;
    if (knobRef.current) knobRef.current.style.transform = "";
    onSteer(0, 0);
  };

  return (
    <div
      aria-hidden
      className="relative size-[7.25rem] touch-none rounded-full border-2 border-[#2d2b28]/55 bg-white/40 shadow-sm backdrop-blur-[2px] select-none [-webkit-touch-callout:none]"
      onPointerDown={event => {
        if (event.button !== 0 || holdRef.current) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const rect = event.currentTarget.getBoundingClientRect();
        holdRef.current = { id: event.pointerId, x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        move(event);
      }}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <span ref={knobRef} className="absolute top-1/2 left-1/2 -mt-[1.625rem] -ml-[1.625rem] size-[3.25rem] rounded-full border-2 border-[#2d2b28] bg-white shadow-sm" />
    </div>
  );
};
