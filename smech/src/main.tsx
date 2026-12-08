import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/orbitron/latin-400.css";
import "@fontsource/orbitron/latin-500.css";
import "@fontsource/orbitron/latin-700.css";
import "@fontsource/orbitron/latin-900.css";
import "@fontsource/share-tech-mono/latin-400.css";
import "./index.css";
import App from "./App";
import ErrorBoundary from "./components/ErrorBoundary";

const container = document.getElementById("root");
if (!container) {
  throw new Error("Steel Horizon could not find its root element.");
}

/**
 * Hand the screen over from the static boot screen in index.html.
 *
 * It has to wait for a committed frame: removing it on the call itself would
 * flash the empty root for a moment before React paints. The element is
 * absent in tests and in any non-HTML embedding, hence the guard.
 */
function dismissBootScreen() {
  const boot = document.getElementById('boot');
  if (!boot) return;
  boot.classList.add('is-done');
  window.setTimeout(() => boot.remove(), 320);
}

createRoot(container).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);

requestAnimationFrame(() => requestAnimationFrame(dismissBootScreen));
