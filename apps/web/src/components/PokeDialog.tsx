import { useId, useState, useSyncExternalStore } from "react";
import { haptic } from "../haptics";
import { josa } from "../josa";
import { addPoke, getPendingPokes, subscribePokes } from "../pokeQueue";
import { useHoldRepeat } from "../useHoldRepeat";
import { cx, Modal } from "./ui";

// 경고 띠의 노란색. 어두운 화면에서도 경고 표시로 읽히게 테마와 상관없이 같은 색을 쓴다.
const HAZARD_YELLOW = "#f2c14e";

// 원 둘레 점마다 반지름을 이만큼 흔들어 손으로 그린 원처럼 보이게 한다. 렌더마다 모양이 바뀌지 않게 고정값을 쓴다.
const WOBBLE = [0.6, -0.9, 0.4, 1.1, -0.5, 0.8, -1.2, 0.3, 0.9, -0.4, 0.2, -0.8];

/** 살짝 찌그러진 원. 점 사이를 Catmull-Rom 곡선으로 이어 매끄럽게 닫는다 */
const wobblyCircle = (cx: number, cy: number, r: number, shift = 0) => {
  const offset = Math.round(shift * 10);
  const points = WOBBLE.map((_, index) => {
    const angle = (index / WOBBLE.length) * Math.PI * 2 + shift;
    const radius = r + WOBBLE[(index + offset) % WOBBLE.length]! * (r / 40);
    return [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius] as const;
  });
  const at = (index: number) => points[(index + points.length) % points.length]!;
  const round = (value: number) => Math.round(value * 10) / 10;
  let d = `M${round(at(0)[0])} ${round(at(0)[1])}`;
  for (let index = 0; index < points.length; index++) {
    const [x0, y0] = at(index - 1);
    const [x1, y1] = at(index);
    const [x2, y2] = at(index + 1);
    const [x3, y3] = at(index + 2);
    d += `C${round(x1 + (x2 - x0) / 6)} ${round(y1 + (y2 - y0) / 6)} ${round(x2 - (x3 - x1) / 6)} ${round(y2 - (y3 - y1) / 6)} ${round(x2)} ${round(y2)}`;
  }
  return `${d}Z`;
};

const PLATE = "M40 32C80 28 140 30 182 33C194 34 197 44 196 58C195 100 198 150 195 190C194 201 186 205 174 204C130 202 90 206 44 203C31 202 24 196 25 182C27 140 23 96 26 50C27 38 31 33 40 32Z";
const SCREWS = [
  [44, 52],
  [176, 50],
  [45, 186],
  [177, 187],
] as const;
const CENTER = { x: 110, y: 118 };

