import * as React from "react"

import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { archiveVideos, getArchivedErrorMessage, loadArchivePlans } from "@/lib/api/video/archived-videos"
import { formatFileSize } from "@/lib/format/format-bytes"
import { archiveRefusal, archiveWords, type VideoArchivePlan } from "@/lib/video/archived-videos"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/**
 * Archived (`workspace/docs/archived-videos.md`) from the editor's ⋮; a
 * dashboard's is `archiveAction` (`video-file-actions.tsx`). Reads what would go, then asks in a window that lists it; videos that can't be
 * archived now say why in the red note, or in the window beside those that
 * can. Undo puts one back at once, as nothing has been deleted yet. `dialog`
 * is drawn once by the place that offers it.
 */
export function useArchiveVideo({ onChanged }: { onChanged: () => void }) {
  // What the window showed is kept after it closes, so it never goes blank while it fades.
  const [asked, setAsked] = React.useState<{ plans: VideoArchivePlan[]; onDone?: () => void } | null>(null)
  const [open, setOpen] = React.useState(false)
  const [busy, setBusy] = React.useState(false)

  async function act(work: () => Promise<void>) {
    setBusy(true)
    dismissErrorToast()
    try {
      await work()
    } catch (failure) {
      showErrorToast(getArchivedErrorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  /** In the editor `saveFirst` sends the last edit; `onAsked` shuts the menu the press came from; `onDone` runs once they are Archived. */
  function ask(videoIds: string[], { saveFirst, onAsked, onDone }: { saveFirst?: () => Promise<void>; onAsked?: () => void; onDone?: () => void } = {}) {
    void act(async () => {
      await saveFirst?.()
      const plans = await loadArchivePlans(videoIds)
      const refusal = archiveRefusal(plans)
      if (refusal) throw new Error(refusal)
      onAsked?.()
      setAsked({ plans, onDone })
      setOpen(true)
    })
  }

  const words = asked ? archiveWords(asked.plans) : null
  const dialog = (
    <QuestionDropdown
      open={open}
      onOpenChange={setOpen}
      title={words?.title ?? ""}
      description={words?.lead ?? ""}
      confirmLabel={words?.confirm ?? ""}
      loading={busy}
      onConfirm={() =>
        void act(async () => {
          if (!asked) return
          await archiveVideos(asked.plans.flatMap((plan) => (plan.refused ? [] : [plan.videoId])))
          setOpen(false)
          asked.onDone?.()
          onChanged()
        })
      }
    >
      {words ? <ArchiveWords words={words} /> : null}
    </QuestionDropdown>
  )

  return { ask, busy, dialog }
}

/** What the question lists: what it changes, what stays as it is, what is kept and every file it deletes. */
export function ArchiveWords({ words }: { words: ReturnType<typeof archiveWords> }) {
  return (
    <div className="grid gap-4 text-sm">
      <Lines lines={words.notes} />
      <Lines title="Not archived" lines={words.left} />
      <Lines title="Kept" lines={words.kept} />
      <Lines title="Deleted" lines={words.going.map((file) => `${file.name} · ${formatFileSize(file.sizeBytes)}`)} />
    </div>
  )
}

/** One of the question's lists, with nothing drawn for an empty one. */
function Lines({ title, lines }: { title?: string; lines: string[] }) {
  if (!lines.length) return null
  return (
    <div className="grid gap-1">
      {title ? <p className="font-medium">{title}</p> : null}
      <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
        {lines.map((line, index) => (
          // Two files can share a name and a size.
          <li key={index} className="break-words">
            {line}
          </li>
        ))}
      </ul>
    </div>
  )
}
