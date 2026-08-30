// Installing the game to a phone's home screen.
//
// Chrome and Edge fire `beforeinstallprompt`, which we hold onto so the app can
// offer installation at a sensible moment rather than whenever the browser feels
// like it. iOS Safari fires nothing and has no programmatic install at all, so
// there the only option is to tell people where the button is.

import { useCallback, useEffect, useState } from "react";

const DISMISS_KEY = "impostor:install-dismissed";

// localStorage throws outright in some privacy modes, so never let it break a render.
function readDismissed() {
  try { return localStorage.getItem(DISMISS_KEY) === "1"; } catch { return false; }
}
function writeDismissed() {
  try { localStorage.setItem(DISMISS_KEY, "1"); } catch { /* nothing to do */ }
}

export function isStandalone() {
  return window.matchMedia?.("(display-mode: standalone)").matches
    || window.navigator.standalone === true;      // iOS
}

export function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
    // iPadOS 13+ reports itself as a Mac; touch points give it away.
    || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

// Registered only for real builds. In dev a worker sits in front of Vite's
// module graph and breaks hot reloading in confusing ways.
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch((err) => {
      console.warn("[pwa] service worker registration failed", err);
    });
  });
}

/**
 * Install affordance state.
 *
 * `mode` is "prompt" where the browser will do it for us, "ios" where we can
 * only give directions, and null when there is nothing worth showing — already
 * installed, previously dismissed, or a browser that doesn't support it.
 */
export function useInstallPrompt() {
  const [deferred, setDeferred] = useState(null);
  const [dismissed, setDismissed] = useState(readDismissed);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const onBeforeInstall = (e) => {
      e.preventDefault();               // suppress the browser's own mini-infobar
      setDeferred(e);
    };
    const onInstalled = () => { setInstalled(true); setDeferred(null); };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice;          // resolves either way; the event is single-use
    setDeferred(null);
  }, [deferred]);

  const dismiss = useCallback(() => { writeDismissed(); setDismissed(true); }, []);

  const hidden = dismissed || installed || isStandalone();
  const mode = hidden ? null : deferred ? "prompt" : isIos() ? "ios" : null;

  return { mode, promptInstall, dismiss };
}
