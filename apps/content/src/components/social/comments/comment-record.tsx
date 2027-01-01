import * as React from "react"
import {
  ArrowUpIcon,
  CalendarIcon,
  EyeIcon,
  FolderIcon,
  MapPinIcon,
  MessageSquareTextIcon,
  SettingsIcon,
  RefreshCwIcon,
  ReplyIcon,
  SparklesIcon,
  Trash2Icon,
  UserIcon,
} from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyDate, PropertyFact, PropertyMenuRow, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { STATUS_DOT, type StatusTone } from "@/components/shared/status-label"
import { askAction } from "@/components/content-app/ask-action"
import type { RecordWork } from "@/components/shared/three-panel/record-actions"
import { NetworkIcon } from "@/components/social/network-icon"
import { usePromoGuest } from "@/components/social/guest/guest-mode"
import { openOnRedditAction } from "@/components/social/reddit/finds-list"
import { LoadingRow } from "@/components/ui/loading-row"
import { checkComments, deleteComment, editComment, getCommentsErrorMessage, getReplyErrorMessage, loadComments, markNotExample, type CommentRow } from "@/lib/api/social/comments"
import { commentStateWords, toAnswerText } from "@/lib/social/wording"
import { showErrorToast } from "@/lib/toast/error-toast"

import { CommentRepliesCard } from "./comment-replies"
import { EditCommentForm } from "./edit-comment-form"

const TONES: Record<string, StatusTone> = { There: "live", "There for you": "live", Gone: "wrong", Reading: "coming", "Could not read": "wrong", "Not read yet": "waiting", "Deleted by you": "quiet" }

/** How a sent comment stands: one word and its colour, in its row and its dot. `detail` says it in a sentence. */
export function commentStatus(row: CommentRow): { label: string; tone: StatusTone; detail: string } {
  if (row.changing) return { label: row.changing === "delete" ? "Deleting" : "Editing", tone: "coming", detail: "The browser is changing it on Reddit." }
  const { label, detail } = commentStateWords(row)
  return { label, detail, tone: TONES[label] ?? "quiet" }
}

export const commentTitle = (title: string) => title || "A post with no title"
export const accountName = (handle: string | undefined) => (handle ? `u/${handle}` : "An account not signed in")

/** What can be done to one sent comment, from its row and its record. */
export function commentActions(row: CommentRow, work: RecordWork, guest: boolean): RecordAction[] {
  const changeable = !row.deletedAt && row.changing === null
  return [
    ...(row.deletedAt
      ? []
      : [
          {
            tick: "check",
            label: "Check again",
            short: "Check",
            icon: RefreshCwIcon,
            primary: true,
            busy: row.checking,
            refusal: row.checking ? "It is being read already." : null,
            act: () => work.act(row.id, () => checkComments([row.id])),
          },
        ]),
    openOnRedditAction(row.commentUrl),
    ...(changeable
      ? [
          {
            tick: "edit",
            label: "Edit",
            icon: SettingsIcon,
            view: (dropdown: Parameters<NonNullable<RecordAction["view"]>>[0]) => (
              <EditCommentForm
                {...dropdown}
                comment={row}
                onSave={async (text) => {
                  try {
                    await work.work(row.id, () => editComment(row.id, text))
                    return true
                  } catch (error) {
                    showErrorToast(getReplyErrorMessage(error))
                    return false
                  }
                }}
              />
            ),
          },
        ]
      : []),
    // A guest sent from Project may correct a comment's words, never delete it from Reddit.
    ...(changeable && !guest
      ? [
          askAction({
            tick: "delete",
            label: "Delete from Reddit",
            short: "Delete",
            icon: Trash2Icon,
            destructive: true,
            title: "Delete this comment from Reddit?",
            description: `${accountName(row.account.handle)} deletes your comment on "${commentTitle(row.postTitle)}", which can't be undone. Content keeps its record here, marked deleted by you.`,
            confirmLabel: "Delete comment",
            describeError: getReplyErrorMessage,
            work: () => work.work(row.id, () => deleteComment(row.id)),
          }),
        ]
      : []),
  ]
}

/**
 * One comment you sent, on the right of Sent and of Today's replies: where it
 * is, what became of it, its words, and the replies under it with a box to
 * answer each (`CommentRepliesCard`).
 */
