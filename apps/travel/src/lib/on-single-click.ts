import type * as React from "react"

/**
 * For a red button that answers a question asked inside a dropdown. The second
 * click of a double-click is not an answer: the question was not there yet
 * when the first one landed.
 */
export function onSingleClick(act: () => void) {
  return (event: React.MouseEvent) => {
    if (event.detail > 1) return
    act()
  }
}