/** 받침판 위에 경고 띠를 두른 빨간 버튼. 낙서처럼 선을 조금씩 어긋나게 겹쳐 긋는다 */
const PokeSwitchArt = ({ bump }: { bump: number }) => {
  const id = useId();
  const stripes = `${id}-stripes`;
  const ring = `${id}-ring`;
  const { x, y } = CENTER;
  return (
    <svg viewBox="0 0 220 230" className="size-full overflow-visible" aria-hidden>
      <defs>
        <pattern id={stripes} width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(40)">
          <rect width="16" height="16" fill={HAZARD_YELLOW} />
          <rect width="7" height="16" fill="#2d2b28" />
        </pattern>
        <mask id={ring}>
          <path d={wobblyCircle(x, y, 76)} fill="white" />
          <path d={wobblyCircle(x, y, 57, 0.4)} fill="black" />
        </mask>
      </defs>

      <path d={PLATE} className="fill-card stroke-ink" strokeWidth={3} strokeLinejoin="round" />
      <path d={PLATE} transform="translate(2.5 2)" fill="none" className="stroke-ink" strokeOpacity={0.3} strokeWidth={1.4} />
      {SCREWS.map(([sx, sy]) => (
        <g key={`${sx}-${sy}`}>
          <path d={wobblyCircle(sx, sy, 7)} className="fill-paper stroke-ink" strokeWidth={2} />
          <path d={`M${sx - 4} ${sy + 2.5}L${sx + 4} ${sy - 2.5}`} className="stroke-ink" strokeWidth={2} strokeLinecap="round" />
        </g>
      ))}

      <rect x={x - 80} y={y - 80} width="160" height="160" fill={`url(#${stripes})`} mask={`url(#${ring})`} />
      <path d={wobblyCircle(x, y, 76)} fill="none" className="stroke-ink" strokeWidth={3} />
      <path d={wobblyCircle(x + 1.5, y + 1, 77, 0.7)} fill="none" className="stroke-ink" strokeOpacity={0.3} strokeWidth={1.3} />
      <path d={wobblyCircle(x, y, 57, 0.4)} className="fill-line stroke-ink" strokeWidth={3} />

      {/* 버튼 옆면. 누르면 윗면이 내려와 옆면이 가려진다 */}
      <path d={wobblyCircle(x, y + 8, 45, 1.3)} className="fill-thread stroke-ink" strokeWidth={3} />
      <path d={wobblyCircle(x, y + 8, 45, 1.3)} fill="black" fillOpacity={0.28} />
      <g
        key={bump}
        className={cx(
          "transition-transform duration-75 ease-out group-active:translate-y-[7px]",
          bump > 0 && "motion-safe:animate-[poke-press_160ms_ease-out]",
        )}
      >
        <path d={wobblyCircle(x, y, 45, 0.9)} className="fill-thread stroke-ink" strokeWidth={3} />
        <path d={wobblyCircle(x - 1.5, y - 1, 46, 2.1)} fill="none" className="stroke-ink" strokeOpacity={0.35} strokeWidth={1.3} />
        <path d={`M${x - 30} ${y - 8}C${x - 28} ${y - 24} ${x - 16} ${y - 32} ${x - 2} ${y - 33}`} fill="none" stroke="white" strokeOpacity={0.6} strokeWidth={5} strokeLinecap="round" />
        <circle cx={x + 8} cy={y - 34} r={2.6} fill="white" fillOpacity={0.6} />
        <text x={x} y={y + 13} textAnchor="middle" fontSize="34" fontWeight="700" fill="white" style={{ fontFamily: "inherit" }}>
          콕
        </text>
      </g>
    </svg>
  );
};

/** 머리줄 콕 찌르기 버튼이 여는 팝업. 큰 버튼을 누를 때마다 한 번, 꾹 누르면 점점 빠르게 찌른다 */
export const PokeDialog = ({ partnerName, isQuiet, onClose }: { partnerName: string; isQuiet: boolean; onClose: () => void }) => {
  const pending = useSyncExternalStore(subscribePokes, getPendingPokes);
  const [bump, setBump] = useState(0);
  const pokeOne = () => {
    haptic("medium");
    addPoke();
    setBump(value => value + 1);
  };
  const hold = useHoldRepeat(pokeOne);

  return (
    <Modal label={`${partnerName} 콕 찌르기`} title={`${josa(partnerName, "을", "를")} 콕 찔러 볼까요?`} onClose={onClose}>
      <div className="flex flex-col items-center gap-3 pb-1">
        <button
          type="button"
          aria-label={`${partnerName} 콕 찌르기`}
          {...hold.handlers}
          onClick={() => {
            if (!hold.consumeClick()) pokeOne();
          }}
          className="group relative size-56 touch-manipulation select-none [-webkit-touch-callout:none] focus-visible:outline-none"
        >
          <PokeSwitchArt bump={bump} />
        </button>
        <p className="h-6 text-[0.95rem] font-semibold text-thread tabular-nums" aria-live="polite">
          {pending > 0 ? `${pending}번 모으는 중` : ""}
        </p>
        <p className="text-center text-[0.85rem] break-keep text-muted">
          꾹 누르고 있으면 연달아 찔러요.
          {isQuiet && <><br />살금살금 모드라 알림은 가지 않아요.</>}
        </p>
      </div>
    </Modal>
  );
};
