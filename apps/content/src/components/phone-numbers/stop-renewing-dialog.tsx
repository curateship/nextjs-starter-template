import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { formatDate } from "@/lib/format/format-time"
import type { NumberView } from "@/lib/api/phone-numbers"
import { numberWords } from "@/lib/phone-numbers/options"

/** What is asked before a rental stops renewing. */
export function stopRenewingWords(numbers: readonly NumberView[]) {
  const [first] = numbers
  return numbers.length === 1
    ? {
        title: `Stop renewing ${numberWords(first.digits)}?`,
        description: `It ends ${first.endsAt ? `on ${formatDate(first.endsAt)}` : "with its month"} and can't be renewed again. It keeps taking texts until then.`,
        confirmLabel: "Stop renewing",
      }
    : {
        title: `Stop renewing ${numbers.length} numbers?`,
        description: "Each one ends with the month it is paid for and can't be renewed again. It keeps taking texts until then.",
        confirmLabel: "Stop renewing",
      }
}

/**
 * Asks before a rental stops renewing, from the Get a number box. The Numbers
 * list and its record ask with the same words.
 */
export function StopRenewingDialog({
  open,
  numbers,
  loading,
  onClose,
  onConfirm,
}: {
  open: boolean
  /** The rentals asked about, kept as the question shuts so its words do not change while it fades. */
  numbers: readonly NumberView[]
  loading: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  if (!numbers.length) return null
  return (
    <QuestionDropdown
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      {...stopRenewingWords(numbers)}
      loading={loading}
      onConfirm={onConfirm}
    />
  )
}
