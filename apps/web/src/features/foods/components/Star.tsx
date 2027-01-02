import { useId } from "react";

const STAR_PATH = "M12 2.9l2.75 5.75 6.3.85-4.6 4.4 1.15 6.25L12 17.1l-5.6 3.05 1.15-6.25-4.6-4.4 6.3-.85z";

/** 별 하나. fill은 0, 0.5, 1이고 왼쪽부터 채운다 */
export const Star = ({ fill }: { fill: number }) => {
  const clipId = useId();
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-full">
      <clipPath id={clipId}>
        <rect width={24 * fill} height="24" />
      </clipPath>
      <path d={STAR_PATH} fill="none" strokeWidth={1.5} strokeLinejoin="round" className="stroke-muted/60" />
      <path d={STAR_PATH} fill="#f0b13a" stroke="#5a3a28" strokeWidth={1.5} strokeLinejoin="round" clipPath={`url(#${clipId})`} />
    </svg>
  );
};
