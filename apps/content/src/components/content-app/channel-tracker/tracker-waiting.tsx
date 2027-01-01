import type * as React from "react"

import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord } from "@/components/crm/record-frame"
import { MiddleHeading, PanelReopenButton } from "@/components/shared/three-panels"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"

/** A tracker's three panels while its read is on the way or failed: the heading it will have, and nothing to click yet. */
export function TrackerWaiting({
  frame,
  noun,
  heading,
  tabs,
  error,
  onRetry,
  words,
}: {
  frame: CrmFrame
  /** What the right panel will show, "channel". */
  noun: string
  heading?: React.ComponentProps<typeof MiddleHeading>
  tabs?: React.ReactNode
  error: string | null
  onRetry: () => void
  words: string
}) {
  const title = noun[0].toUpperCase() + noun.slice(1)
  return frame({
    ids: [],
    middle: (
      <div className="@container flex h-full min-h-0 flex-col bg-card">
        <div className="flex min-h-14 shrink-0 items-center gap-1 border-b px-3">
          {heading ? (
            <MiddleHeading {...heading} />
          ) : (
            <>
              <PanelReopenButton side="left" label="Show the menu" />
              {tabs}
            </>
          )}
        </div>
        {error ? <ErrorRow message={error} onRetry={onRetry} className="p-4" /> : <LoadingRow label={words} />}
      </div>
    ),
    right: {
      label: title,
      showLabel: `Show the ${noun}`,
      content: <EmptyRecord title={title} icon={null} line="" loading hideLabel={`Hide the ${noun}`} />,
    },
  })
}
