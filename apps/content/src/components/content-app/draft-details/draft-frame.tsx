import type * as React from "react"

import { DRAFT_ICONS, type ContentDraft } from "@/components/content-app/content-layout"
import type { DraftActions } from "@/components/content-app/draft-actions"
import { RecordFrame } from "@/components/crm/record-frame"
import { ErrorRow } from "@/components/ui/error-row"
import { CONTENT_STATUS_LABELS } from "@/lib/video/project-videos"
import { STATUS_DOT_COLOURS } from "@/lib/video/status-chip-colours"

/** The frame every draft's panel has: its kind's icon, its name, which a click renames, its status as the dot, and its actions. */
export function DraftFrame({ draft, actions, body, footer }: { draft: ContentDraft; actions: DraftActions; body: React.ReactNode; footer: React.ReactNode }) {
  const Icon = DRAFT_ICONS[draft.kind]
  return (
    <RecordFrame
      avatar={<Icon />}
      title={draft.name}
      status={{ label: CONTENT_STATUS_LABELS[draft.status], dot: STATUS_DOT_COLOURS[draft.status] }}
      hideLabel={`Hide the ${draft.kind}`}
      onRename={(name) => actions.rename(draft, name)}
      body={body}
      footer={footer}
    />
  )
}

/** A failed read of the cards, in the panel's padding, since it is not a card. */
export function CardsError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="py-3">
      <ErrorRow message={message} onRetry={onRetry} />
    </div>
  )
}
