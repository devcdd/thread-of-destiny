import { useRef } from "react";
import { HEIGHT_RANGE } from "@/features/pet/stature";

const MARKS = [140, 160, 180, 200];
/** 손잡이 가운데가 놓이는 자리. 누르는 자리가 44px인 손잡이는 양 끝에서 그 절반만큼 안쪽까지만 간다 */
const leftOf = (height: number) => `calc(1.375rem + (100% - 2.75rem) * ${(height - HEIGHT_RANGE.min) / (HEIGHT_RANGE.max - HEIGHT_RANGE.min)})`;

const compareText = (height: number, mine: number) => (height === mine ? "내 캐릭터와 키가 같아요" : `내 캐릭터(${mine}cm)보다 ${Math.abs(height - mine)}cm ${height > mine ? "커요" : "작아요"}`);

const StepButton = ({ label, sign, isEnd, onClick }: { label: string; sign: -1 | 1; isEnd: boolean; onClick: () => void }) => (
  <button type="button" aria-label={label} disabled={isEnd} onClick={onClick} className="game-key flex size-11 items-center justify-center rounded-full disabled:opacity-45">
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" aria-hidden>
      <path d={sign > 0 ? "M12 5.5v13M5.5 12h13" : "M5.5 12h13"} />
    </svg>
  </button>
);

/** 외형의 키 분류. 미는 동안 위쪽 무대의 캐릭터가 바로 커지고 작아진다. onChange의 isSliding은 같은 손길로 이어서 바꾸는 중인지다 */
export const HeightPicker = ({ height, mineHeight, onChange }: { height: number; mineHeight?: number; onChange: (height: number, isSliding: boolean) => void }) => {
  const isSlidingRef = useRef(false);
  const release = () => {
    isSlidingRef.current = false;
  };
  const { min, max } = HEIGHT_RANGE;
  return (
    <div className="mx-auto max-w-md pt-1">
      <div className="flex items-center justify-center gap-4">
        <StepButton label="1cm 줄이기" sign={-1} isEnd={height <= min} onClick={() => onChange(height - 1, false)} />
        <p aria-hidden className="w-28 text-center text-[1.6rem] leading-none font-bold tabular-nums">
          {height}
          <span className="text-[1.1rem]">cm</span>
        </p>
        <StepButton label="1cm 키우기" sign={1} isEnd={height >= max} onClick={() => onChange(height + 1, false)} />
      </div>
      <div className="relative mt-3 h-11">
        <input
          type="range"
          aria-label="키"
          aria-valuetext={`${height}cm`}
          min={min}
          max={max}
          step={1}
          value={height}
          onPointerDown={release}
          onKeyDown={event => !event.repeat && release()}
          onChange={event => {
            onChange(Number(event.target.value), isSlidingRef.current);
            isSlidingRef.current = true;
          }}
          className="peer game-slider absolute inset-0 z-1 size-full"
        />
        <div aria-hidden className="game-track pointer-events-none absolute inset-x-2 top-1/2 h-3.5 -translate-y-1/2 overflow-hidden">
          <div className="game-fill absolute inset-y-[1.25px] left-[1.25px] [--fill:#ffb65c]" style={{ width: `calc((100% + 1rem - 2.75rem) * ${(height - min) / (max - min)} + 0.875rem)` }} />
        </div>
        <div
          aria-hidden
          className="game-key pointer-events-none absolute top-1/2 size-7.5 -translate-1/2 rounded-full peer-focus-visible:outline-3 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-ink"
          style={{ left: leftOf(height) }}
        />
      </div>
      <div aria-hidden className="relative h-5 text-[0.75rem] text-muted tabular-nums">
        {MARKS.map(mark => (
          <span key={mark} className="absolute -translate-x-1/2" style={{ left: leftOf(mark) }}>
            {mark}
          </span>
        ))}
      </div>
      {mineHeight !== undefined && <p className="mt-3 text-center text-[0.9rem] break-keep text-muted">{compareText(height, mineHeight)}</p>}
    </div>
  );
};
