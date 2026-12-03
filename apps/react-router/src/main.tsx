import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "./App";
import { restoreSession } from "@auth-app/auth-core";
import "@auth-app/auth-core/styles.css";

// Restore the session once, outside React, before the first render. Doing it
// in an effect would run twice under StrictMode, and the second call would
// reuse the already-rotated refresh token and log the user out.
void restoreSession().finally(() => {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </StrictMode>,
  );
});
