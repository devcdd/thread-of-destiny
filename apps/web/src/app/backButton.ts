import { closeByBackButton } from "@/shared/hooks/useEscapeKey";
import { isOverlayOpen } from "@/shared/lib/overlays";
import { askGoBackOr, canGoBack, isTabRoot, openTab, parseRoute, type TRoute } from "./router";
import { activeTabOf } from "./tabs";

// 링크로 바로 열리는 화면이라 윗 단계가 없다. 앞 화면이 없으면 앱에서 나간다.
const ENTRY_SCREENS = new Set<TRoute["name"]>(["invite", "kakao-callback"]);

/**
 * Android의 뒤로 가기를 처리한다. 앱(MainActivity.kt)이 window.todBack으로 부르고, false를 받으면 앱을 뒤로 보낸다.
 * 열린 팝업을 먼저 닫고, 팝업이 없으면 앞 화면으로 간다. 알림으로 바로 연 화면은 그 화면이 속한 탭의 첫 화면으로 가고,
 * 탭의 첫 화면에서는 끄적끄적 탭을 거쳐 앱에서 나간다
 */
export const handleBackButton = () => {
  if (closeByBackButton()) return true;
  // 저장하는 중처럼 닫을 수 없는 팝업은 그대로 둔다.
  if (isOverlayOpen()) return true;
  const route = parseRoute(location.pathname + location.search);
  const tab = activeTabOf(route);
  if (!canGoBack() && (ENTRY_SCREENS.has(route.name) || (isTabRoot(route) && tab === "/"))) return false;
  if (!canGoBack() && isTabRoot(route)) openTab("/");
  // 채팅은 소곤소곤 탭의 맨 위라서 더 올라갈 곳이 없다.
  else askGoBackOr(route.name === "chat" ? "/" : tab);
  return true;
};
