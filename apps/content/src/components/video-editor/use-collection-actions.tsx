import * as React from "react"

import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { CollectionNameDialog } from "@/components/video-editor/studio-media-collections"
import {
  deleteMediaCollection,
  getVideoMediaErrorMessage,
  type MediaCollectionSummary,
} from "@/lib/api/video/media"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { plural } from "@/lib/format/plural"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/**
 * Rename and Delete for a collection, with their windows. The windows sit
 * outside whatever holds the rows, so a menu that shuts when the right-click
 * menu takes the press keeps them open.
 */
export function useCollectionActions({
  onChanged,
  onDeleted,
}: {
  /** A collection was renamed or deleted. */
  onChanged: () => void
  /** A collection is gone; the list showing it goes back to its first row. */
  onDeleted: (id: string) => void
}) {
  const [renaming, setRenaming] = React.useState<MediaCollectionSummary | null>(null)
  const [deleting, setDeleting] = React.useState<MediaCollectionSummary | null>(null)
  // The window keeps the name while it fades out.
  const named = useLastValue(deleting)
  const [busy, setBusy] = React.useState(false)

  async function confirmDelete() {
    if (!deleting) return
    setBusy(true)
    dismissErrorToast()
    try {
      await deleteMediaCollection(deleting.id)
      onDeleted(deleting.id)
      setDeleting(null)
      onChanged()
    } catch (error) {
      showErrorToast(getVideoMediaErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const dialogs = (
    <>
      <CollectionNameDialog
        open={renaming !== null}
        onOpenChange={(next) => {
          if (!next) setRenaming(null)
        }}
        collection={renaming}
        onSaved={onChanged}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(next) => {
          if (!next) setDeleting(null)
        }}
        title={`Delete “${named?.name ?? ""}”?`}
        description={
          named?.item_count
            ? `The ${named.item_count} ${plural(named.item_count, "file")} in it ${plural(named.item_count, "stays", "stay")} in your media library. Only the collection goes.`
            : "It is empty, so nothing else changes."
        }
        confirmLabel="Delete collection"
        loading={busy}
        onConfirm={() => void confirmDelete()}
      />
    </>
  )

  return { rename: setRenaming, remove: setDeleting, dialogs }
}
