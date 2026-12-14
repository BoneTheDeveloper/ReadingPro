import { StrictMode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/lora";
import "@fontsource-variable/jetbrains-mono";
import "./eval.css";
import { EvalApp } from "./eval-app";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false } } })}>
      <EvalApp />
    </QueryClientProvider>
  </StrictMode>,
);
