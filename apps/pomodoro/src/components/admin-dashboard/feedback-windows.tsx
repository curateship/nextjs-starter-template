import * as React from "react"

import { FeedbackTagsSelect } from "@/components/feedback/feedback-tags-select"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import {
  getFeedbackErrorMessage,
  mergeFeedback,
  updateFeedback,
  type FeedbackItem,
  type FeedbackType,
} from "@/lib/api/feedback"
import { FEEDBACK_STATUSES, feedbackStatusLabels, type FeedbackStatus } from "@/lib/feedback/feedback-status"
import type { FeedbackTag } from "@/lib/feedback/feedback-tags"
import { feedbackTypeLabels } from "@/lib/feedback/feedback-type"
import { quoteOneLine } from "@/lib/format/quote-text"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { showErrorToast } from "@/lib/toast/error-toast"

/*
 * The two forms of the Admin dashboard's Feedback tab, each in a dropdown from
 * the thread's footer or a row's right-click: Feedback settings and Merge.
 */

export function FeedbackSettingsView({
  feedback,
  onUpdated,
  back,
  onLeave,
  onClose,
}: ActionView & { feedback: FeedbackItem; onUpdated: (feedback: FeedbackItem) => void }) {
  const [type, setType] = React.useState<FeedbackType>(feedback.type)
  const [status, setStatus] = React.useState<FeedbackStatus>(feedback.status)
  const [tags, setTags] = React.useState<FeedbackTag[]>(feedback.tags)
  const [message, setMessage] = React.useState(feedback.message)
  const [run, saving] = useAsyncAction(getFeedbackErrorMessage)
  const id = React.useId()

  const save = () => {
    if (saving) return
    if (!message.trim()) {
      showErrorToast("Feedback message is required.")
      return
    }
    void run(async () => {
      onUpdated(await updateFeedback({ feedbackId: feedback.id, type, status, tags, message: message.trim() }))
      onClose()
    })
  }

  return (
    <DropdownView
      title="Feedback settings"
      back={back}
      dirty={
        message !== feedback.message ||
        type !== feedback.type ||
        status !== feedback.status ||
        // Compared as sets: picking the same tags in another order is no change.
        [...tags].sort().join() !== [...feedback.tags].sort().join()
      }
      busy={saving}
      onLeave={onLeave}
      onSubmit={save}
      footer={<FormButtons submitLabel="Save changes" busy={saving} onCancel={back ? onClose : onLeave} />}
    >
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-message`}>Feedback</Label>
        <Textarea
          id={`${id}-message`}
          autoFocus
          rows={3}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-type`}>Type</Label>
        <Select value={type} onValueChange={(value) => setType(value as FeedbackType)}>
          <SelectTrigger id={`${id}-type`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(feedbackTypeLabels).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-status`}>Status</Label>
        <Select value={status} onValueChange={(value) => setStatus(value as FeedbackStatus)}>
          <SelectTrigger id={`${id}-status`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FEEDBACK_STATUSES.map((value) => (
              <SelectItem key={value} value={value}>
                {feedbackStatusLabels[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-1.5">
        <Label>Tags</Label>
        <FeedbackTagsSelect value={tags} onChange={setTags} className="w-full" />
      </div>
    </DropdownView>
  )
}

/**
 * Folds a duplicate into the item it repeats: pick the one that stays, read
 * what will happen, and confirm. Its votes combine counting each person once,
 * its replies move across, its author is pointed at the one that stays, and
 * the duplicate itself is deleted.
 */
export function MergeFeedbackView({
  feedback,
  candidates,
  onMerged,
  back,
  onLeave,
  onClose,
}: ActionView & {
  /** The duplicate that goes away. */
  feedback: FeedbackItem
  /** Everything on the board; the one that stays is picked from these. */
  candidates: FeedbackItem[]
  onMerged: (sourceId: string, target: FeedbackItem) => void
}) {
  const [targetId, setTargetId] = React.useState("")
  const [run, merging] = useAsyncAction(getFeedbackErrorMessage)
  const id = React.useId()
  const targets = candidates.filter((item) => item.id !== feedback.id)

  const merge = () => {
    if (merging) return
    if (!targets.some((item) => item.id === targetId)) {
      showErrorToast("Pick the item this one merges into first.")
      return
    }
    void run(async () => {
      const updated = await mergeFeedback({ sourceId: feedback.id, targetId })
      onClose()
      onMerged(feedback.id, updated)
    })
  }

  return (
    <DropdownView
      title="Merge into another item"
      back={back}
      dirty={Boolean(targetId)}
      busy={merging}
      onLeave={onLeave}
      onSubmit={merge}
      footer={
        <FormButtons destructive submitLabel="Merge items" busy={merging} onCancel={back ? onClose : onLeave} />
      }
    >
      <p className="line-clamp-2 text-sm font-medium">{quoteOneLine(feedback.message)}</p>
      <div className="grid gap-1.5">
        <Label htmlFor={id}>Merge into</Label>
        <Select value={targetId} onValueChange={setTargetId} disabled={targets.length === 0}>
          <SelectTrigger id={id} className="w-full min-w-0">
            <SelectValue
              placeholder={targets.length ? "Pick the item that stays" : "There is no other feedback"}
            />
          </SelectTrigger>
          <SelectContent>
            {targets.map((item) => (
              <SelectItem key={item.id} value={item.id}>
                <span className="block max-w-72 truncate">{`${feedbackTypeLabels[item.type]} · ${item.message}`}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <p className="text-sm text-muted-foreground">
        The votes from both items combine, counting each person once, and every reply moves across.{" "}
        {feedback.author_name} is sent a notice pointing at the item that stays, and this duplicate is deleted. This
        cannot be undone.
      </p>
    </DropdownView>
  )
}
