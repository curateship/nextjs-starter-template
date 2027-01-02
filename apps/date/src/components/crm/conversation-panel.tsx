import * as React from "react"
import {
  BanIcon,
  BotIcon,
  ClockIcon,
  ForwardIcon,
  InboxIcon,
  MailOpenIcon,
  PaperclipIcon,
  SparklesIcon,
  StarIcon,
  UserIcon,
  UserPlusIcon,
  UsersIcon,
} from "lucide-react"

import { ForwardView } from "@/components/crm/forward-view"
import { LeadDetails } from "@/components/crm/lead-details"
import { deleteLeadAction } from "@/components/crm/lead-record"
import { ReplyComposer } from "@/components/crm/reply-composer"
import {
  changeReplyDraft,
  changeReplyFiles,
  undoHeldReply,
  useReplyStore,
  useSecondsLeft,
  type PendingReply,
  type ReplyFile,
} from "@/components/crm/reply-store"
import { PickTimeView } from "@/components/crm/send-later"
import { ActionQuestion } from "@/components/shared/action-question"
import { ViewDropdown } from "@/components/shared/clicked-dropdown"
import type { RecordAction } from "@/components/shared/record-footer"
import {
  cancelScheduledConversationReply,
  changeScheduledConversationReply,
  getCrmErrorMessage,
} from "@/lib/api/crm/inbox"
import { formatSendAt } from "@/lib/crm/send-later"
import { RecordCollapseAll, RecordCollapseAllButton } from "@/components/shared/collapse-all"
import { DashboardCardHeader, dashboardCardHeadingClassName } from "@/components/shared/dashboard-card-header"
import { RightPanelCover, useRightCover } from "@/components/shared/notes/page-cover"
import { PanelCard } from "@/components/shared/panel-card"
import { SidePanelCollapseButton } from "@/components/shared/three-panels"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { Conversation, ConversationFile, ConversationMessage, ScheduledReply } from "@/lib/api/crm/inbox"
import { addLeadToContactList, getLeadErrorMessage, type LeadPanel as LeadRecord } from "@/lib/api/crm/leads"
import { crmFileNameFromUrl } from "@/lib/crm/crm"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { showErrorToast } from "@/lib/toast/error-toast"
import { initialsFor } from "@/lib/crm/inbox-time"
import { htmlToText, splitQuotedText } from "@/lib/crm/message-text"
import { formatClockTime, formatDate } from "@/lib/format/format-time"
import { formatFileSize } from "@/lib/format/format-bytes"
import { PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import { cn } from "@/lib/utils"

/**
 * The right panel of the CRM dashboard (the Admin 3 panel design, 7 Nov
 * 2026; Tyler: "Right panel shows the full conversation and information about
 * that contact"): one conversation, oldest message at the top, the folding
 * Contact card and the box to answer it at the foot.
 *
 * Drawn as a back-and-forth rather than as a stack of email cards. Theirs sit
 * left in a plain bubble and ours sit right in a tinted one, which is the
 * shape anybody reading a conversation already knows. **Which way a message
 * went is said three ways** — the side, the fill, and a label a screen reader
 * can hear — so it never rests on colour alone.
 *
 * Nobody's address is repeated on every message. It is the same two people the
 * whole way down, so it is said once in the header.
 *
 * The header is the person and the Save star. The contact's facts are in
 * Details under it (`LeadDetails`), and what can be done to the conversation
 * is in the footer under the reply box, its ⋮ last (Tyler, 30 Dec 2026: "Move
 * the 3 dot and its action buttons to th bottom footer").
 */
export function ConversationPanel({
  conversation,
  lead,
  siteTags,
  leadName,
  leadEmail,
  loading,
  emptyLine,
  canSend,
  replyFrom,
  onSavedChange,
  onMarkUnread,
  onRobot,
  onSummarise,
  onBlockSender,
  onLeadChanged,
  onFetchBody,
  onSent,
  onDraft,
  onScheduledChanged,
  onOpenContact,
  onDeleteLead,
}: {
  conversation: Conversation | null
  /** Who it is with, or null while that is still being read. */
  lead: LeadRecord | null
  /** Every tag the site uses, offered in Details → Tags. */
  siteTags: string[]
  leadName: string | null
  leadEmail: string | null
  loading: boolean
  /**
   * Said when no conversation can open because the list is empty, such as
   * "No mail has arrived yet." Null while the list has rows.
   */
  emptyLine: string | null
  canSend: boolean
  /**
   * The whole From line a reply will carry, for the footnote under Send, and
   * null when there is no address for mail to arrive at.
   */
  replyFrom: string | null
  onSavedChange: (saved: boolean) => void
  onMarkUnread: () => void
  /** "Not a robot" or "Move to Other" (CRM task 38, part 4). */
  onRobot: (robot: boolean) => void
  /** Writes what the conversation is about, through the metered AI path. */
  onSummarise: () => Promise<void>
  /** Blocks the address this conversation is with, and closes the thread. False when it could not, having said why. */
  onBlockSender: () => Promise<boolean>
  onLeadChanged: () => void
  onFetchBody: (messageId: string) => Promise<void>
  /** A forward went out. */
  onSent: () => void
  onDraft: () => Promise<string>
  /** A reply was scheduled, moved or cancelled, so the conversation is read again. */
  onScheduledChanged: () => void
  /** Opens the person in Subscribers, for a lead already on the list. */
  onOpenContact?: (contactId: string) => void
  /** Asks, then deletes the lead. Left out where the list is conversations, not leads. */
  onDeleteLead?: () => void
}) {
  const endRef = React.useRef<HTMLDivElement | null>(null)
  const cover = useRightCover()
  // A reply sent and waiting out its ten seconds, drawn at the foot of the
  // conversation with Undo (CRM task 38, part 1).
  const replies = useReplyStore()
  const held = conversation ? (replies.pending[conversation.id] ?? null) : null
  const holding = held !== null
  const [summarising, setSummarising] = React.useState(false)
  const [runAdd, adding] = useAsyncAction(getLeadErrorMessage)
  const summarise = () => {
    if (summarising) return
    setSummarising(true)
    void onSummarise().finally(() => setSummarising(false))
  }

  // The newest mail is at the bottom, so that is where the panel opens. Every
  // mail client does this, and starting at the top of a long thread means
  // scrolling past mail you have already read to find the one that is new.
  //
  // Scrolled to by a marker at the end of the list rather than by setting the
  // scroll box's own offset, which would need a handle on a Radix viewport
  // this component does not own.
  React.useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" })
    // Again once the person has been read: Details takes room over the messages.
  }, [conversation?.id, conversation?.messages.length, holding, lead?.id])

  if (!conversation) {
    // No ×, never emptied by hand: the dashboard opens the first row on
    // arrival, so this shows only while that loads or when there is no mail.
    return (
      <div className="relative isolate flex h-full min-h-0 flex-col overflow-hidden bg-card">
        <RightPanelCover />
        <div>
          <DashboardCardHeader className={cn("gap-2.5", cover && "border-b-transparent")}>
            <h2 className={cn(dashboardCardHeadingClassName, "min-w-0 flex-1 truncate")}>
              Conversation
            </h2>
            <SidePanelCollapseButton side="right" label="Hide the conversation" />
          </DashboardCardHeader>
        </div>
        <div className="grid min-h-0 flex-1 place-items-center p-6">
          {/* Nothing to see while it opens, never a loading circle (Tyler, 7 Nov
              2026: "remove the loading circle... in the right panel"). The loading
              row draws nothing and tells a screen reader it is on its way. */}
          {loading ? <LoadingRow label="Opening the conversation" /> : !emptyLine ? null : (
            <div className="grid justify-items-center gap-2 text-center text-sm text-muted-foreground">
              <InboxIcon className="size-6" aria-hidden />
              <p>{emptyLine}</p>
            </div>
          )}
        </div>
      </div>
    )
  }

  const who = leadName?.trim() || leadEmail || "This conversation"
  // The two avatars beside the bubbles: theirs is the person this
  // conversation is with, whichever of their addresses a message came from;
  // ours is the name replies go out under ("Tyler" of "Tyler <leads@…>").
  const theirInitials = initialsFor(leadName, leadEmail ?? "")
  const ourName = replyFrom?.replace(/\s*<[^>]*>\s*$/, "").trim() || null

  const actions: RecordAction[] = [
    { tick: "unread", label: "Mark unread", short: "Unread", icon: MailOpenIcon, act: onMarkUnread },
    {
      tick: "robot",
      label: conversation.robot ? "Not a robot" : "Move to Other",
      icon: conversation.robot ? UserIcon : BotIcon,
      act: () => onRobot(!conversation.robot),
    },
    {
      tick: "forward",
      label: "Forward",
      icon: ForwardIcon,
      view: (dropdown) => <ForwardView {...dropdown} threadId={conversation.id} onSent={onSent} />,
    },
  ]
  if (conversation.canSummarise) {
    actions.push({
      tick: "summarise",
      label: conversation.summary ? "Summarise it again" : "Summarise",
      short: "Summarise",
      icon: SparklesIcon,
      busy: summarising,
      act: summarise,
    })
  }
  if (lead?.contactId && onOpenContact) {
    const { contactId } = lead
    actions.push({
      tick: "list",
      label: "Open in Subscribers",
      short: "Subscriber",
      icon: UsersIcon,
      act: () => onOpenContact(contactId),
    })
  } else if (lead && !lead.contactId) {
    // Writing to you is not asking for a newsletter, so this is the only way a
    // lead joins the list (`workspace/docs/crm/inbox-and-leads.md`).
    actions.push({
      tick: "list",
      label: "Add to subscribers",
      short: "Add",
      icon: UserPlusIcon,
      busy: adding,
      act: () =>
        void runAdd(async () => {
          await addLeadToContactList(lead.id)
          onLeadChanged()
        }),
    })
  }
  // Asks, although nothing is destroyed: a misclick that silently stopped a
  // real customer's mail reaching the inbox is the one failure this feature is
  // shaped around.
  actions.push({
    tick: "block",
    label: "Block this address",
    short: "Block",
    icon: BanIcon,
    destructive: true,
    view: (dropdown) => (
      <ActionQuestion
        {...dropdown}
        title="Block mail from this address?"
        description={`Mail from ${leadEmail ?? "this address"} stops reaching the inbox and this conversation closes. Nothing is deleted: every message is still recorded, and Settings → Email → Blocked senders unblocks the address in one click.`}
        confirmLabel="Block the address"
        destructive={false}
        describeError={getCrmErrorMessage}
        work={onBlockSender}
      />
    ),
  })
  if (onDeleteLead) actions.push(deleteLeadAction(onDeleteLead))

  return (
    <RecordCollapseAll>
    <div className="relative isolate flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <RightPanelCover />
      {/* Wrapped in its own div, so the shell's table line under a header
          never matches this side panel's header (the Admin 3 panel design). */}
      <div>
        <DashboardCardHeader className={cn("gap-2", cover && "border-b-transparent")}>
          <Avatar className="shrink-0">
            <AvatarFallback className="text-xs font-medium">
              {initialsFor(leadName, leadEmail ?? "")}
            </AvatarFallback>
          </Avatar>

          <span className="-my-px grid min-w-0 flex-1 leading-tight">
            <h2 className="font-heading truncate text-[0.891rem] font-medium">
              {who}
            </h2>
            {leadEmail && leadEmail !== who ? (
              <span className="truncate text-xs text-muted-foreground">
                {leadEmail}
              </span>
            ) : null}
          </span>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="-mr-2 shrink-0"
            aria-pressed={conversation.saved}
            aria-label={conversation.saved ? "Saved. Take it out of Saved" : "Save it"}
            onClick={() => onSavedChange(!conversation.saved)}
          >
            <StarIcon
              className={cn(
                "size-4",
                conversation.saved && "fill-amber-400 text-amber-500"
              )}
            />
          </Button>
          <RecordCollapseAllButton />
          <SidePanelCollapseButton side="right" label="Hide the conversation" />
        </DashboardCardHeader>
      </div>

      {/* Over the messages rather than among them, since they open at the
          newest, and folded to their headings until somebody opens them. Open,
          they take at most half the panel and scroll by themselves, and a shadow keeps
          them apart from the messages under them (Tyler, 30 Dec 2026: "so that it doesnt blend in
          with the chatbox"). */}
      {lead ? (
        <ScrollArea className="relative z-10 shrink-0 border-b has-[[data-slot=panel-card][data-state=open]]:shadow-md shadow-black/10 dark:shadow-black/50" viewportClassName="max-h-[45dvh]">
          <div data-side-panel-body="" className={cn("grid grid-cols-[minmax(0,1fr)]", PANEL_GUTTER, "pb-0")}>
            <LeadDetails
              lead={lead}
              siteTags={siteTags}
              onLeadChanged={onLeadChanged}
              storageId="crm-conversation-details"
              startShut
            >
              <ConversationFiles conversation={conversation} />
            </LeadDetails>
          </div>
        </ScrollArea>
      ) : null}

      <ScrollArea className="min-h-0 flex-1">
        <div className="grid gap-1 p-4">
          {conversation.subject ? (
            <p className="pb-2 text-center text-xs text-muted-foreground">
              {conversation.subject}
            </p>
          ) : null}

          {summarising || conversation.summary ? (
            <section
              aria-label="What this conversation is about"
              className="mb-2 grid gap-1.5 rounded-xl bg-muted/50 p-3 text-sm"
            >
              <h3 className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <SparklesIcon className="size-3.5" aria-hidden />
                What this is about
              </h3>
              {summarising ? (
                <p className="text-muted-foreground">Writing…</p>
              ) : (
                <p className="whitespace-pre-wrap">{conversation.summary}</p>
              )}
              {conversation.summaryStale && !summarising ? (
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>Newer mail has come since this was written.</span>
                  <Button type="button" variant="ghost" size="xs" onClick={summarise}>
                    Write it again
                  </Button>
                </div>
              ) : null}
            </section>
          ) : null}

          {conversation.messages.map((message, index) => {
            const previous = conversation.messages[index - 1]
            const next = conversation.messages[index + 1]
            const newDay =
              !previous ||
              new Date(previous.occurred_at).toDateString() !==
                new Date(message.occurred_at).toDateString()
            // Each forward made after this message and before the next one,
            // as a quiet line in its place in time.
            const forwardsHere = conversation.forwards.filter(
              (forward) =>
                forward.forwarded_at >= message.occurred_at &&
                (!next || forward.forwarded_at < next.occurred_at)
            )

            return (
              <React.Fragment key={message.id}>
                {newDay ? (
                  <p className="py-3 text-center text-xs text-muted-foreground">
                    {formatDate(message.occurred_at)}
                  </p>
                ) : null}
                <MessageBubble
                  message={message}
                  initials={
                    message.direction === "out"
                      ? initialsFor(message.fromName || ourName, message.fromEmail)
                      : theirInitials
                  }
                  onFetchBody={() => onFetchBody(message.id)}
                />
                {forwardsHere.map((forward) => (
                  <p
                    key={forward.id}
                    className="flex items-center justify-center gap-1.5 py-2 text-center text-xs text-muted-foreground"
                  >
                    <ForwardIcon className="size-3.5" aria-hidden />
                    Forwarded to {forward.toEmail}, {formatDate(forward.forwarded_at)}{" "}
                    {formatClockTime(forward.forwarded_at)}
                  </p>
                ))}
              </React.Fragment>
            )
          })}
          {conversation.scheduled.map((reply) => (
            <ScheduledReplyBubble
              key={reply.id}
              threadId={conversation.id}
              reply={reply}
              initials={initialsFor(ourName, "")}
              onChanged={onScheduledChanged}
            />
          ))}
          {held ? <HeldReplyBubble held={held} initials={initialsFor(ourName, "")} /> : null}
          <div ref={endRef} aria-hidden />
        </div>
      </ScrollArea>

      {/* Light grey, the reply box white on it (Tyler, 7 Nov 2026: "make the
          whole footer light gray"). */}
      <footer className="shrink-0 border-t bg-muted/50">
        <ReplyComposer
          actions={actions}
          threadId={conversation.id}
          canSend={canSend}
          replyFrom={replyFrom}
          onDraft={onDraft}
          onScheduled={onScheduledChanged}
        />
      </footer>
    </div>
    </RecordCollapseAll>
  )
}


