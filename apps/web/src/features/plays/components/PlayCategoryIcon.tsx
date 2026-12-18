import type { TPlayCategory } from "@/features/plays/api";
import { playCategoryOf } from "@/features/plays/plays";

/** 놀도감 카테고리 아이콘. 영화는 슬레이트, 시리즈는 TV, 공연은 마이크, 전시회는 팔레트다. 선은 글자색을 따라가고 면은 카테고리 색으로 칠한다 */
export const PlayCategoryIcon = ({ category, className = "size-4" }: { category: TPlayCategory; className?: string }) => {
  const color = playCategoryOf(category).color;
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {category === "movie" && (
        <>
          <rect x="3" y="10" width="18" height="10.5" rx="1.8" fill={color} />
          <path d="M2.7 6.9 19.4 3.9l.6 3.2-16.7 3Z" fill="#fffdf7" />
          <path d="m6.6 6.2 2.1 3.1M11 5.4l2.1 3.1M15.4 4.6l2.1 3.1" />
          <path d="M3 13.6h18" />
        </>
      )}
      {category === "series" && (
        <>
          <rect x="2.8" y="7" width="18.4" height="12.6" rx="2.4" fill={color} />
          <rect x="5.4" y="9.5" width="10.2" height="7.6" rx="1.2" fill="#fffdf7" strokeWidth={1.3} />
          <path d="m8.4 3.2 3.6 3.6 3.6-3.6M18.3 11h.01M18.3 14h.01M7 21.2h10" />
        </>
      )}
      {category === "show" && (
        <>
          <rect x="8.6" y="2.8" width="6.8" height="11" rx="3.4" fill={color} />
          <path d="M8.6 7.6h2.2M13.2 7.6h2.2M8.6 10.4h2.2M13.2 10.4h2.2" strokeWidth={1.3} />
          <path d="M5.6 11.2a6.4 6.4 0 0 0 12.8 0M12 17.6v3.4M8.8 21h6.4" />
        </>
      )}
      {category === "exhibition" && (
        <>
          <path
            d="M12 3.2c-5 0-8.8 3.8-8.8 8.6 0 4.6 3.7 8.9 8.4 8.9 1.5 0 2.2-.9 2.2-1.9 0-1.4-1.1-1.7-1.1-2.9 0-1 .8-1.7 2-1.7h2c2.6 0 4.1-1.7 4.1-4 0-4-3.9-7-8.8-7Z"
            fill={color}
          />
          <circle cx="7.6" cy="12" r="1.4" fill="#fffdf7" strokeWidth={1.2} />
          <circle cx="9.4" cy="7.7" r="1.4" fill="#f6cf5f" strokeWidth={1.2} />
          <circle cx="14" cy="7" r="1.4" fill="#8d97c4" strokeWidth={1.2} />
          <circle cx="17.2" cy="10.4" r="1.4" fill="#d2453b" strokeWidth={1.2} />
        </>
      )}
    </svg>
  );
};
