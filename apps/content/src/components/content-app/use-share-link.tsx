import * as React from "react"

import { copyText } from "@/components/content-app/copy-text"
import { ExportShareDialog } from "@/components/video-editor/export-share-dialog"
import type { RenderJobSummary } from "@/lib/api/video/exports"
import { getExportShareErrorMessage, loadExportShare } from "@/lib/api/video/export-shares"
import { newestReadyExport, type DraftExports } from "@/lib/content-app/draft-details"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { shareLinkUrl } from "@/lib/video/export-shares"

/** A video's newest finished export, whether a link opens it, and how to open the window about that link. */
export type ShareLink = { job: RenderJobSummary | null; shared: boolean; manage: () => void; onChanged: () => void }

/** Copies an export's link. False once it has said why it could not, such as a link that has run out. */
export async function copyShareLink(exportId: string, onRunOut: () => void): Promise<boolean> {
  dismissErrorToast()
  try {
    const share = await loadExportShare(exportId)
    if (!share || share.expired) {
      showErrorToast("This link has run out. Make a new one.")
      onRunOut()
      return false
    }
    return await copyText(shareLinkUrl(window.location.origin, share.token), "The link could not be copied. Try again.")
  } catch (error) {
    showErrorToast(getExportShareErrorMessage(error))
    return false
  }
}

/**
 * A video's share link on the editor's ⋮ (`workspace/docs/share-links.md`; Tyler,
 * 20 Dec 2026: "Move this share link card into the 3 dot dropdown"), for its
 * newest finished export. `share-link-rows.tsx` draws its rows, and a dashboard's
 * are `share-link-actions.tsx`.
 *
 * Making one and switching it off happen in the Exports panel's own window,
 * which picks how long the link lasts and asks before switching it off. The
 * menu goes as that window opens, so `dialog` is drawn once by the place that
 * offers the rows, outside the menu.
 */
export function useShareLink({ exports, onChanged }: { exports: DraftExports | null; onChanged: () => void }): ShareLink & { dialog: React.ReactNode } {
  // Held apart from the newest export, so the window stays on the one it was opened for if another finishes.
  const [managing, setManaging] = React.useState<RenderJobSummary | null>(null)
  const job = exports ? newestReadyExport(exports) : null
  return {
    job,
    shared: Boolean(job && exports?.sharedIds.includes(job.id)),
    manage: () => setManaging(job),
    onChanged,
    dialog: managing ? <ExportShareDialog key={managing.id} item={managing} onClose={() => setManaging(null)} onChanged={onChanged} /> : null,
  }
}
