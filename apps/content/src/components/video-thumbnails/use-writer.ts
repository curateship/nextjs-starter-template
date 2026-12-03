import * as React from "react"

import { loadAiToolsAvailability } from "@/lib/api/video/ai-tools"
import type { WriterId } from "@/lib/video/ai-choices"

/** The AI writer the owner picked, for a button's price; null until known, and for a guest. */
export function useWriter() {
  const [writer, setWriter] = React.useState<WriterId | null>(null)
  React.useEffect(() => {
    let live = true
    loadAiToolsAvailability()
      .then((answer) => live && setWriter(answer.writer as WriterId | null))
      // A guest is not told the owner's AI choices, so the button has no price.
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [])
  return writer
}
