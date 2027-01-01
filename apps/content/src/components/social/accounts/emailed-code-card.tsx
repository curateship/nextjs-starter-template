import * as React from "react"
import { KeyRoundIcon } from "lucide-react"

import { listTimeText } from "@/lib/content-app/list-time"
import { CopyIconButton } from "@/components/content-app/copy-icon-button"
import { PanelCard } from "@/components/shared/panel-card"
import { useNow } from "@/components/video-assets/use-time-so-far"
import { MAIL_CODE_FRESH_MS } from "@/lib/account-emails/mail"
import { loadAccountCode } from "@/lib/api/mailboxes"
import { plural } from "@/lib/format/plural"

const POLL_MS = 10_000

/**
 * The newest code a network emailed this account, for the 15 minutes Content
 * keeps it, with the minutes left (`workspace/docs/mailbox-inbox.md`). Nothing is drawn when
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
  const now = useNow(found !== null)
  if (!found) return null
  const left = now === null ? null : new Date(found.at).getTime() + MAIL_CODE_FRESH_MS - now
  if (left !== null && left <= 0) return null
  const minutes = left === null ? 0 : Math.ceil(left / 60_000)
  return (
    <PanelCard icon={<KeyRoundIcon />} storageId="promo-account-emailed-code" title="Emailed code">
      <div className="flex min-h-14 items-center gap-3 rounded-xl border bg-muted/50 px-3 py-2 text-sm">
        <span className="min-w-0 flex-1">
          <span className="block font-mono text-2xl tracking-widest tabular-nums">{found.code}</span>
          <span className="block text-xs text-muted-foreground [overflow-wrap:anywhere]">
            Emailed to {found.address} · {listTimeText(found.at)}
          </span>
          {/* "Shows", as the network may end the code sooner. */}
          {minutes ? <span className="block text-xs text-muted-foreground">Shows for {minutes} more {plural(minutes, "minute")}</span> : null}
        </span>
        <CopyIconButton text={found.code} label="Copy the code" failed="This browser would not copy. Select the code and copy it by hand." />
      </div>
    </PanelCard>
  )
}
