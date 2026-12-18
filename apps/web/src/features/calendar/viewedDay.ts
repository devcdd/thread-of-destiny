import { koreanToday } from "@/shared/lib/dates";

// 캘린더에서 보던 날. 탭을 오가면 캘린더 화면을 새로 그려서 넘겨 둔 달이 오늘로 돌아가지 않게 남긴다.
// 날이 바뀐 뒤에는 오늘부터 보는 게 자연스러워서, 남긴 날의 오늘과 지금 오늘이 같을 때만 되살린다.
const KEY = "tod.calendarDay";

interface IViewed {
  day: string;
  today: string;
}

export const rememberViewedDay = (day: string) => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ day, today: koreanToday() } satisfies IViewed));
  } catch {
    // 저장하지 못하면 다음에 오늘부터 보일 뿐이다.
  }
};

/** 오늘 남긴 보던 날. 없거나 어제 남긴 것이면 undefined다 */
export const viewedDay = () => {
  try {
    const stored = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Partial<IViewed> | null;
    return stored?.today === koreanToday() && typeof stored.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(stored.day) ? stored.day : undefined;
  } catch {
    return undefined;
  }
};
