/**
 * For a menu or window whose button opens another menu, given as its
 * `onCloseAutoFocus`: the keyboard stays in the one that opened. Sent back to
 * the first one's button, it would count as leaving the new menu and shut it.
 */
export function keepFocusOnWhatOpened(event: Event) {
  if (document.activeElement?.closest("[data-slot=popover-content], [role=dialog]")) event.preventDefault()
}
