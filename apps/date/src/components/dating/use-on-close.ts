import * as React from "react"

/** Runs once when what draws it goes away, with what was on screen last: a box that closes before the field in it is left. */
export function useOnClose(close: () => void) {
  const latest = React.useRef(close)
  React.useEffect(() => {
    latest.current = close
  })
  React.useEffect(() => () => latest.current(), [])
}
