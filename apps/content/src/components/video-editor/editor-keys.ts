/**
 * Which key presses the video editor leaves alone (workspace/docs/editor-keys.md).
 *
 * A key typed into a box, picked in an open menu or list, or pressed inside an
 * open window belongs there. Radix menus never stop a key from reaching the
 * window, so without the menu check Escape on a clip's ⋮ also let go of the
 * picked clips, and Delete with a menu open deleted them.
 */
const ELSEWHERE =
  '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [data-slot=popover-content], [data-slot=select-content]'

/** Controls that move with the arrow keys themselves: a slider, tabs, a choice, a number box, a closed dropdown. */
const ARROW_CONTROLS = '[role="slider"], [role="tab"], [role="radio"], [role="spinbutton"], [role="combobox"]'

export function keyBelongsElsewhere(target: EventTarget | null, { arrows = false }: { arrows?: boolean } = {}) {
  if (!(target instanceof HTMLElement)) return false
  if (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT" ||
    target.isContentEditable
  ) {
    return true
  }
  return target.closest(arrows ? `${ELSEWHERE}, ${ARROW_CONTROLS}` : ELSEWHERE) !== null
}

/**
 * Cmd with nothing else, never Control: Tyler's own keyboard setup uses Control
 * (carousel-slide-order.md, 19 Oct 2026). Shift is the caller's to read.
 */
export function cmdHeld(event: KeyboardEvent) {
  return event.metaKey && !event.ctrlKey && !event.altKey
}

/** Space plays and pauses, unless what it was pressed on used it: a row picked up by its six dots, or a dropdown it opened. */
export function isPlayKey(event: KeyboardEvent) {
  return event.code === "Space" && !event.defaultPrevented
}

/**
 * For a row's six dots, as `onFocus`: a click or a mouse drag leaves no focus
 * on them, so Space after it plays the video. Reached with Tab they keep it,
 * and there Space picks the row up.
 */
export function letGoOfMouseFocus({ currentTarget }: { currentTarget: HTMLElement }) {
  if (!currentTarget.matches(":focus-visible")) currentTarget.blur()
}

/** The frames a second the frame buttons, the arrows and the paused time count in. */
export const FRAMES_PER_SECOND = 30

/** One frame at that rate. */
export const FRAME_MS = 1000 / FRAMES_PER_SECOND

/**
 * Where an arrow, Home or End moves a playhead now at `atMs`: one frame, one
 * second with Shift, the start or the end. Null for any other key.
 */
export function playheadKeyTarget(event: KeyboardEvent, atMs: number, durationMs: number) {
  if (event.metaKey || event.ctrlKey || event.altKey) return null
  const step = event.shiftKey ? 1000 : FRAME_MS
  if (event.key === "ArrowLeft") return Math.max(0, atMs - step)
  if (event.key === "ArrowRight") return Math.min(durationMs, atMs + step)
  if (event.key === "Home") return 0
  if (event.key === "End") return durationMs
  return null
}
