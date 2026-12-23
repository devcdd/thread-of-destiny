import { useEffect, useRef } from "react";
import { Button } from "./ui";

/** 끝을 알리는 칸이 화면에 들어오면 다음 쪽을 받는다. 칸을 못 보는 환경을 위해 더 보기 버튼도 둔다 */
export const LoadMore = ({ hasNextPage, isFetching, fetchNextPage }: { hasNextPage: boolean; isFetching: boolean; fetchNextPage: () => unknown }) => {
  const sentinelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasNextPage) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting && !isFetching) void fetchNextPage();
    });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasNextPage, isFetching, fetchNextPage]);
  if (!hasNextPage) return null;
  return (
    <div ref={sentinelRef} className="mt-4 flex justify-center">
      <Button disabled={isFetching} onClick={() => void fetchNextPage()}>
        {isFetching ? "불러오는 중" : "더 보기"}
      </Button>
    </div>
  );
};
