import * as React from "react"

import { FormDropdown } from "@/components/shared/clicked-dropdown"
import {
  LEFT_REASON_LABELS,
  LEFT_REASON_PAGE_WORDS,
  LEFT_REASONS,
  type LeftReason,
} from "@/lib/directory-people/person-fields"

/**
 * "Take off the lists" (task people/01, Part 16): why, and what each reason
 * makes their page say. The page stays up for anybody who has the link.
 */
export function LeaveListsForm({
  name,
  busy,
  onClose,
  onLeave,
  children,
}: {
  name: string
  busy: boolean
  onClose: () => void
  onLeave: (reason: LeftReason) => void
  /** What else ends with it, such as a paid featured spot. */
  children?: React.ReactNode
}) {
  const [reason, setReason] = React.useState<LeftReason>("retired")
  const group = React.useId()
  return (
    <FormDropdown
      open
      title={`Take ${name || "them"} off the lists?`}
      tip="Every list, the map, the home page and the site's search leave them out. Their phone, main button and message form are hidden too. Put back on the lists brings it all back."
      busy={busy}
      submitLabel="Take off the lists"
      onClose={onClose}
      onSubmit={() => onLeave(reason)}
    >
      <p className="text-sm text-muted-foreground">Their page stays up and says why.</p>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Why</legend>
        {LEFT_REASONS.map((each) => (
          <label
            key={each}
            className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm has-checked:border-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring"
          >
            <input
              type="radio"
              name={group}
              value={each}
              checked={reason === each}
              onChange={() => setReason(each)}
              className="mt-0.5 size-4 accent-foreground focus-visible:outline-none"
            />
            <span className="grid gap-0.5">
              <span className="font-medium">{LEFT_REASON_LABELS[each]}</span>
              <span className="text-muted-foreground">
                {`The page says "${LEFT_REASON_PAGE_WORDS[each]}" ${each === "passed" ? "above" : "under"} the name.`}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      {children}
    </FormDropdown>
  )
}
