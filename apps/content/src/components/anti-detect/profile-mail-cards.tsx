import * as React from "react"
import { Link } from "@tanstack/react-router"
import { Loader2Icon, MailIcon, MailOpenIcon, RefreshCwIcon } from "lucide-react"

import { MAKE_EMAIL_ICON } from "@/components/anti-detect/email-task-strip"
import { UnfinishedEmailLine } from "@/components/anti-detect/unfinished-email"
import { DetailNote } from "@/components/dashboard-page/detail-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import type { EmailView, UnfinishedEmail } from "@/lib/api/account-emails"
import { loadNewestMail, mailboxErrorMessage, readMailNow, type ProfileMail } from "@/lib/api/mailboxes"
import { formatInboxTime } from "@/lib/crm/inbox-time"
import { formatTimeAgo } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** The mailboxes made on a profile or seen signed in on it (Emails task 02, part 8). */
export function emailsOnProfile(emails: readonly EmailView[], profileId: string): EmailView[] {
  return emails.filter((email) => email.mailboxProfiles.some((profile) => profile.id === profileId))
}

/**
 * A profile's Email card: each mailbox with how many accounts use it, in red
 * when it was last seen signed out here, a sign-up nobody finished, and Make
 * an email at its foot.
 */
export function ProfileEmailCard({
  profileId,
  emails,
  unfinished,
  onShowBrowser,
  onMakeEmail,
}: {
  profileId: string
  emails: readonly EmailView[]
  /** What was started in its browser and left, if anything. */
  unfinished: UnfinishedEmail | undefined
  /** Left out while its browser already shows. */
  onShowBrowser?: () => void
  onMakeEmail: () => void
}) {
  return (
    <PanelCard icon={<MailIcon />} storageId="promo-profile-email" title="Email" meta={emails.length || undefined}>
      {emails.length ? (
        <ul className="grid gap-1.5">
          {emails.map((email) => (
            <li key={email.id} className="flex min-w-0 items-center justify-between gap-2 text-sm">
              <Link to="/admin/anti-detect" search={{ section: "emails", open: email.id }} className="truncate font-medium hover:underline">
                {email.address}
              </Link>
              <span className="shrink-0 text-xs text-muted-foreground">
                {email.signIns.some((seen) => seen.profileId === profileId && !seen.signedIn) ? (
                  <>
                    <span className="text-destructive">Signed out</span>
                    {" · "}
                  </>
                ) : null}
                {email.accounts.length ? `${email.accounts.length} ${plural(email.accounts.length, "account")}` : "Free"}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <DetailNote>No email yet</DetailNote>
      )}
      {unfinished ? <UnfinishedEmailLine work={unfinished} onShowBrowser={onShowBrowser} /> : null}
      <Button type="button" variant="outline" size="sm" className="justify-self-start bg-background" onClick={onMakeEmail}>
        {MAKE_EMAIL_ICON}
        Make an email
      </Button>
    </PanelCard>
  )
}

const READING_MS = 2_000
const QUIET_MS = 15_000

/** The three newest messages of a profile's mailboxes, while its browser shows in the middle (part 16). */
export function NewestMailCard({ profileId }: { profileId: string }) {
  const [mail, setMail] = React.useState<ProfileMail | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [asking, setAsking] = React.useState(false)

  const read = React.useCallback(async () => {
    try {
      setMail(await loadNewestMail(profileId))
      setError(null)
    } catch (failure) {
      setError(mailboxErrorMessage(failure))
    }
  }, [profileId])
  const reading = Boolean(mail?.reading)
  React.useEffect(() => {
    let live = true
    const tick = () => {
      if (live) void read()
    }
    tick()
    const timer = setInterval(tick, reading ? READING_MS : QUIET_MS)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [read, reading])

  async function readNow() {
    setAsking(true)
    try {
      await readMailNow({ profileId })
      await read()
    } catch (failure) {
      showErrorToast(mailboxErrorMessage(failure))
    } finally {
      setAsking(false)
    }
  }

  return (
    <PanelCard icon={<MailOpenIcon />} storageId="promo-profile-newest-mail" title="Newest mail">
      {!mail ? (
        error ? (
          <ErrorRow message={error} onRetry={() => void read()} />
        ) : (
          <LoadingRow label="Reading the newest mail" />
        )
      ) : mail.mailboxes === 0 ? (
        <DetailNote>No Gmail or Outlook mailbox was made on this profile or seen signed in on it yet.</DetailNote>
      ) : (
        <>
          {mail.rows.length ? (
            <ul className="grid gap-2.5">
              {mail.rows.map((row) => (
                <li key={`${row.emailId}-${row.key}`} className="text-sm">
                  <Link
                    to="/admin/anti-detect"
                    search={{ section: "emails", open: row.emailId, inbox: row.emailId, message: row.key }}
                    className="grid min-w-0 gap-0.5 rounded-sm hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <span className="flex min-w-0 items-baseline justify-between gap-2">
                      <span className={cn("truncate", row.unread ? "font-semibold" : "font-medium")}>{row.senderName || row.senderAddress}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{formatInboxTime(row.receivedAt)}</span>
                    </span>
                    <span className="truncate text-xs text-muted-foreground">{row.subject || "No subject"}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : mail.readAt ? (
            <p className="text-sm">No mail</p>
          ) : null}
          {mail.error && !mail.reading ? <p className="text-sm text-destructive">{mail.error}</p> : null}
          <DetailNote>{mail.reading ? "Reading it now" : mail.readAt ? `Last read: ${formatTimeAgo(mail.readAt)}` : "Not read yet"}</DetailNote>
          <Button type="button" variant="outline" size="sm" className="justify-self-start bg-background" disabled={asking || mail.reading} onClick={() => void readNow()}>
            {asking || mail.reading ? <Loader2Icon className="animate-spin" /> : <RefreshCwIcon />}
            Read now
          </Button>
        </>
      )}
    </PanelCard>
  )
}
