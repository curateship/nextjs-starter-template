import * as React from "react"
import { EMPTY_NOTE } from "@/components/video-editor/empty-note"
import { EditorPanelHeader } from "@/components/video-editor/editor-panel-header"
import {
  CalendarClockIcon,
  DownloadIcon,
  FilmIcon,
  Link2Icon,
  RotateCwIcon,
  SendIcon,
  SettingsIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { useEditorRuntime } from "@/components/video-editor/editor-store"
import { useProjectGuest } from "@/components/video-editor/project-guest"
import { ExportCover } from "@/components/video-editor/export-cover"
import { RunningExportCard } from "@/components/video-editor/running-export-card"
import { ExportDetailsDialog } from "@/components/video-editor/export-details-dialog"
import { ExportShareDialog } from "@/components/video-editor/export-share-dialog"
import { ExportClearOutDialog } from "@/components/video-editor/export-clear-out-dialog"
import { useMainThumbnailPicture } from "@/components/video-editor/use-main-thumbnail-picture"
import { isExportActive } from "@/components/video-editor/use-project-exports"
import { Hint } from "@/components/video-assets/hint"
import { PromoSendStatusLine } from "@/components/video-promo/promo-send-status"
import { useSendToPromo } from "@/components/video-promo/use-send-to-promo"
import { getPromoErrorMessage, refreshPromoSends, retryPromoSend } from "@/lib/api/video/promo"
import {
  deleteExports,
  getExportErrorMessage,
  listExports,
  retryExport,
  stopExport,
  type ExportListWithShares,
  type RenderJobSummary,
} from "@/lib/api/video/exports"
import { formatFileSize } from "@/lib/format/format-bytes"
import { formatDate } from "@/lib/format/format-time"
import { cn } from "@/lib/utils"
import { showErrorToast } from "@/lib/toast/error-toast"

/** How often the panel asks again while an export is waiting or being made. */
const POLL_MS = 3_000

/**
 * The Exports panel at the foot of the editor rail: every export of this
 * project, newest first, with its download, share link, details, Try again
 * and delete. An export still waiting or being made is a RunningExportCard,
 * with Stop on its picture, and stopping it leaves the project's other exports going. Its
 * header holds Clear out old, for every video's old exports.
 * New exports are started from the Export button at the top, as before.
 */
export function ExportsPanel() {
  const { videoId } = useEditorRuntime()
  // A guest sent from Project downloads, names and retries exports, but
  // makes no share links and deletes nothing (`workspace/docs/video-project-guests.md`).
  const guest = useProjectGuest() !== null
  const [list, setList] = React.useState<ExportListWithShares | null>(null)
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [reads, setReads] = React.useState(0)
  const [editing, setEditing] = React.useState<RenderJobSummary | null>(null)
  const [sharing, setSharing] = React.useState<RenderJobSummary | null>(null)
  const [deleting, setDeleting] = React.useState<RenderJobSummary | null>(null)
  const [busyId, setBusyId] = React.useState<string | null>(null)
  const [clearingOut, setClearingOut] = React.useState(false)
  const reload = () => setReads((count) => count + 1)
  const sendToPromo = useSendToPromo(reload)

  React.useEffect(() => {
    let active = true
    listExports({ videoId, pageSize: 100 })
      .then((loaded) => {
        if (!active) return
        setList(loaded)
        setLoadError(null)
      })
      .catch((error) => {
        if (!active) return
        setLoadError(getExportErrorMessage(error))
      })
    return () => {
      active = false
    }
  }, [videoId, reads])

  // Sends to Promo on their way are asked about too, then the list reads again.
  const sendingKey = (list?.promo_sends ?? [])
    .filter((send) => send.status === "sending")
    .map((send) => send.id)
    .join(",")
  const anyActive = (list?.exports.some(isExportActive) ?? false) || Boolean(sendingKey)
  const picture = useMainThumbnailPicture(list?.exports.some(isExportActive) ?? false)
  React.useEffect(() => {
    if (!anyActive) return
    const timer = setTimeout(() => {
      const asked = sendingKey ? refreshPromoSends(sendingKey.split(",")).catch(() => undefined) : Promise.resolve()
      void asked.then(() => setReads((count) => count + 1))
    }, POLL_MS)
    return () => clearTimeout(timer)
  }, [anyActive, list, sendingKey])

  async function retrySend(sendId: string) {
    try {
      await retryPromoSend(sendId)
      reload()
    } catch (error) {
      showErrorToast(getPromoErrorMessage(error))
    }
  }

  async function retry(item: RenderJobSummary) {
    setBusyId(item.id)
    try {
      await retryExport(item.id)
      reload()
    } catch (error) {
      showErrorToast(getExportErrorMessage(error))
    } finally {
      setBusyId(null)
    }
  }

  async function stop(item: RenderJobSummary) {
    setBusyId(item.id)
    try {
      await stopExport(item.id)
    } catch (error) {
      showErrorToast(getExportErrorMessage(error))
    } finally {
      setBusyId(null)
      reload()
    }
  }

  async function confirmDelete() {
    if (!deleting) return
    setBusyId(deleting.id)
    try {
      const { deleted_ids: deleted } = await deleteExports([deleting.id])
      if (!deleted.length) {
        showErrorToast(
          "The export was kept because its file could not be removed from storage. Try again in a minute."
        )
      }
      setDeleting(null)
      reload()
    } catch (error) {
      showErrorToast(getExportErrorMessage(error))
    } finally {
      setBusyId(null)
    }
  }

  const sharedIds = new Set(list?.shared_ids ?? [])

  return (
    <div className="flex h-full min-h-0 flex-col">
      <EditorPanelHeader
        icon={<UploadIcon className="size-4" />}
        title="Exports"
        action={
          // Clear out old lived on the Exports page, which is gone (polish batch 14). It still clears
          // every video's old exports, not only this one's, as it did there. A guest deletes nothing.
          guest ? null : (
            <Hint label="Clear out old exports">
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Clear out old exports" onClick={() => setClearingOut(true)}>
                <CalendarClockIcon />
              </Button>
            </Hint>
          )
        }
      />
      <ScrollArea className="min-h-0 flex-1">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 p-3">
          {loadError ? (
            <ErrorRow
              message={loadError}
              onRetry={reload}
            />
          ) : list === null ? null : !list?.exports.length ? (
            <p className={EMPTY_NOTE}>
              Nothing exported from this video yet. Press Export at the top
              to make the video file.
            </p>
          ) : (
            <ul className="grid gap-3">
              {list.exports.map((item) => {
                const name = item.title ?? "Untitled export"
                if (isExportActive(item)) {
                  return (
                    <li key={item.id} className="min-w-0">
                      <RunningExportCard
                        job={item}
                        name={name}
                        picture={picture}
                        stopping={busyId === item.id}
                        onStop={() => void stop(item)}
                      />
                    </li>
                  )
                }
                // A failed or stopped export's two buttons sit at the top right, beside its name, where the row
                // has room (Tyler, 7 Dec 2026, of Try again and Delete: "should be here"); a finished one's five
                // stay in the row under it, and at the panel's narrowest both do.
                const up = item.status !== "ready"
                // Each icon names itself on hover, as the Subtitles panel's do (Polish/10 Part 7).
                const actions = (
                  <>
                    {item.status === "ready" ? (
                      <>
                        <Hint label="Download">
                          <Button asChild variant="ghost" size="icon-sm">
                            <a
                              href={`/api/v1/video/exports/${item.id}/file?filename=${encodeURIComponent(item.title ?? "export")}`}
                              download
                              aria-label={`Download ${name}`}
                            >
                              <DownloadIcon />
                            </a>
                          </Button>
                        </Hint>
                        {guest ? null : (
                          <Hint label="Add to a project">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Add ${name} to a project`}
                              onClick={() => void sendToPromo.open({ exportId: item.id })}
                            >
                              <SendIcon />
                            </Button>
                          </Hint>
                        )}
                        {guest ? null : (
                          <Hint label="Share">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Share ${name}`}
                              onClick={() => setSharing(item)}
                            >
                              <Link2Icon />
                            </Button>
                          </Hint>
                        )}
                        <Hint label="Edit">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit ${name}`}
                            onClick={() => setEditing(item)}
                          >
                            <SettingsIcon />
                          </Button>
                        </Hint>
                      </>
                    ) : null}
                    {item.status === "error" ? (
                      <Hint label="Try again">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={busyId === item.id}
                          aria-label={`Try ${name} again`}
                          onClick={() => void retry(item)}
                        >
                          <RotateCwIcon />
                        </Button>
                      </Hint>
                    ) : null}
                    {guest ? null : (
                      <Hint label="Delete">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={busyId === item.id}
                          aria-label={`Delete ${name}`}
                          onClick={() => setDeleting(item)}
                        >
                          <Trash2Icon />
                        </Button>
                      </Hint>
                    )}
                  </>
                )
                return (
                  <li key={item.id} className="@container grid min-w-0 gap-2 rounded-lg border p-2">
                    <div
                      className={cn(
                        "grid grid-cols-[3.5rem_minmax(0,1fr)] items-start gap-2",
                        up && "@min-[18rem]:grid-cols-[3.5rem_minmax(0,1fr)_auto]"
                      )}
                    >
                      <span className="flex aspect-square w-14 items-center justify-center overflow-hidden rounded-md bg-muted">
                        {item.has_thumbnail ? (
                          <ExportCover
                            exportId={item.id}
                            className="size-full object-contain"
                            fallback={<FilmIcon className="size-4 text-muted-foreground" />}
                          />
                        ) : (
                          <FilmIcon className="size-4 text-muted-foreground" />
                        )}
                      </span>
                      <div className="grid min-w-0 gap-0.5">
                        <span className="line-clamp-2 text-xs font-medium [overflow-wrap:anywhere]">
                          {name}
                        </span>
                        <span className="truncate text-xs text-muted-foreground tabular-nums">
                          {[
                            item.aspect,
                            item.file_size ? formatFileSize(item.file_size) : null,
                            item.finished_at ? formatDate(item.finished_at) : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                        <span className="text-xs">
                          <ExportRowStatus item={item} shared={sharedIds.has(item.id)} />
                        </span>
                        <PromoSendStatusLine
                          sends={(list.promo_sends ?? []).filter((send) => send.exportId === item.id)}
                          onRetry={(sendId) => void retrySend(sendId)}
                        />
                      </div>
                      {up ? <div className="-mt-1 -mr-1 hidden items-center gap-1 @min-[18rem]:flex">{actions}</div> : null}
                    </div>
                    {up ? (
                      <div className="flex items-center justify-end gap-1 @min-[18rem]:hidden">{actions}</div>
                    ) : (
                      <div className="flex items-center justify-end gap-1">{actions}</div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </ScrollArea>

      <ExportDetailsDialog
        open={!!editing}
        item={editing}
        onClose={() => setEditing(null)}
        onSaved={reload}
      />

      {sendToPromo.dialog}

      {sharing ? (
        <ExportShareDialog
          key={sharing.id}
          item={sharing}
          onClose={() => setSharing(null)}
          onChanged={reload}
        />
      ) : null}

      {clearingOut ? (
        <ExportClearOutDialog
          kind="video"
          onClose={() => setClearingOut(false)}
          onCleared={async () => reload()}
        />
      ) : null}

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title="Delete this export?"
        description={
          deleting && sharedIds.has(deleting.id)
            ? "The file goes for good, and its share link stops working. The project stays as it is."
            : "The file goes for good. The project stays as it is."
        }
        confirmLabel="Delete export"
        loading={busyId !== null}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  )
}

/**
 * Under the name of a row: why it has no file, how far it has got, or that a
 * share link opens it for anybody right now.
 */
function ExportRowStatus({ item, shared }: { item: RenderJobSummary; shared: boolean }) {
  if (item.status === "error") {
    return (
      <span className="text-sm whitespace-normal text-destructive">
        Failed · {item.error_message ?? "The export could not be made"}
      </span>
    )
  }
  if (shared) {
    return (
      <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <Link2Icon className="size-3.5" />
        Shared by link
      </span>
    )
  }
  return null
}
