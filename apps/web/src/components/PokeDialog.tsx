import { useState, useSyncExternalStore } from "react";
import { haptic } from "../haptics";
import { josa } from "../josa";
import { addPoke, getPendingPokes, subscribePokes } from "../pokeQueue";
import { useHoldRepeat } from "../useHoldRepeat";
import { cx, Modal } from "./ui";

// 볼터치 분홍. 어두운 화면에서도 빨간 버튼 위에서 볼처럼 보이게 테마와 상관없이 같은 색을 쓴다.
const BLUSH = "#ffb3b8";

// 원 둘레 점마다 반지름을 이만큼 흔들어 손으로 그린 원처럼 보이게 한다. 렌더마다 모양이 바뀌지 않게 고정값을 쓰고, 큰 원은 찌그러져 보이지 않게 흔드는 폭을 묶어 둔다.
const WOBBLE = [0.6, -0.9, 0.4, 1.1, -0.5, 0.8, -1.2, 0.3, 0.9, -0.4, 0.2, -0.8];

/** 살짝 찌그러진 원. 점 사이를 Catmull-Rom 곡선으로 이어 매끄럽게 닫는다 */
const wobblyCircle = (cx: number, cy: number, r: number, shift = 0) => {
  const offset = Math.round(shift * 10);
  const points = WOBBLE.map((_, index) => {
    const angle = (index / WOBBLE.length) * Math.PI * 2 + shift;
    const radius = r + WOBBLE[(index + offset) % WOBBLE.length]! * Math.min(r / 40, 1.1);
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

const CENTER = { x: 110, y: 112 };

/** 둘레에 흩어 둔 작은 하트 */
const heartPath = (x: number, y: number, size: number) => {
  const k = size / 10;
  return `M${x} ${y + 8 * k}C${x - 9 * k} ${y + 2 * k} ${x - 6 * k} ${y - 6 * k} ${x} ${y - 2 * k}C${x + 6 * k} ${y - 6 * k} ${x + 9 * k} ${y + 2 * k} ${x} ${y + 8 * k}Z`;
};

/** 네 갈래 반짝이 */
const sparklePath = (x: number, y: number, size: number) =>
  `M${x} ${y - size}Q${x + size * 0.18} ${y - size * 0.18} ${x + size} ${y}Q${x + size * 0.18} ${y + size * 0.18} ${x} ${y + size}Q${x - size * 0.18} ${y + size * 0.18} ${x - size} ${y}Q${x - size * 0.18} ${y - size * 0.18} ${x} ${y - size}Z`;

/** 실로 바느질한 쿠션 위의 동그란 버튼. 누르는 동안 눈을 질끈 감고, 누를 때마다 하트가 하나 떠오른다 */
const PokeSwitchArt = ({ bump }: { bump: number }) => {
  const { x, y } = CENTER;
  return (
    <svg viewBox="0 0 220 220" className="size-full overflow-visible" aria-hidden>
      <path d={heartPath(30, 40, 11)} className="fill-thread stroke-ink" strokeWidth={1.8} strokeLinejoin="round" transform="rotate(-14 30 40)" />
      <path d={heartPath(192, 176, 8)} className="fill-thread stroke-ink" strokeWidth={1.6} strokeLinejoin="round" transform="rotate(12 192 176)" />
      <path d={sparklePath(188, 44, 9)} className="fill-card stroke-ink" strokeWidth={1.6} strokeLinejoin="round" />
      <path d={sparklePath(28, 178, 7)} className="fill-card stroke-ink" strokeWidth={1.5} strokeLinejoin="round" />
      <circle cx={204} cy={98} r={2.4} className="fill-ink" />
      <circle cx={16} cy={120} r={2} className="fill-ink" />

      <path d={wobblyCircle(x, y + 4, 86, 0.2)} className="fill-thread" fillOpacity={0.12} />
      <path d={wobblyCircle(x, y, 86)} className="fill-card stroke-ink" strokeWidth={3} />
      <path d={wobblyCircle(x + 2, y + 1.5, 87, 0.6)} fill="none" className="stroke-ink" strokeOpacity={0.25} strokeWidth={1.3} />
      <path d={wobblyCircle(x, y, 74, 1.1)} fill="none" className="stroke-thread" strokeWidth={3} strokeDasharray="7 8" strokeLinecap="round" />
      <path d={wobblyCircle(x, y, 58, 0.4)} className="fill-line stroke-ink" strokeWidth={2.6} />

      {/* 버튼 옆면. 누르면 윗면이 내려와 옆면이 가려진다 */}
      <path d={wobblyCircle(x, y + 8, 47, 1.3)} className="fill-thread stroke-ink" strokeWidth={3} />
      <path d={wobblyCircle(x, y + 8, 47, 1.3)} fill="black" fillOpacity={0.22} />
      <g
        key={bump}
        className={cx(
          "transition-transform duration-75 ease-out group-active:translate-y-[7px]",
          bump > 0 && "motion-safe:animate-[poke-press_160ms_ease-out]",
        )}
      >
        <path d={wobblyCircle(x, y, 47, 0.9)} className="fill-thread stroke-ink" strokeWidth={3} />
        <path d={`M${x - 31} ${y - 10}C${x - 29} ${y - 25} ${x - 18} ${y - 33} ${x - 4} ${y - 35}`} fill="none" stroke="white" strokeOpacity={0.55} strokeWidth={5} strokeLinecap="round" />
        <circle cx={x + 6} cy={y - 36} r={2.6} fill="white" fillOpacity={0.55} />

        <ellipse cx={x - 25} cy={y + 12} rx={8} ry={5} fill={BLUSH} fillOpacity={0.85} />
        <ellipse cx={x + 25} cy={y + 12} rx={8} ry={5} fill={BLUSH} fillOpacity={0.85} />
        <g fill="none" stroke="#2d2b28" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
          {/* 평소 얼굴 */}
          <g className="group-active:opacity-0">
            <path d={`M${x - 20} ${y + 1}Q${x - 15} ${y - 7} ${x - 10} ${y + 1}`} />
            <path d={`M${x + 10} ${y + 1}Q${x + 15} ${y - 7} ${x + 20} ${y + 1}`} />
            <path d={`M${x - 6} ${y + 11}Q${x - 3} ${y + 16} ${x} ${y + 11}Q${x + 3} ${y + 16} ${x + 6} ${y + 11}`} />
          </g>
          {/* 눌린 얼굴 */}
          <g className="opacity-0 group-active:opacity-100">
            <path d={`M${x - 21} ${y - 5}L${x - 12} ${y}L${x - 21} ${y + 5}`} />
            <path d={`M${x + 21} ${y - 5}L${x + 12} ${y}L${x + 21} ${y + 5}`} />
            <path d={`M${x - 5} ${y + 12}Q${x} ${y + 8} ${x + 5} ${y + 12}`} />
          </g>
        </g>
      </g>

      {bump > 0 && (
        <path
          key={`heart-${bump}`}
          d={heartPath(x + 44, y - 50, 10)}
          className="origin-center fill-thread stroke-ink [transform-box:fill-box] motion-safe:animate-[poke-heart_600ms_ease-out_both] motion-reduce:hidden"
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
      )}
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
