import * as React from "react"

import type { CrmFrame } from "@/components/crm/crm-frame"
import { Input } from "@/components/ui/input"
import { buildUrlHref } from "@/lib/directory/contact-links"
import type { ListingsSearch } from "@/lib/directory/listings-dashboard-search"

/** Small pieces the Listings dashboard's rows, and the records that ask for a proof or a link, draw with. */

/** What every row of the dashboard is handed by the frame. */
export type SectionProps<Data> = {
  data: Data
  search: ListingsSearch
  frame: CrmFrame
  /** Something changed: the counts on the left and the list read again. */
  onChanged: () => Promise<unknown>
}

/**
 * A box whose words are kept when it is left or Enter is pressed, not with every key.
 * `onType` hears each key, for a counter beside the label that follows what is typed.
 */
export function SavesWhenLeft({
  value,
  onSave,
  onType,
  ...props
}: { value: string; onSave: (value: string) => void; onType?: (value: string | null) => void } & Pick<
  React.ComponentProps<"input">,
  "id" | "inputMode" | "maxLength" | "placeholder"
>) {
  const [draft, setDraft] = React.useState<string | null>(null)
  return (
    <Input
      {...props}
      value={draft ?? value}
      onChange={(event) => {
        setDraft(event.target.value)
        onType?.(event.target.value)
      }}
      onBlur={() => {
        if (draft !== null) onSave(draft)
        setDraft(null)
        onType?.(null)
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur()
      }}
    />
  )
}

/**
 * Runs `leave` when a box goes while it is still being typed in, such as when
 * Escape closes its ⋮. React fires no blur for a box that is taken away.
 */
export function useLeaveWhenGone(leave: () => void) {
  const latest = React.useRef(leave)
  React.useLayoutEffect(() => {
    latest.current = leave
  })
  React.useEffect(() => () => latest.current(), [])
}

/**
 * A web address someone gave, a claimant's proof or a submission's website,
 * as a link that opens in a new tab. It goes
 * through the same cleaning as a listing's own links, so anything that is not
 * an ordinary web address shows as text and never as something to click.
 */
export function ProofLink({ url }: { url: string }) {
  const href = buildUrlHref(url)
  if (!href) return <>{url || "Not given"}</>
  return (
    <a href={href} target="_blank" rel="noreferrer nofollow" className="underline underline-offset-2">
      {url}
    </a>
  )
}
