import * as React from "react"
import {
  CalendarIcon,
  CircleDotIcon,
  GitMergeIcon,
  MessageSquareTextIcon,
  SettingsIcon,
  ShapesIcon,
  SquareMousePointerIcon,
  TagIcon,
  SendIcon,
  Trash2Icon,
  UserIcon,
} from "lucide-react"

import { FeedbackSettingsView, MergeFeedbackView } from "@/components/admin-dashboard/feedback-windows"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { FeedbackTagsSelect } from "@/components/feedback/feedback-tags-select"
import { ActionQuestion } from "@/components/shared/action-question"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { EmptyRow } from "@/components/shared/feed-card"
import {
  PropertyBoxRow,
  PropertyDate,
  PropertyFact,
  PropertyMenuRow,
  PropertyRows,
} from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import {
  createFeedbackComment,
  deleteFeedbackComment,
  getFeedbackErrorMessage,
  listFeedbackComments,
  updateFeedback,
  type FeedbackCommentItem,
  type FeedbackItem,
  type FeedbackType,
} from "@/lib/api/feedback"
import { FEEDBACK_STATUSES, feedbackStatusDot, feedbackStatusLabels, type FeedbackStatus } from "@/lib/feedback/feedback-status"
import { feedbackTagLabels } from "@/lib/feedback/feedback-tags"
import { feedbackTypeLabels } from "@/lib/feedback/feedback-type"
import { formatDateTime, formatRelativeTime } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { quoteOneLine } from "@/lib/format/quote-text"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { showErrorToast } from "@/lib/toast/error-toast"

/** The reply row already holds what a reply needs. */
const NOTHING_TICKED: readonly string[] = []

/** The server's own limit on one reply. */
const REPLY_MAX_LENGTH = 5000

/**
 * The Feedback tab's right panel: the thread open (Tyler, 8 Nov 2026:
 * "Clicking on the feedback thread should open its thread on the right panel
 * to see all the replies and I can also reply to it in the footer"). It
 * replaced the comments window, in the CRM's one record frame:
 *
 * - **Header:** the feedback on one line (it has no title of its own), then
 *   its type, status and votes.
 * - **Body:** Details (who, when, type, status, tags, the last three changed
 *   right there), the feedback as written with its screenshot, then every
 *   reply oldest first. A reply its writer or an admin may delete has a bin.
 * - **Footer:** a reply box, and the ⋮ with Feedback settings, Merge and Delete. Enter sends, Shift+Enter starts a new line. The
 *   author is told, as a reply from the member board tells them.
 *
 * `onRepliesChange` tells the list a reply came or went, so the row's count
 * follows at once.
 */
export function FeedbackThreadPanel({
  feedback,
  openId,
  candidates,
  onUpdated,
  onMerged,
  onDelete,
  onRepliesChange,
}: {
  /** The thread open, or null when there is none or it has gone. */
  feedback: FeedbackItem | null
  openId: string | undefined
  /** Everything on the board, for Merge to pick from. */
  candidates: FeedbackItem[]
  onUpdated: (feedback: FeedbackItem) => void
  onMerged: (sourceId: string, target: FeedbackItem) => void
  /** Deletes it, once its question has been answered. */
  onDelete: (feedback: FeedbackItem) => Promise<void>
  onRepliesChange: (feedbackId: string, change: number) => void
}) {
  if (!feedback) {
    return (
      <EmptyRecord
        hideLabel="Hide the thread"
        title="Thread"
        icon={<SquareMousePointerIcon aria-hidden />}
        line={openId ? "That feedback is not there any more." : "Click a piece of feedback to read its thread here."}
      />
    )
  }
  return (
    <OpenThread
      feedback={feedback}
      candidates={candidates}
      onUpdated={onUpdated}
      onMerged={onMerged}
      onDelete={onDelete}
      onRepliesChange={onRepliesChange}
    />
  )
}

