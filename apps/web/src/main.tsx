import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "@/app/App";
import { startVersionWatch } from "@/app/appVersion";
import "./index.css";
import { watchKeyboardDismiss, watchKeyboardInset } from "@/shared/lib/keyboard";
import { queryClient } from "@/shared/api/queryClient";

startVersionWatch();
watchKeyboardInset();
watchKeyboardDismiss();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
