import { isTauri } from "@/utils/tauri/core/runtime";

/**
 * Where the page scrolls.
 *
 * Mobile browsers only retract their address/tool bars while the *document*
 * scrolls a nested box (`.n-scrollbar-container`) never moves the root
 * scrollport, so the chrome stays pinned. On a mobile browser the shell is
 * therefore unlocked (`html.doc-scroll`) and the window scrolls; desktop and
 * the Tauri shell (no browser chrome) keep the inner scroller they were built
 * around.
 */
const MOBILE_QUERY = "(max-width: 768px)";

let documentScroll = false;
let listening = false;
const modeListeners = new Set<() => void>();

function evaluate(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  return !isTauri() && window.matchMedia(MOBILE_QUERY).matches;
}

/** Publish the mode on <html>. Call once, before the app mounts. */
export function initPageScroll(): void {
  if (typeof window === "undefined") return;
  documentScroll = evaluate();
  document.documentElement.classList.toggle("doc-scroll", documentScroll);
  for (const listener of modeListeners) listener();
  if (!listening) {
    listening = true;
    window.matchMedia(MOBILE_QUERY).addEventListener("change", initPageScroll);
  }
}

/** True while the window/document is the page scroller. */
export const isDocumentScroll = (): boolean => documentScroll;

/** Subscribe to the page-scroll mode switching across the mobile breakpoint. */
export function onPageScrollModeChange(listener: () => void): () => void {
  modeListeners.add(listener);
  return () => modeListeners.delete(listener);
}

/**
 * The element that scrolls the page. In document mode it is the root scrolling
 * element, whose `scrollTop`, `clientHeight` and `scrollHeight` behave like a
 * regular scroller (assigning `scrollTop` scrolls the window). Null when the
 * inner scroller is not mounted yet.
 */
export function pageScrollRoot(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  if (documentScroll) {
    return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
  }
  return document.querySelector<HTMLElement>(".app-layout .n-scrollbar-container");
}
