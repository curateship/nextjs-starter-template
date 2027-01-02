import * as React from "react"

import { onAnnounce } from "@/lib/announce"

/** Where `announce` is read out. Mounted once, beside the Toaster. */
export function Announcer() {
  const [said, setSaid] = React.useState({ words: "", times: 0 })
  React.useEffect(() => onAnnounce((words) => setSaid((last) => ({ words, times: last.times + 1 }))), [])
  return (
    <p role="status" className="sr-only">
      {/* A new node each time, or the same words said twice are read once. */}
      <span key={said.times}>{said.words}</span>
    </p>
  )
}
