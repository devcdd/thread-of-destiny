import type { TRoute } from "./router";

export type TTabPath = "/" | "/calendar" | "/decide" | "/gifts";

/** 탭에 없는 화면(패치노트 등)은 앱 탭바처럼 끄적끄적 탭에 둔다 */
export const activeTabOf = (route: TRoute): TTabPath => {
  if (route.name === "calendar" || route.name === "calendar-new" || route.name === "calendar-edit") return "/calendar";
  if (["chat", "decide", "decide-new", "balance", "question"].includes(route.name)) return "/decide";
  if (["gifts", "gift-box", "gift-shop", "foods", "food", "food-edit", "plays", "booth", "booth-new", "booth-jam", "bucket", "pet", "pet-meet", "settings", "stats", "stats-entries", "stats-answers", "stats-photos", "stats-voices", "map"].includes(route.name)) return "/gifts";
  return "/";
};

/**
 * 앱 탭바에 알릴 주소. 앱은 주소 앞부분이 겹치는 탭을 골라서, 설정처럼 탭 주소 밑에 있지 않은 화면은 끄적끄적(/)으로 잘못 고른다.
 * 그런 화면은 웹이 고른 탭 주소를 대신 보낸다
 */
export const appTabPathOf = (route: TRoute, pathname: string) => {
  const tab = activeTabOf(route);
  return tab === "/" || pathname === tab || pathname.startsWith(`${tab}/`) ? pathname : tab;
};
