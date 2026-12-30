import { useRef, type PointerEvent } from "react";

/** 손잡이가 가운데에서 벗어날 수 있는 거리(px) */
const REACH = 38;
/** 이보다 조금 민 것은 손가락 떨림으로 보고 움직이지 않는다 */
const DEAD_ZONE = 7;

/**
 * 만나기에서 내 캐릭터를 모는 조이스틱. onSteer는 방향과 세기를 길이 0부터 1 사이로 넘기고, 손을 떼면 0, 0을 넘긴다.
 * 보지 않고도 잡히게 둘레까지 손가락을 받는다. 둘레를 누르면 조이스틱이 손가락 밑으로 옮겨 온다
 */
export const Joystick = ({ onSteer }: { onSteer: (dx: number, dy: number) => void }) => {
  const baseRef = useRef<HTMLDivElement>(null);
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
    if (baseRef.current) baseRef.current.style.transform = "";
    onSteer(0, 0);
  };

  return (
    <div
      aria-hidden
      className="relative shrink-0 touch-none select-none [-webkit-touch-callout:none] before:absolute before:-top-12 before:-right-2 before:-bottom-10 before:-left-4"
      onPointerDown={event => {
        if (event.button !== 0 || holdRef.current) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const rect = event.currentTarget.getBoundingClientRect();
        const middle = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        const isInside = Math.hypot(event.clientX - middle.x, event.clientY - middle.y) <= rect.width / 2;
        const at = isInside ? middle : { x: event.clientX, y: event.clientY };
        if (baseRef.current) baseRef.current.style.transform = `translate(${(at.x - middle.x).toFixed(1)}px, ${(at.y - middle.y).toFixed(1)}px)`;
        holdRef.current = { id: event.pointerId, ...at };
        move(event);
      }}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <div
        ref={baseRef}
        className="relative size-[7.25rem] rounded-full bg-[radial-gradient(circle_at_50%_42%,rgb(74_47_40/0.2)_0%,rgb(74_47_40/0.42)_68%,rgb(74_47_40/0.52)_100%)] shadow-[inset_0_4px_10px_rgb(46_26_18/0.4),inset_0_-1.5px_0_rgb(255_255_255/0.4),0_0_0_3px_rgb(255_247_234/0.7),0_6px_14px_rgb(46_26_18/0.28)] max-[359px]:size-24"
      >
        <svg viewBox="0 0 100 100" className="absolute inset-0 size-full fill-white/75">
          {[0, 90, 180, 270].map(turn => (
            <path key={turn} d="M50 6.5 55.4 13.6a1 1 0 0 1-.8 1.6h-9.2a1 1 0 0 1-.8-1.6Z" transform={`rotate(${turn} 50 50)`} />
          ))}
        </svg>
        <span ref={knobRef} className="absolute top-1/2 left-1/2 -mt-[1.75rem] -ml-[1.75rem] size-14 rounded-full bg-[radial-gradient(circle_at_36%_26%,#fff_0%,#fff3e0_34%,#f6d3a8_78%,#dba678_100%)] shadow-[inset_0_-3px_5px_rgb(150_88_52/0.35),inset_0_2px_1px_#fff,0_3px_0_#b98058,0_8px_14px_rgb(46_26_18/0.42)]" />
      </div>
    </div>
  );
};
