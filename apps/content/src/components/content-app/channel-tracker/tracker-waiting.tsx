import type * as React from "react"

import { WaitingMiddle } from "@/components/content-app/list-header"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord } from "@/components/crm/record-frame"
import type { MiddleHeading } from "@/components/shared/three-panels"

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
    // The header every list has, so the back arrow stays where it is when the tally comes.
    middle: (
      <WaitingMiddle
        heading={heading}
        tabs={tabs}
        reopen={`Show the ${noun}`}
        label={words}
        error={error}
        onRetry={onRetry}
      />
    ),
    right: {
      label: title,
      showLabel: `Show the ${noun}`,
      content: <EmptyRecord title={title} icon={null} line="" loading hideLabel={`Hide the ${noun}`} />,
    },
  })
}
