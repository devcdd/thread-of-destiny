import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "@/app/App";
import { startVersionWatch } from "@/app/appVersion";
import { preloadScreenOf } from "@/app/components/lazyPages";
import { hasLeaveGuard, parseRoute, replaceMovedPath } from "@/app/router";
import "./index.css";
import { watchKeyboardDismiss, watchKeyboardInset } from "@/shared/lib/keyboard";
import { isOverlayOpen } from "@/shared/lib/overlays";
import { queryClient } from "@/shared/api/queryClient";

replaceMovedPath();
// 알림을 눌러 바로 들어오면 내 정보를 받는 동안 그 화면도 같이 받는다.
preloadScreenOf(parseRoute(location.pathname + location.search));
startVersionWatch(() => isOverlayOpen() || hasLeaveGuard());
watchKeyboardInset();
watchKeyboardDismiss();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
