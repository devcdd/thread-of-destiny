import { useEffect, useRef, useState } from "react";

/**
 * 한 줄로 줄여 보여 주는 글이 잘리지 않은 채 화면에 다 보였는지 잰다. key는 그 줄에 보이는 글을 가리키고, 바뀌면 다시 잰다.
 * 돌려준 ref는 truncate를 준 요소에 단다
 */
export const useSeenLine = (key: string | undefined) => {
  const ref = useRef<HTMLSpanElement>(null);
  const [seenKey, setSeenKey] = useState<string>();
  useEffect(() => {
    const line = ref.current;
    if (!line || !key) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting && line.scrollWidth <= line.clientWidth) setSeenKey(key);
      },
      // 화면 맨 아래는 탭바가 가린다.
      { threshold: 1, rootMargin: "0px 0px -80px 0px" },
    );
    observer.observe(line);
    return () => observer.disconnect();
  }, [key]);
  return { ref, isSeen: key !== undefined && seenKey === key };
};
