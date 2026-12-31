import * as React from "react"

/**
 * Whether Escape is what is taking the keyboard out of a field, for one that
 * saves when it is left. A dropdown closes on Escape before the field inside
 * it hears the key, so the field can't tell by itself and would save the words
 * Escape was meant to throw away. The window hears it first.
 */
export function useEscaped() {
  const escaped = React.useRef(false)
  React.useEffect(() => {
    const key = (event: KeyboardEvent) => {
      escaped.current = event.key === "Escape"
    }
    const pointer = () => {
      escaped.current = false
    }
    window.addEventListener("keydown", key, true)
    window.addEventListener("pointerdown", pointer, true)
    return () => {
      window.removeEventListener("keydown", key, true)
      window.removeEventListener("pointerdown", pointer, true)
    }
  }, [])
  return escaped
}
