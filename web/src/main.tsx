import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "sonner";

import { App } from "@/App";
import { restore } from "@/call/session";
import { useSettings } from "@/settings/settings";
import "./index.css";

// Another link pasted into this tab is another room.
addEventListener("hashchange", () => location.reload());

// Outside React, which may run an effect twice: one tab comes back once.
const session = await restore(location.hash.slice(1));

function Toasts() {
  return <Toaster theme={useSettings().theme} position="top-center" richColors closeButton />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App restored={session} />
    <Toasts />
  </StrictMode>,
);
