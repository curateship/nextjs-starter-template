import { CheckIcon, CopyIcon, Loader2Icon } from "lucide-react"

/**
 * A Copy button's icon and words: a spinner while `busy`, a tick and
 * "Copied" while `copied`, else the copy icon and its own label. The words
 * sit in the room the longer of the two takes, so the button keeps its width.
 */
export function CopyLabel({ label, copied, busy = false }: { label: string; copied: boolean; busy?: boolean }) {
  return (
    <>
      {busy ? <Loader2Icon className="animate-spin" /> : copied ? <CheckIcon /> : <CopyIcon />}
      {/* Both labels are laid in the same cell, hidden, as drawn text only (never read aloud or copied), so the
          button is as wide as the longer one either way. */}
      <span
        data-label={label}
        className="inline-grid before:invisible before:col-start-1 before:row-start-1 before:content-[attr(data-label)] after:invisible after:col-start-1 after:row-start-1 after:content-['Copied']"
      >
        <span className="col-start-1 row-start-1">{copied ? "Copied" : label}</span>
      </span>
    </>
  )
}
