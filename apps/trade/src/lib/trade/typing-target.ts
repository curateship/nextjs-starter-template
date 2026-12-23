/**
 * Whether a key went to something somebody is writing in: a field, a box of
 * choices, or a note. A one-key shortcut (F for full screen, / for Search
 * markets, the ruler's keys) asks this first, so the key still types there.
 */
export function typingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement)
  )
}
