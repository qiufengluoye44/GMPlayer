/**
 * Local builds (dev server or preview on localhost / file://) keep diagnostic
 * update and playback-failure notices visible. Production deployments suppress
 * them so failures never interrupt listening with toasts.
 */
export const IS_LOCAL_BUILD =
  (typeof import.meta !== "undefined" && import.meta.env?.DEV) ||
  (typeof window !== "undefined" &&
    (["localhost", "127.0.0.1", "::1", "[::1]"].includes(window.location.hostname) ||
      window.location.protocol === "file:"));
