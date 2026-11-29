import * as React from "react"

import { RightPanelCover } from "@/components/shared/notes/page-cover"

/**
 * A right panel that carries the left page's cover behind its header, as the
 * record frames do ("The right panel carries the left page's cover behind its
 * header, whichever record is open", `projects-dashboard.md`). A draft, an
 * archive item, YouTube's New YouTube video and X's panels drew a plain
 * header until polish batch 5 (28 Nov 2026). Its header takes
 * `useCoveredHeaderClass`.
 */
export function CoveredPanel({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative isolate flex h-full min-h-0 flex-1 flex-col">
      <RightPanelCover />
      {children}
    </div>
  )
}
