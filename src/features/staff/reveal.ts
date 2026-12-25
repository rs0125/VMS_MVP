// Move keyboard focus and the viewport together when a selection opens new content.
export function reveal(element: HTMLElement | null) {
  if (!element) return;
  element.focus({ preventScroll: true });
  element.scrollIntoView?.({ block: "start" });
}
