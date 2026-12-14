import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { startVersionWatch } from "./appVersion";
import "./index.css";
import { watchKeyboardDismiss, watchKeyboardInset } from "./keyboard";
import { queryClient } from "./queries";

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