function OpenThread({
  feedback,
  candidates,
  onUpdated,
  onMerged,
  onDelete,
  onRepliesChange,
}: {
  feedback: FeedbackItem
  /** Everything on the board, for Merge to pick from. */
  candidates: FeedbackItem[]
  onUpdated: (feedback: FeedbackItem) => void
  onMerged: (sourceId: string, target: FeedbackItem) => void
  /** Deletes it, once its question has been answered. */
  onDelete: (feedback: FeedbackItem) => Promise<void>
  onRepliesChange: (feedbackId: string, change: number) => void
}) {
  const [run, saving] = useAsyncAction(getFeedbackErrorMessage)
  // The replies as read, then as added and deleted here.
  const [replies, setReplies] = React.useState<FeedbackCommentItem[] | null>(null)
  const load = useLoad(() => listFeedbackComments(feedback.id), getFeedbackErrorMessage, {
    keys: [feedback.id],
    onLoad: (data) => setReplies(data.comments),
  })
  const [deleteTarget, setDeleteTarget] = React.useState<FeedbackCommentItem | null>(null)
  const [runDelete, deleting] = useAsyncAction(getFeedbackErrorMessage)
  const bottomRef = React.useRef<HTMLDivElement | null>(null)

  /** One line of Details picked: saved at once, with the rest as it was. */
  const save = (changed: Partial<Pick<FeedbackItem, "type" | "status" | "tags">>) => {
    if (saving) return
    const { type, status, tags, message } = { ...feedback, ...changed }
    void run(async () => onUpdated(await updateFeedback({ feedbackId: feedback.id, type, status, tags, message })))
  }

  const removeReply = () => {
    if (!deleteTarget) return
    const target = deleteTarget
    void runDelete(async () => {
      await deleteFeedbackComment(target.id)
      setReplies((current) => (current ?? []).filter((reply) => reply.id !== target.id))
      onRepliesChange(feedback.id, -1)
      setDeleteTarget(null)
    })
  }

  const actions: RecordAction[] = [
    {
      tick: "settings",
      label: "Feedback settings",
      short: "Settings",
      icon: SettingsIcon,
      width: "20.4rem",
      view: (dropdown) => <FeedbackSettingsView {...dropdown} feedback={feedback} onUpdated={onUpdated} />,
    },
    {
      tick: "merge",
      label: "Merge into another",
      short: "Merge",
      icon: GitMergeIcon,
      width: "20.4rem",
      view: (dropdown) => (
        <MergeFeedbackView {...dropdown} feedback={feedback} candidates={candidates} onMerged={onMerged} />
      ),
    },
    {
      tick: "delete",
      label: "Delete feedback",
      short: "Delete",
      icon: Trash2Icon,
      destructive: true,
      view: (dropdown) => (
        <ActionQuestion
          {...dropdown}
          {...deleteFeedbackQuestion(feedback)}
          describeError={getFeedbackErrorMessage}
          work={() => onDelete(feedback)}
        />
      ),
    },
  ]

  const line = [
    feedbackTypeLabels[feedback.type],
    feedbackStatusLabels[feedback.status],
    `${feedback.vote_count} ${plural(feedback.vote_count, "vote", "votes")}`,
  ].join(" · ")

  return (
    <>
      <RecordFrame
        hideLabel="Hide the thread"
        avatar={<MessageSquareTextIcon aria-hidden />}
        title={feedback.message.replace(/\s+/g, " ").trim()}
        line={line}
        status={{ label: feedbackStatusLabels[feedback.status], dot: feedbackStatusDot[feedback.status] }}
        body={
          <>
            <RecordDetails storageId="admin-feedback-details">
              <PropertyRows>
                <PropertyFact icon={<UserIcon />} label="From" value={feedback.author_name} />
                <PropertyFact
                  icon={<CalendarIcon />}
                  label="Posted"
                  value={<PropertyDate time value={feedback.created_at} />}
                />
                <PropertyMenuRow
                  icon={<ShapesIcon />}
                  label="Type"
                  value={feedbackTypeLabels[feedback.type]}
                  busy={saving}
                  options={Object.entries(feedbackTypeLabels).map(([value, label]) => ({ value, label }))}
                  selected={feedback.type}
                  onPick={(type) => save({ type: type as FeedbackType })}
                />
                <PropertyMenuRow
                  icon={<CircleDotIcon />}
                  label="Status"
                  value={feedbackStatusLabels[feedback.status]}
                  busy={saving}
                  options={FEEDBACK_STATUSES.map((value) => ({ value, label: feedbackStatusLabels[value] }))}
                  selected={feedback.status}
                  onPick={(status) => save({ status: status as FeedbackStatus })}
                />
                <PropertyBoxRow
                  icon={<TagIcon />}
                  label="Tags"
                  value={feedback.tags.length ? feedback.tags.map((tag) => feedbackTagLabels[tag]).join(", ") : "None"}
                  tone={feedback.tags.length ? "plain" : "empty"}
                >
                  <FeedbackTagsSelect
                    value={feedback.tags}
                    disabled={saving}
                    onChange={(tags) => save({ tags })}
                    className="w-full"
                  />
                </PropertyBoxRow>
              </PropertyRows>
            </RecordDetails>
            <section className="grid gap-2" aria-label="The feedback">
              <p className="text-sm whitespace-pre-wrap">{feedback.message}</p>
              {feedback.attachment_url ? (
                <a
                  href={feedback.attachment_url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Open the screenshot at full size"
                  className="block w-fit max-w-full rounded-lg"
                >
                  <img
                    src={feedback.attachment_url}
                    alt="Screenshot attached to this feedback"
                    loading="lazy"
                    className="max-h-48 max-w-full rounded-lg border"
                  />
                </a>
              ) : null}
            </section>

            <section className="grid gap-2 border-t pt-3.75" aria-label="Replies">
              <h3 className="px-0.5 text-sm font-medium text-muted-foreground">
                {replies && replies.length
                  ? `${replies.length} ${plural(replies.length, "reply", "replies")}`
                  : "Replies"}
              </h3>
              {load.error && !replies ? (
                <span className="grid justify-items-start gap-2 text-sm text-muted-foreground">
                  {load.error}
                  <Button type="button" variant="outline" size="sm" onClick={load.retry}>
                    Try again
                  </Button>
                </span>
              ) : replies === null ? null : replies.length === 0 ? (
                <EmptyRow className="py-4">No replies yet.</EmptyRow>
              ) : (
                <ol className="grid gap-3">
                  {replies.map((reply) => (
                    <ReplyRow key={reply.id} reply={reply} onDelete={() => setDeleteTarget(reply)} />
                  ))}
                </ol>
              )}
              <div ref={bottomRef} />
            </section>
          </>
        }
        footer={
          <ReplyBox
            actions={actions}
            feedbackId={feedback.id}
            onSent={(reply) => {
              setReplies((current) => [...(current ?? []), reply])
              onRepliesChange(feedback.id, 1)
              // After the new reply is drawn, so it is the one in view.
              requestAnimationFrame(() => bottomRef.current?.scrollIntoView({ block: "end" }))
            }}
          />
        }
      />
      <QuestionDropdown
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title="Delete this reply?"
        description={
          deleteTarget
            ? `${quoteOneLine(deleteTarget.message)} by ${deleteTarget.author_name} goes. This cannot be undone.`
            : null
        }
        confirmLabel="Delete reply"
        loading={deleting}
        onConfirm={removeReply}
      />
    </>
  )
}

/** What Delete asks, the same from a row and from the thread's footer. */
export function deleteFeedbackQuestion(feedback: FeedbackItem | null) {
  return {
    title: "Delete this feedback item?",
    description: feedback
      ? `${quoteOneLine(feedback.message)} goes, along with its replies and votes. ${feedback.author_name} is not told. This cannot be undone.`
      : "",
    confirmLabel: "Delete item",
  }
}

/** One reply: the writer's initial, name and when, the words, and a bin when they may go. */
function ReplyRow({ reply, onDelete }: { reply: FeedbackCommentItem; onDelete: () => void }) {
  return (
    <li className="group/reply flex items-start gap-2.5">
      <span
        aria-hidden
        className="flex size-7 shrink-0 items-center justify-center rounded-full border bg-muted text-xs font-medium text-muted-foreground"
      >
        {reply.author_name.trim().charAt(0).toUpperCase() || "?"}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-baseline gap-1.5 text-sm">
          <span className="min-w-8 shrink-[2] truncate font-medium">{reply.author_name}</span>
          <span className="min-w-0 truncate text-xs text-muted-foreground">
            {formatRelativeTime(reply.created_at, formatDateTime)}
          </span>
        </p>
        <p className="mt-0.5 text-sm break-words whitespace-pre-wrap">{reply.message}</p>
      </div>
      {reply.can_delete ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={`Delete the reply by ${reply.author_name}`}
          className="shrink-0 text-muted-foreground hover:text-destructive"
          onClick={onDelete}
        >
          <Trash2Icon className="size-3.5" />
        </Button>
      ) : null}
    </li>
  )
}

