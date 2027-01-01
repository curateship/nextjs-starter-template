import * as React from "react"

import { CharsOf } from "@/components/content-app/chars-of"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import type { CommentRow } from "@/lib/api/social/comments"
import { MAX_COMMENT_CHARS } from "@/lib/social/options"

/**
 * Changing a sent comment's words on Reddit.
 *
 * Save changes queues an edit from the account that sent it, which types the
 * new words into the comment's own edit box like a person. Reddit marks the
 * comment as edited. The words it first went out with are kept.
 */
export function EditCommentForm({
  comment,
  onSave,
  back,
  onLeave,
  onClose,
}: ActionView & {
  comment: CommentRow
  /** Queues the edit. False when it was refused, having said why: the words stay in the box. */
  onSave: (text: string) => Promise<boolean>
}) {
  const [text, setText] = React.useState(comment.text)
  const [saving, setSaving] = React.useState(false)
  const over = text.trim().length > MAX_COMMENT_CHARS
  const handle = comment.account.handle ? `u/${comment.account.handle}` : "the account that sent it"
  const id = React.useId()
  return (
    <DropdownView
      title="Edit your comment"
      tip={`The new words go out from ${handle} and replace the old ones on Reddit, which marks the comment as edited.`}
      back={back}
      dirty={text !== comment.text}
      busy={saving}
      onLeave={onLeave}
      onSubmit={async () => {
        setSaving(true)
        try {
          if (await onSave(text.trim())) onClose()
        } finally {
          setSaving(false)
        }
      }}
      footer={<FormButtons submitLabel="Save changes" busy={saving} onCancel={onLeave} />}
    >
      <div className="grid gap-2">
        <Label htmlFor={id}>The comment</Label>
        <Textarea id={id} rows={4} value={text} aria-invalid={over || undefined} onChange={(event) => setText(event.target.value)} />
        <p className="text-xs text-muted-foreground tabular-nums">
          <CharsOf used={text.trim().length} max={MAX_COMMENT_CHARS} />
        </p>
      </div>
    </DropdownView>
  )
}