export function CommentRecord({ row, work }: { row: CommentRow; work: RecordWork }) {
  const guest = Boolean(usePromoGuest())
  const status = commentStatus(row)
  const read = row.checkedAt !== null
  return (
    <RecordFrame
      avatar={<NetworkIcon network="reddit" />}
      title={commentTitle(row.postTitle)}
      status={{ label: status.label, dot: STATUS_DOT[status.tone] }}
      hideLabel="Hide the comment"
      body={
        <>
          {row.changeError ? <RecordNotice>The last change on Reddit failed: {row.changeError}</RecordNotice> : null}
          {row.checkError ? <RecordNotice>The last check failed: {row.checkError}</RecordNotice> : null}
          {status.label === "Gone" ? <RecordNotice>{status.detail}</RecordNotice> : null}
          <RecordDetails storageId="content-sent-comment-details">
            <PropertyRows>
              {row.project ? <PropertyFact icon={<FolderIcon />} label="Project" value={row.project.name} /> : null}
              <PropertyFact icon={<MapPinIcon />} label="Where" value={`r/${row.subreddit}`} />
              <PropertyFact icon={<UserIcon />} label="Account" value={[accountName(row.account.handle), row.sentBy].filter(Boolean).join(" · ")} />
              <PropertyFact icon={<CalendarIcon />} label="Sent" value={<PropertyDate value={row.postedAt} time />} />
              <PropertyFact
                icon={<ArrowUpIcon />}
                label="Upvotes"
                value={!read ? "Not read yet" : row.upvotes === null ? "Hidden" : row.upvotes.toLocaleString()}
                tone={read && row.upvotes !== null ? "plain" : "empty"}
                tip={read && row.upvotes === null ? "Reddit hides this comment's score for now." : undefined}
              />
              <PropertyFact
                icon={<ReplyIcon />}
                label="Replies"
                value={!read || row.replyCount === null ? "Not read yet" : [row.replyCount.toLocaleString(), toAnswerText(row.toAnswer)].filter(Boolean).join(", ")}
                tone={read && row.replyCount !== null ? "plain" : "empty"}
              />
              <PropertyFact icon={<EyeIcon />} label="Last check" value={row.checkedAt ? <PropertyDate value={row.checkedAt} time /> : "Never"} tone={row.checkedAt ? "plain" : "empty"} tip={status.detail} />
              {/* A guest has no say in which comments teach the AI. */}
              {guest ? null : (
                <PropertyMenuRow
                  icon={<SparklesIcon />}
                  label="Voice example"
                  tip={
                    row.notExample
                      ? "Not used as an example of how you write."
                      : row.inNextDraft
                        ? "The next draft has it as an example of how you write."
                        : "Used as an example once newer ones are switched off."
                  }
                  value={row.notExample ? "Off" : "On"}
                  options={[
                    { value: "on", label: "On" },
                    { value: "off", label: "Off" },
                  ]}
                  selected={row.notExample ? "off" : "on"}
                  busy={work.busy}
                  onPick={(next) => work.act(row.id, () => markNotExample(row.id, next === "off"))}
                />
              )}
            </PropertyRows>
          </RecordDetails>
          <PanelCard icon={<MessageSquareTextIcon />} storageId="content-sent-comment-words" title="Your comment" meta={row.editedAt ? "Edited" : undefined}>
            <div className="grid gap-3 text-sm">
              <p className="whitespace-pre-wrap wrap-anywhere">{row.text}</p>
              {row.originalText ? (
                <div className="grid gap-1 border-t pt-3">
                  <p className="text-xs text-muted-foreground">It first went out as</p>
                  <p className="whitespace-pre-wrap wrap-anywhere text-muted-foreground">{row.originalText}</p>
                </div>
              ) : null}
            </div>
          </PanelCard>
          <CommentRepliesCard commentId={row.id} checkedAt={row.checkedAt} onAnswered={() => void work.refresh()} />
        </>
      }
      footer={<RecordFooter kind="content-sent-comment" defaults={["check", "open"]} label="More for this comment" actions={commentActions(row, work, guest)} />}
    />
  )
}

/** The same for a list that only has the comment's id, such as Today's replies. */
export function CommentRecordById({ commentId, projectId, work }: { commentId: string; projectId: string; work: RecordWork }) {
  const [read, setRead] = React.useState<{ id: string; row: CommentRow | null } | null>(null)
  const { refresh } = work
  const reload = React.useCallback(
    (): Promise<void> =>
      loadComments(projectId).then(
        (rows) => setRead({ id: commentId, row: rows.find((row) => row.id === commentId) ?? null }),
        (error: unknown) => {
          showErrorToast(getCommentsErrorMessage(error))
          setRead({ id: commentId, row: null })
        }
      ),
    [commentId, projectId]
  )
  React.useEffect(() => {
    void reload()
  }, [reload])
  const row = read?.id === commentId ? read.row : null
  const working = Boolean(row && (row.checking || row.changing))
  React.useEffect(() => {
    if (!working) return
    const timer = setInterval(() => void reload(), 2_000)
    return () => clearInterval(timer)
  }, [reload, working])
  const both = React.useMemo(
    () => ({
      ...work,
      refresh: () => Promise.all([refresh(), reload()]),
      act: (id: string, job: () => Promise<unknown>) => work.act(id, async () => (await job(), await reload())),
      work: async <T,>(id: string, job: () => Promise<T>) => {
        const answer = await work.work(id, job)
        await reload()
        return answer
      },
    }),
    [refresh, reload, work]
  )
  if (row) return <CommentRecord row={row} work={both} />
  return read?.id === commentId ? <p className="p-4 text-sm text-muted-foreground">That comment is not there any more.</p> : <LoadingRow label="Reading the comment" />
}
