import { koreanToday } from "@/shared/lib/dates";

const DAY_MS = 86_400_000;
const KST_MS = 9 * 3_600_000;
/** 기기 시계가 서버보다 조금 앞서도 새 날의 것을 받도록 자정에서 이만큼 지나 받는다 */
const SETTLE_MS = 500;
/** 그래도 서버가 어제 것을 주면 이만큼 뒤에 다시 받는다 */
const RETRY_MS = 30_000;

/** 받아 둔 할 일(day)을 다시 받을 때까지의 시간(ms). 한국 시간으로 자정이 막 지난 때에 맞춘다. 화면이 다시 그려질 때마다 새로 재서, 자정 직후에 불려도 예약이 RETRY_MS로 밀리면 안 된다 */
export const taskRefreshMs = (day: string | undefined, now = Date.now(), today = koreanToday()) => {
  const passed = (now + KST_MS) % DAY_MS;
  if (day === undefined || day >= today) return DAY_MS - passed + SETTLE_MS;
  return passed < SETTLE_MS ? SETTLE_MS - passed : RETRY_MS;
};