/**
 * The reply box at the foot of the thread. Enter sends and Shift+Enter starts a
 * new line. What is typed stays in the box when a send fails, so nothing is
 * lost over something that can be tried again.
 */
function ReplyBox({
  feedbackId,
  actions,
  onSent,
}: {
  feedbackId: string
  /** What can be done to the feedback, in the footer's ⋮. */
  actions: RecordAction[]
  onSent: (reply: FeedbackCommentItem) => void
}) {
  const [text, setText] = React.useState("")
  const [sending, setSending] = React.useState(false)

  const send = async () => {
    if (sending) return
    const message = text.trim()
    if (!message) {
      showErrorToast("Write a reply first.")
      return
    }
    setSending(true)
    try {
      const reply = await createFeedbackComment({ feedbackId, message })
      setText("")
      onSent(reply)
    } catch (error) {
      showErrorToast(getFeedbackErrorMessage(error))
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
      <Textarea
        aria-label="Your reply"
        placeholder="Write a reply. Shift+Enter for a new line"
        rows={2}
        maxLength={REPLY_MAX_LENGTH}
        value={text}
        className="min-h-16 resize-none bg-background"
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return
          event.preventDefault()
          void send()
        }}
      />
      <RecordFooter
        kind="feedback"
        defaults={NOTHING_TICKED}
        label="More for this feedback"
        actions={[
          ...actions,
          { tick: "send", label: "Send", icon: SendIcon, pinned: true, primary: true, busy: sending, act: () => void send() },
        ]}
      />
    </div>
  )
}
