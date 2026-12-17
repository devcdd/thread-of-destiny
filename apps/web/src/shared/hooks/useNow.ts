import { useEffect, useState } from "react";

/** intervalMs마다 다시 그리는 현재 시각. offsetMs는 서버 시계와의 차이처럼 더할 값이다 */
export const useNow = (intervalMs = 1000, offsetMs = 0) => {
  const [now, setNow] = useState(() => Date.now() + offsetMs);
  useEffect(() => {
    setNow(Date.now() + offsetMs);
    const timer = setInterval(() => setNow(Date.now() + offsetMs), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs, offsetMs]);
  return now;
};
