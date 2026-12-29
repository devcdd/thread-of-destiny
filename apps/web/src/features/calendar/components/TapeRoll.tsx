import type { IDecoStyle } from "@/features/calendar/decos";

// 둥근 옆면처럼 보이게 왼쪽 앞에 빛을 두고 양 끝을 어둡게 한다.
const CURVE_SHADE =
  "linear-gradient(90deg, rgb(45 35 25 / 30%), rgb(45 35 25 / 6%) 16%, rgb(255 255 255 / 26%) 32%, rgb(255 255 255 / 0%) 52%, rgb(45 35 25 / 8%) 78%, rgb(45 35 25 / 34%))";

/** 비스듬히 내려다본 테이프 롤. 옆면에 무늬가 감기고 윗면에 감긴 결과 종이 심이 보인다 */
export const TapeRoll = ({ style: { background, color = "var(--color-line)" } }: { style: IDecoStyle }) => {
  const layer = (percent: number) => `color-mix(in srgb, ${color} ${percent}%, var(--color-card))`;
  return (
    <span aria-hidden className="relative block h-11 w-14">
      <span className="absolute inset-x-1 -bottom-1 h-3 rounded-[50%] bg-black/25 blur-[3px] dark:bg-black/60" />
      <span className="absolute inset-x-0 top-2.5 bottom-0 overflow-hidden rounded-b-[50%_0.625rem]" style={{ background }}>
        <span className="absolute inset-0" style={{ background: CURVE_SHADE }} />
      </span>
      <span
        className="absolute inset-x-0 top-0 h-5 rounded-[50%] shadow-[inset_0_0_0_0.5px_rgb(45_35_25/18%),0_0.5px_0_rgb(255_255_255/30%)]"
        style={{ background: `repeating-radial-gradient(closest-side, ${layer(20)} 0 5%, ${layer(40)} 6% 8%)` }}
      />
      <span className="absolute top-[0.28rem] left-1/2 h-[0.69rem] w-[1.95rem] -translate-x-1/2 rounded-[50%] bg-linear-to-b from-[#e6d3b1] to-[#c3a577]" />
      <span className="absolute top-[0.4rem] left-1/2 h-[0.48rem] w-[1.5rem] -translate-x-1/2 rounded-[50%] bg-linear-to-b from-[#6d5638] to-[#b3966a]" />
    </span>
  );
};