/** Every file the conversation carried, as a group of its Details. None, no group. */
function ConversationFiles({ conversation }: { conversation: Conversation }) {
  const files = conversation.messages.flatMap((message) =>
    message.attachments.map((attachment, index) => ({
      key: `${message.id}-${attachment.id || index}`,
      attachment,
      when: message.occurred_at,
      outbound: message.direction === "out",
    }))
  )
  if (files.length === 0) return null
  return (
    <PanelCard icon={<PaperclipIcon />} storageId="crm-conversation-files" startShut title="Files" meta={files.length}>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-1">
        {files.map(({ key, attachment, when, outbound }) => (
          <li key={key} className="flex items-center gap-2.5 py-1 text-sm">
            <PaperclipIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="grid min-w-0 flex-1">
              {attachment.href ? (
                <a
                  href={attachment.href}
                  target="_blank"
                  rel="noreferrer"
                  className="truncate underline-offset-2 hover:underline"
                >
                  {attachment.filename}
                </a>
              ) : (
                <span className="truncate">{attachment.filename}</span>
              )}
              <span className="truncate text-xs text-muted-foreground">
                {outbound ? "You sent it" : "They sent it"}, {formatDate(when)}
                {attachment.size !== null ? `, ${formatFileSize(attachment.size)}` : ""}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </PanelCard>
  )
}

/**
 * A reply sent and waiting out its ten seconds (CRM task 38, part 1): drawn
 * where it will land, faint, with how long is left and Undo. Undo puts the
 * words and files back in the box. Once it is on its way it says Sending,
 * and Undo goes, because the mail can no longer be pulled back.
 */
function HeldReplyBubble({ held, initials }: { held: PendingReply; initials: string }) {
  const seconds = useSecondsLeft(held.sending ? null : held.sendAt)
  return (
    <article className="flex w-full flex-col items-end gap-1" aria-live="polite">
      <span className="sr-only">You wrote, not sent yet</span>
      <div className="flex w-full min-w-0 flex-row-reverse items-start gap-2">
        <Avatar aria-hidden className="size-7">
          <AvatarFallback className="text-[0.5625rem] font-medium">{initials}</AvatarFallback>
        </Avatar>
        <div className="max-w-[85%] min-w-0 rounded-2xl border border-dashed bg-primary/5 px-3.5 py-2.5 text-sm text-muted-foreground">
          <p className="whitespace-pre-wrap break-words">{held.body}</p>
          {held.files.length ? (
            <p className="mt-1.5 flex items-center gap-1 text-xs">
              <PaperclipIcon className="size-3" aria-hidden />
              {held.files.map((file) => file.name).join(", ")}
            </p>
          ) : null}
        </div>
      </div>
      <p className="flex items-center gap-2 pr-9 text-xs text-muted-foreground">
        {held.sending ? "Sending…" : `Sending in ${seconds}s`}
        {held.sending ? null : (
          <Button type="button" variant="outline" size="xs" onClick={() => undoHeldReply(held.threadId)}>
            Undo
          </Button>
        )}
      </p>
    </article>
  )
}

/**
 * A reply put off to a later time (CRM task 38, part 6), drawn faint where it
 * will land: when it goes, Change and Cancel. Cancel puts its words and files
 * back in the box. One that could not go says why and keeps both buttons, so
 * it can be given a new time. If they wrote again since it was scheduled, it
 * says so: it still goes, unless it is cancelled.
 */
function ScheduledReplyBubble({
  threadId,
  reply,
  initials,
  onChanged,
}: {
  threadId: string
  reply: ScheduledReply
  initials: string
  onChanged: () => void
}) {
  const [changing, setChanging] = React.useState(false)
  const [busy, setBusy] = React.useState(false)

  const cancel = async () => {
    setBusy(true)
    try {
      const back = await cancelScheduledConversationReply(reply.id)
      changeReplyDraft(threadId, (current) => (current.trim() ? `${back.body}\n\n${current}` : back.body))
      changeReplyFiles(threadId, (current) => [
        ...back.files.urls.map((url): ReplyFile => ({
          kind: "media",
          url,
          name: crmFileNameFromUrl(url),
        })),
        ...back.files.uploads.map((upload): ReplyFile => ({ kind: "upload", key: upload.key, name: upload.name })),
        ...current,
      ])
      onChanged()
    } catch (error) {
      showErrorToast(getCrmErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const change = async (sendAt: Date) => {
    setChanging(false)
    setBusy(true)
    try {
      await changeScheduledConversationReply(reply.id, sendAt.toISOString())
      onChanged()
    } catch (error) {
      showErrorToast(getCrmErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="flex w-full flex-col items-end gap-1">
      <span className="sr-only">You wrote, scheduled to go later</span>
      <div className="flex w-full min-w-0 flex-row-reverse items-start gap-2">
        <Avatar aria-hidden className="size-7">
          <AvatarFallback className="text-[0.5625rem] font-medium">{initials}</AvatarFallback>
        </Avatar>
        <div className="max-w-[85%] min-w-0 rounded-2xl border border-dashed bg-primary/5 px-3.5 py-2.5 text-sm text-muted-foreground">
          <p className="whitespace-pre-wrap break-words">{reply.body}</p>
          {reply.fileNames.length ? (
            <p className="mt-1.5 flex items-center gap-1 text-xs">
              <PaperclipIcon className="size-3" aria-hidden />
              {reply.fileNames.join(", ")}
            </p>
          ) : null}
        </div>
      </div>
      <div className="grid justify-items-end gap-1 pr-9 text-xs text-muted-foreground">
        <p className="flex items-center gap-1.5">
          <ClockIcon className="size-3.5" aria-hidden />
          {reply.state === "sending"
            ? "Sending…"
            : reply.state === "failed"
              ? `Could not send: ${reply.error ?? "the email was not accepted."}`
              : `Goes out ${formatSendAt(new Date(reply.send_at))}`}
        </p>
        {reply.wroteSince && reply.state !== "sending" ? <p>They wrote again since you scheduled this.</p> : null}
        {reply.state === "sending" ? null : (
          <div className="flex items-center gap-1.5">
            <Button type="button" variant="outline" size="xs" disabled={busy} onClick={() => setChanging(true)}>
              Change
            </Button>
            {changing ? (
              <ViewDropdown
                label="When this reply goes"
                onClose={() => setChanging(false)}
                view={({ onLeave }) => (
                  <PickTimeView
                    title="When it goes"
                    submitLabel="Move it"
                    initial={new Date(reply.send_at)}
                    back={false}
                    onLeave={onLeave}
                    onPick={(at) => void change(at)}
                  />
                )}
              />
            ) : null}
            <Button type="button" variant="outline" size="xs" disabled={busy} onClick={() => void cancel()}>
              Cancel
            </Button>
          </div>
        )}
      </div>
    </article>
  )
}

function MessageBubble({
  message,
  initials,
  onFetchBody,
}: {
  message: ConversationMessage
  /** The sender's initials, for the avatar beside the bubble. */
  initials: string
  onFetchBody: () => Promise<void>
}) {
  const [showQuoted, setShowQuoted] = React.useState(false)
  const [fetching, setFetching] = React.useState(false)
  const outbound = message.direction === "out"

  const split =
    !message.isHtml && message.body
      ? splitQuotedText(message.body)
      : { own: message.body ?? "", quoted: null }

  return (
    <article
      className={cn(
        "flex w-full flex-col gap-1",
        outbound ? "items-end" : "items-start"
      )}
    >
      {/* Said in words, not only in the shape, so a screen reader can tell the
          two apart. The bubble itself carries no label at all. */}
      <span className="sr-only">{outbound ? "You wrote" : "They wrote"}</span>

      {/* The sender's initials beside each bubble, theirs on the left and
          ours on the right (Tyler, 9 Nov 2026: "the conversation should show
          avatar too"), drawn as the lists' rows draw it. */}
      <div className={cn("flex w-full min-w-0 items-start gap-2", outbound && "flex-row-reverse")}>
      <Avatar aria-hidden className="size-7">
        <AvatarFallback className="text-[0.5625rem] font-medium">
          {initials}
        </AvatarFallback>
      </Avatar>
      <div
        className={cn(
          "max-w-[85%] min-w-0 rounded-2xl px-3.5 py-2.5 text-sm",
          outbound
            ? "bg-primary/10 text-foreground"
            : "bg-muted text-foreground"
        )}
      >
        {!message.bodyReady ? (
          <div className="grid justify-items-start gap-2">
            <p className="text-muted-foreground">
              {message.bodyGaveUp
                ? "The words of this email could not be fetched."
                : "The words of this email are still on their way."}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={fetching}
              onClick={async () => {
                setFetching(true)
                try {
                  await onFetchBody()
                } finally {
                  setFetching(false)
                }
              }}
            >
              {fetching ? "Trying…" : "Try again"}
            </Button>
          </div>
        ) : message.isHtml ? (
          // Somebody else's HTML is not put into this page. It is read as
          // text, which loses the formatting and cannot run anything.
          <p className="break-words whitespace-pre-wrap">
            {htmlToText(message.body ?? "")}
          </p>
        ) : (
          <>
            <p className="break-words whitespace-pre-wrap">{split.own}</p>
            {split.quoted ? (
              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => setShowQuoted((shown) => !shown)}
                  className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                >
                  {showQuoted ? "Hide earlier text" : "Show earlier text"}
                </button>
                {showQuoted ? (
                  <p className="mt-2 border-l-2 pl-3 text-xs break-words whitespace-pre-wrap text-muted-foreground">
                    {split.quoted}
                  </p>
                ) : null}
              </div>
            ) : null}
          </>
        )}

        {message.attachments.length > 0 ? (
          <ul className="mt-2.5 grid gap-1.5 border-t pt-2">
            {message.attachments.map((attachment, index) => (
              <li key={attachment.id || `${attachment.filename}-${index}`}>
                <FileLine file={attachment} />
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      </div>

      <time
        dateTime={message.occurred_at}
        className={cn("px-1 text-xs text-muted-foreground tabular-nums", outbound ? "mr-9" : "ml-9")}
      >
        {formatClockTime(message.occurred_at)}
      </time>
    </article>
  )
}

/** What a file that is not stored says instead of opening (CRM task 21). */
const FILE_STATE_WORDS: Record<Exclude<ConversationFile["state"], "ready">, string | null> = {
  fetching: "On its way",
  "gave-up": "Could not be fetched",
  "too-big": "Too big to keep, over 25 MB",
  "no-storage": "Set up file storage to open it",
  "names-only": null,
}

const PICTURE_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"])

/**
 * A stored picture, drawn small. Fetched and shown from memory rather than
 * pointed at by the picture's own address: the local dev server answers an
 * `<img>` request to an app route with a 404 (it asks for a static file), and
 * a fetch is answered like any other request.
 */
function PictureLine({ href, filename }: { href: string; filename: string }) {
  const [shown, setShown] = React.useState<{ for: string; url: string } | null>(null)
  React.useEffect(() => {
    let url: string | null = null
    let cancelled = false
    fetch(href, { credentials: "same-origin" })
      .then((response) => (response.ok ? response.blob() : null))
      .then((blob) => {
        if (cancelled || !blob) return
        url = URL.createObjectURL(blob)
        setShown({ for: href, url })
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [href])
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="grid max-w-56 gap-1 text-xs text-muted-foreground hover:text-foreground"
    >
      {shown?.for === href ? (
        <img src={shown.url} alt={filename} className="max-h-40 rounded-lg border object-cover" />
      ) : (
        <span className="grid h-20 place-items-center rounded-lg border bg-muted/50">
          <PaperclipIcon className="size-4" aria-hidden />
        </span>
      )}
      <span className="truncate">{filename}</span>
    </a>
  )
}

/**
 * One file in a bubble: a small picture for a stored picture, a link for any
 * other stored file, and otherwise its name with why it does not open.
 */
export function FileLine({ file }: { file: ConversationFile }) {
  const size = file.size !== null ? formatFileSize(file.size) : null
  if (file.href && PICTURE_TYPES.has((file.contentType ?? "").toLowerCase())) {
    return <PictureLine href={file.href} filename={file.filename} />
  }
  const words = file.href ? null : FILE_STATE_WORDS[file.state as Exclude<ConversationFile["state"], "ready">]
  const inner = (
    <>
      <PaperclipIcon className="size-3.5 shrink-0" aria-hidden />
      <span className="min-w-0 truncate">{file.filename}</span>
      {size ? <span className="shrink-0">{size}</span> : null}
      {words ? <span className="shrink-0 italic">{words}</span> : null}
    </>
  )
  return file.href ? (
    <a
      href={file.href}
      className="flex items-center gap-2 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
    >
      {inner}
    </a>
  ) : (
    <span className="flex items-center gap-2 text-xs text-muted-foreground">{inner}</span>
  )
}
