import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { appName, type ChatApp } from "@/lib/dating/options"

/** Block on WhatsApp, from the lead's ⋮, beside a scam flag and under "Is this really Noor?". */
export function BlockDialog({ name, app, sample, open, loading, onClose, onBlock }: { name: string; app: ChatApp; sample: boolean; open: boolean; loading: boolean; onClose: () => void; onBlock: () => Promise<boolean> }) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={`Block ${name} on ${appName(app)}?`}
      description={
        sample
          ? "This is a sample, so nothing is sent to a phone."
          : `The phone blocks them on ${appName(app)} and the lead becomes Over. The AI stops writing to them now, and what waits to be sent there is not sent. Date can't unblock them: that is in ${appName(app)}'s own settings on the phone.`
      }
      confirmLabel={`Block on ${appName(app)}`}
      loading={loading}
      onConfirm={() => void onBlock().then((ok) => ok && onClose())}
    />
  )
}
