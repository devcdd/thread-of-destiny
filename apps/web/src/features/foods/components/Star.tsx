import { useId } from "react";

const STAR_PATH = "M12 2.9l2.75 5.75 6.3.85-4.6 4.4 1.15 6.25L12 17.1l-5.6 3.05 1.15-6.25-4.6-4.4 6.3-.85z";

// 별의 왼쪽 끝과 너비. 그림 칸의 여백까지 채우는 셈에 넣으면 0.1점이 안 보인다.
const STAR_LEFT = 2.2;
const STAR_WIDTH = 19.6;

/** 별 하나. fill은 0부터 1까지고 왼쪽부터 채운다 */
export const Star = ({ fill }: { fill: number }) => {
  const clipId = useId();
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-full">
      <clipPath id={clipId}>
        <rect width={fill === 0 ? 0 : fill === 1 ? 24 : STAR_LEFT + STAR_WIDTH * fill} height="24" />
      </clipPath>
      <path d={STAR_PATH} fill="none" strokeWidth={1.5} strokeLinejoin="round" className="stroke-muted/60" />
      <path d={STAR_PATH} fill="#f0b13a" stroke="#5a3a28" strokeWidth={1.5} strokeLinejoin="round" clipPath={`url(#${clipId})`} />
    </svg>
  );
};
