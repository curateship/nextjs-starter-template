/** Follows the mouse from a grip until it is let go: `onStop` hears whether it was, or the browser took the pull away. */
export function followPointer(onMove: (event: PointerEvent) => void, onStop: (letGo: boolean) => void) {
  const stop = ({ type }: PointerEvent) => {
    window.removeEventListener("pointermove", onMove)
    window.removeEventListener("pointerup", stop)
    window.removeEventListener("pointercancel", stop)
    onStop(type === "pointerup")
  }
  window.addEventListener("pointermove", onMove)
  window.addEventListener("pointerup", stop)
  window.addEventListener("pointercancel", stop)
}
