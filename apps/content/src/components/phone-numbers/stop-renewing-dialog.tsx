import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { formatDate } from "@/lib/format/format-time"
import type { NumberView } from "@/lib/api/phone-numbers"
import { numberWords } from "@/lib/phone-numbers/options"

/**
 * Asks before a rental stops renewing, from the Get a number box, a number's
 * right panel, its right-click and Mass select: nothing in Content starts it
 * renewing again.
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
  const [first] = numbers
  if (!first) return null
  const one = numbers.length === 1
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={one ? "Stop renewing this number?" : `Stop renewing ${numbers.length} numbers?`}
      description={
        one
          ? `${numberWords(first.digits)} ends ${first.endsAt ? `on ${formatDate(first.endsAt)}` : "with its month"} and cannot be renewed again. It keeps taking texts until then.`
          : "Each one ends with the month it is paid for and cannot be renewed again. It keeps taking texts until then."
      }
      confirmLabel="Stop renewing"
      loading={loading}
      onConfirm={onConfirm}
    />
  )
}
