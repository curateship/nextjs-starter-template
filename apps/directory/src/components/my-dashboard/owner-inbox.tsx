import * as React from "react"
import { Link, useRouter } from "@tanstack/react-router"
import { MailIcon } from "lucide-react"

import { MemberListCard, MemberRow, MemberRowLine } from "@/components/my-dashboard/member-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { getOwnerDeskErrorMessage, setMessageAnswered } from "@/lib/api/my-dashboard/owner"
import { formatDateTime } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { INBOX_KIND_LABELS, type InboxItem } from "@/lib/my-dashboard/desk"
import { BUSINESS_ENTRY_PATHS } from "@/lib/my-dashboard/entries"
import { INBOX_SHOWN, messagesToAnswer } from "@/lib/my-dashboard/inbox"

/** What the button that opens the rest of it says, by the window it opens. */
const OPENS: Record<NonNullable<InboxItem["opens"]>["search"], { entry: "jobs" | "properties"; label: string }> = {
  applicants: { entry: "jobs", label: "See applicants" },
  enquiries: { entry: "properties", label: "See enquiries" },
  viewings: { entry: "properties", label: "See viewings" },
  applications: { entry: "properties", label: "See applications" },
}

/**
 * Everybody who wrote, applied, signed up or booked, newest first (task
 * directory/52, Parts 3, 12 and 48). Replying is the owner's own email: the
 * site never sends one person's words on for the other.
 */
export function OwnerInbox({ items }: { items: InboxItem[] }) {
  const toAnswer = messagesToAnswer(items, null)
  const [all, setAll] = React.useState(false)
  return (
    <MemberListCard
      title="Messages"
      line={
        items.length
          ? `${toAnswer ? `${toAnswer.toLocaleString()} to answer. ` : ""}Everybody who reached you, newest first. Messages are kept for 30 days.`
          : "Nobody has written yet. Messages, applications, sign-ups and enquiries show here."
      }
    >
      {items.length ? (
        <>
          {(all ? items : items.slice(0, INBOX_SHOWN)).map((item) => (
            <InboxRow key={item.id} item={item} />
          ))}
          {items.length > INBOX_SHOWN ? (
            <li className="px-4 py-3">
              <Button type="button" variant="ghost" size="sm" aria-expanded={all} onClick={() => setAll(!all)}>
                {all ? "Show fewer" : `Show all ${items.length}`}
              </Button>
            </li>
          ) : null}
        </>
      ) : null}
    </MemberListCard>
  )
}

function InboxRow({ item }: { item: InboxItem }) {
  const { message, opens } = item
  const replyTo = `mailto:${encodeURIComponent(item.email)}?subject=${encodeURIComponent(item.about)}`
  return (
    <MemberRow
      name={item.name}
      href={null}
      badge={
        <>
          <Badge variant="outline">{INBOX_KIND_LABELS[item.kind]}</Badge>
          {message && !item.open ? <Badge variant="secondary">Answered</Badge> : null}
        </>
      }
      actions={
        <>
          <Button asChild variant="outline" size="sm">
            <a href={replyTo} aria-label={`Reply by email to ${item.name}`}>
              <MailIcon />
              Reply by email
            </a>
          </Button>
          {opens ? (
            <Button asChild variant="ghost" size="sm">
              <Link
                to={BUSINESS_ENTRY_PATHS[OPENS[opens.search].entry]}
                search={{ ...(item.listingId ? { listing: item.listingId } : {}), [opens.search]: opens.id }}
                aria-label={`${OPENS[opens.search].label} for ${item.about}`}
              >
                {OPENS[opens.search].label}
              </Link>
            </Button>
          ) : null}
          {message ? <AnsweredButton messageId={message.id} answered={!item.open} name={item.name} /> : null}
        </>
      }
    >
      <MemberRowLine>
        {item.about} · {formatDateTime(item.at)}
      </MemberRowLine>
      {item.text ? <p className="text-sm whitespace-pre-line wrap-anywhere">{item.text}</p> : null}
      {message?.emailFailed ? <MemberRowLine>The email about this one never reached you, so this is the only copy.</MemberRowLine> : null}
    </MemberRow>
  )
}

function AnsweredButton({ messageId, answered, name }: { messageId: string; answered: boolean; name: string }) {
  const router = useRouter()
  const [run, busy] = useAsyncAction(getOwnerDeskErrorMessage)
  const words = answered ? "Not answered yet" : "Mark as answered"
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={busy}
      aria-label={`${words}: ${name}`}
      onClick={() =>
        void run(async () => {
          await setMessageAnswered(messageId, !answered)
          await router.invalidate()
        })
      }
    >
      {words}
    </Button>
  )
}
