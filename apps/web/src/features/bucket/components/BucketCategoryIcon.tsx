import type { TBucketCategory } from "@/features/bucket/api";
import { cx } from "@/shared/ui/ui";

// 먹기는 그릇과 젓가락, 가기는 지도 핀, 하기는 반짝임이다. 가기는 앱의 실 색을 따라 어두운 화면에서도 같이 밝아진다.
const ICONS: Record<TBucketCategory, { color: string; paths: string[] }> = {
  eat: {
    color: "#d27a2c",
    paths: ["M3.5 11h17a8.5 7.5 0 0 1-17 0z", "M9 21h6", "M11 8.5 17.5 2.5M14 9.5l6.5-5", "M7 8.5c0-1 1-1.2 1-2.2S7 5 7 4"],
  },
  go: {
    color: "var(--color-thread)",
    paths: ["M12 21.5s-7-6.2-7-11.8a7 7 0 0 1 14 0c0 5.6-7 11.8-7 11.8z", "M14.6 9.7a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0z"],
  },
  do: {
    color: "#c8961a",
    paths: [
      "M10 3c.7 4.3 2.7 6.3 7 7-4.3.7-6.3 2.7-7 7-.7-4.3-2.7-6.3-7-7 4.3-.7 6.3-2.7 7-7z",
      "M18.5 14.5c.3 1.8 1.2 2.7 3 3-1.8.3-2.7 1.2-3 3-.3-1.8-1.2-2.7-3-3 1.8-.3 2.7-1.2 3-3z",
    ],
  },
};

/** 버킷리스트 카테고리 아이콘. 기본 크기는 옆 글자 크기를 따른다 */
export const BucketCategoryIcon = ({ id, className = "size-[1.15em]" }: { id: TBucketCategory; className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.9}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={cx("shrink-0", className)}
    style={{ color: ICONS[id].color }}
    aria-hidden
  >
    {ICONS[id].paths.map(d => (
      <path key={d} d={d} />
    ))}
  </svg>
);
