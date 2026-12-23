import * as React from "react"
import { KeyRoundIcon } from "lucide-react"

import { CopyIconButton } from "@/components/content-app/copy-icon-button"
import { PanelCard } from "@/components/shared/panel-card"
import { loadAccountCode } from "@/lib/api/mailboxes"
import { formatTimeAgo } from "@/lib/format/format-time"

const POLL_MS = 10_000

/**
 * The newest code a network emailed this account, for the 15 minutes it can
 * still be typed (`workspace/docs/mailbox-inbox.md`). Nothing is drawn when
 * there is none, and a failed read draws nothing either: the bell has it too.
 */
export function EmailedCodeCard({ accountId }: { accountId: string }) {
  const [found, setFound] = React.useState<{ code: string; at: Date; address: string } | null>(null)
  React.useEffect(() => {
    let live = true
    const read = () =>
      loadAccountCode(accountId).then(
        (next) => live && setFound(next),
        () => undefined
      )
    void read()
    const timer = setInterval(() => void read(), POLL_MS)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [accountId])
  if (!found) return null
  return (
    <PanelCard icon={<KeyRoundIcon />} storageId="promo-account-emailed-code" title="Emailed code">
      <div className="flex min-h-14 items-center gap-3 rounded-xl border bg-muted/50 px-3 py-2 text-sm">
        <span className="min-w-0 flex-1">
          <span className="block font-mono text-2xl tracking-widest tabular-nums">{found.code}</span>
          <span className="block text-xs text-muted-foreground [overflow-wrap:anywhere]">
            Emailed to {found.address} · {formatTimeAgo(found.at)}
          </span>
        </span>
        <CopyIconButton text={found.code} label="Copy the code" failed="This browser would not copy. Select the code and copy it by hand." />
      </div>
    </PanelCard>
  )
}
