import { DownloadIcon, FileDownIcon, PencilIcon, Trash2Icon } from "lucide-react"

import { duplicateAction, type RecordWork } from "@/components/shared/three-panel/record-actions"
import type { RecordAction } from "@/components/shared/record-footer"
import type { RecordsListState } from "@/components/shared/three-panel/records-list"
import { pinAction } from "@/components/content-app/pin-button"
import { RenameView } from "@/components/content-app/rename-view"
import {
  binArchiveItems,
  duplicateArchiveItem,
  getArchiveErrorMessage,
  moveArchiveItem,
  pinArchiveItem,
  saveArchiveItem,
  type ArchiveCard,
} from "@/lib/api/archive/items"
import { BIN_LABEL } from "@/lib/content-app/deleting"
import { useOpenRecord } from "@/lib/nav/list-search"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/**
 * What can be done to an upload, the same from its row, its card and its
 * panel's footer (Tyler, 16 Dec 2026: "Same core + extras"). It has no editor.
 * Duplicate is for an upload alone (`duplicateArchiveItem`). Delete sends it to
 * the Bin for 30 days without asking.
 */
export function useUploadActions({
  work,
  list,
  drawPin,
}: {
  work: RecordWork
  list: RecordsListState
  /** Draws the pin at once, before the save answers, and takes it back if the save is refused. */
  drawPin: (id: string, pinned: boolean) => void
}) {
  const setOpen = useOpenRecord()
  const pin = (item: ArchiveCard) => {
    drawPin(item.id, !item.pinned)
    void work.run(async () => {
      try {
        await work.work(item.id, () => pinArchiveItem(item.id, !item.pinned))
      } catch (error) {
        drawPin(item.id, item.pinned)
        throw error
      }
    })
  }
  const actionsFor = (item: ArchiveCard): RecordAction[] => [
    pinAction(item.pinned, () => pin(item)),
    {
      tick: "rename",
      label: "Rename",
      icon: PencilIcon,
      view: (dropdown) => (
        <RenameView
          name={item.title}
          max={200}
          dropdown={dropdown}
          save={(title) => work.work(item.id, () => saveArchiveItem({ itemId: item.id, title }))}
          describeError={getArchiveErrorMessage}
        />
      ),
    },
    ...(item.source === "upload"
      ? [
          duplicateAction(
            () =>
              void work.run(async () => {
                // Once the list has it, or its first row would open instead.
                const copy = await work.work(item.id, () => duplicateArchiveItem(item.id))
                setOpen(copy.id)
              })
          ),
        ]
      : []),
    { tick: "delete", label: BIN_LABEL, icon: Trash2Icon, destructive: true, act: () => void work.run(() => list.deleteMany(() => binItems([item.id]))) },
  ]
  return {
    actionsFor,
    /** To another project, so it leaves this list. */
    move: (id: string, projectId: string) =>
      void work.run(() =>
        list.deleteMany(async () => {
          await moveArchiveItem(id, projectId)
          return { done: [id], kept: [] }
        })
      ),
    /** Saves a new name typed in the panel's header. Says what went wrong, then throws, so the box stays open. */
    rename: async (id: string, title: string) => {
      try {
        await work.work(id, () => saveArchiveItem({ itemId: id, title }))
        dismissErrorToast()
      } catch (error) {
        showErrorToast(getArchiveErrorMessage(error))
        throw error
      }
    },
  }
}

export type UploadActions = ReturnType<typeof useUploadActions>

/** To the Bin, from where they can be put back. */
export async function binItems(ids: string[]) {
  await binArchiveItems(ids)
  return { done: ids, kept: [] }
}

/** Saves an item's file to the computer, for who may have it. A posting copy's is on the storage's own address, so it opens in a tab of its own. */
export function downloadActions(item: { canDownload: boolean; fileUrl: string; pdfUrl: string }): RecordAction[] {
  if (!item.canDownload) return []
  return [
    ...(item.fileUrl ? [{ tick: "download", label: "Download", icon: DownloadIcon, act: () => save(item.fileUrl) }] : []),
    ...(item.pdfUrl ? [{ tick: "pdf", label: "Download as PDF", short: "PDF", icon: FileDownIcon, act: () => save(item.pdfUrl) }] : []),
  ]
}

function save(url: string) {
  const link = document.createElement("a")
  link.href = url
  link.download = ""
  link.target = "_blank"
  link.rel = "noreferrer"
  link.click()
}
