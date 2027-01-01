import type * as React from "react"
import { Loader2Icon } from "lucide-react"

/** What a button on a member page says while it works: a spinner and the word for it, "Saving…". */
export function BusyLabel({ busy, doing, children }: { busy: boolean; doing: string; children: React.ReactNode }) {
  if (!busy) return children
  return (
    <>
      <Loader2Icon className="animate-spin" aria-hidden="true" />
      {doing}
    </>
  )
}
