import * as React from "react"

import { buttonVariants } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Label } from "@/components/ui/label"
import {
  getFreeUpErrorMessage,
  loadFreeUpPlans,
  startFreeingUpSpace,
  undoFreeingUpSpace,
  type FreeUpScopeInput,
} from "@/lib/api/video/free-up-space"
import { formatFileSize } from "@/lib/format/format-bytes"
import { plural } from "@/lib/format/plural"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import {
  freeUpBytesText,
  freeUpWhenText,
  freeUpWords,
  planRefusal,
  planSums,
  UNDO_TOO_LATE_MESSAGE,
  type VideoFreeUpPlan,
} from "@/lib/video/free-up-space"
import { cn } from "@/lib/utils"

const SHARED_ONLY_MESSAGE = "Only exports with a live share link are left to free. Tick the box to delete them too."

/** How the ⋮ row of a video reads, from its plan: what it frees, or that it is being freed (Parts 17, 20). */
export function freeUpRowLabel(plan: VideoFreeUpPlan | null) {
  if (!plan) return "Free up space"
  if (plan.running?.status === "deleting") return "Freeing up space"
  if (plan.running?.status === "waiting" && plan.running.deleteAfter) {
    return `Freeing ${freeUpWhenText(new Date(plan.running.deleteAfter), Intl.DateTimeFormat().resolvedOptions().timeZone)}`
  }
  if (plan.running) return "Freeing up space"
  if (plan.refused) return "Free up space"
  const bytes = planSums(plan, false).freedBytes
  return bytes > 0 ? `Free up space · ${freeUpBytesText(bytes)}` : "Free up space"
}

/**
 * Free up space (`workspace/docs/free-up-space.md`), from a video's ⋮, a
 * project's ⋮, ticked videos on a project's Content and Settings → Storage.
 * Reads what a press would do, then asks in a window that says what goes,
 * what stays and why, and offers each original as a download first. A video
 * already being freed opens Undo instead. Nothing to free, a draft, or a day
 * already up is said in the red note. `dialog` is drawn once by the place
 * that offers it.
 */
export function useFreeUpSpace({ onChanged }: { onChanged?: () => void } = {}) {
  const [asking, setAsking] = React.useState<{ scope: FreeUpScopeInput; plans: VideoFreeUpPlan[] } | null>(null)
  const [includeShared, setIncludeShared] = React.useState(false)
  const [undoing, setUndoing] = React.useState<VideoFreeUpPlan | null>(null)
  const [busy, setBusy] = React.useState(false)

  async function act(work: () => Promise<void>) {
    setBusy(true)
    dismissErrorToast()
    try {
      await work()
    } catch (failure) {
      showErrorToast(failure instanceof Error && failure.message === SHARED_ONLY_MESSAGE ? SHARED_ONLY_MESSAGE : getFreeUpErrorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  /**
   * Reads the plan and opens the window. In the editor `saveFirst` sends the last edit, so the plan is of what is
   * on screen; `onAsked` runs as the window opens, to shut the menu it came from.
   */
  function ask(scope: FreeUpScopeInput, { saveFirst, onAsked }: { saveFirst?: () => Promise<void>; onAsked?: () => void } = {}) {
    void act(async () => {
      await saveFirst?.()
      const plans = await loadFreeUpPlans(scope)
      const one = plans.length === 1 ? plans[0] : null
      if (one?.running) {
        if (one.running.status === "deleting") throw new Error(UNDO_TOO_LATE_MESSAGE)
        onAsked?.()
        setUndoing(one)
        return
      }
      const refusal = planRefusal(plans, false)
      if (refusal) throw new Error(refusal)
      onAsked?.()
      setIncludeShared(false)
      setAsking({ scope, plans })
    })
  }

  const words = asking ? freeUpWords(asking.plans, includeShared) : null
  const withShared = asking && !includeShared ? planSharedLine(asking.plans) : null
  const sharedTicked = asking && includeShared ? planSharedLine(asking.plans, true) : null
  const going = asking?.plans.filter((plan) => !plan.refused).flatMap((plan) => plan.originals.filter((file) => !file.skipped).map((file) => ({ plan, file }))) ?? []

  const dialog = (
    <>
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={(next) => {
          if (!next) setAsking(null)
        }}
        title={words?.title ?? ""}
        description={words?.lead ?? ""}
        confirmLabel={words?.confirm ?? ""}
        loading={busy}
        onConfirm={() =>
          void act(async () => {
            if (!asking || !words) return
            // Only exports with a live share link could go, and the box is not ticked.
            if (!words.sums.originals && !words.sums.exports) throw new Error(SHARED_ONLY_MESSAGE)
            await startFreeingUpSpace(asking.scope, includeShared)
            setAsking(null)
            onChanged?.()
          })
        }
      >
        {words ? (
          <div className="grid gap-4 text-sm">
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              {words.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
            {withShared || sharedTicked ? (
              <div className="flex items-start gap-2">
                <Checkbox id="free-up-shared" checked={includeShared} onCheckedChange={(next) => setIncludeShared(next === true)} />
                <Label htmlFor="free-up-shared" className="leading-snug font-normal">
                  {(withShared ?? sharedTicked)!}
                </Label>
              </div>
            ) : null}
            {words.kept.length ? (
              <div className="grid gap-1">
                <p className="font-medium">Kept</p>
                <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
                  {words.kept.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {going.length ? (
              <div className="grid gap-1">
                <p className="font-medium">Download the originals first</p>
                <ul className="grid">
                  {going.map(({ plan, file }) => (
                    <li key={`${plan.videoId}:${file.mediaId}`} className="flex items-center justify-between gap-3">
                      <span className="min-w-0 truncate">
                        {asking && asking.plans.length > 1 ? `${plan.name}, ` : ""}
                        {file.name}
                        <span className="text-muted-foreground"> · {formatFileSize(file.sizeBytes)}</span>
                      </span>
                      <a
                        href={`/api/v1/video/media/${encodeURIComponent(file.mediaId)}/original`}
                        download
                        className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "shrink-0")}
                      >
                        Download
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}
      </ConfirmDialog>
      <ConfirmDialog
        open={undoing !== null}
        onOpenChange={(next) => {
          if (!next) setUndoing(null)
        }}
        title={`Undo freeing up space on ${undoing?.name ?? ""}?`}
        description={
          undoing?.running?.deleteAfter
            ? `Its files go ${freeUpWhenText(new Date(undoing.running.deleteAfter), Intl.DateTimeFormat().resolvedOptions().timeZone)}. Nothing has been deleted yet, so everything stays as it was and the 720p copies made for it go again.`
            : "Its 720p copies are still being made. Nothing has been deleted, so everything stays as it was."
        }
        confirmLabel="Undo"
        cancelLabel="Keep freeing"
        destructive={false}
        loading={busy}
        onConfirm={() =>
          void act(async () => {
            if (!undoing) return
            await undoFreeingUpSpace(undoing.videoId)
            setUndoing(null)
            onChanged?.()
          })
        }
      />
    </>
  )

  return { ask, busy, dialog }
}

/** The box for exports kept for their live share link: how many, their size, and what ticking it does (Part 8). */
function planSharedLine(plans: VideoFreeUpPlan[], ticked = false) {
  let count = 0
  let bytes = 0
  for (const plan of plans) {
    if (plan.refused) continue
    const sums = planSums(plan, false)
    count += sums.sharedKept
    bytes += sums.sharedBytes
  }
  if (!count) return null
  const it = count === 1 ? "the 1" : `the ${count}`
  return ticked
    ? `Also delete ${it} with a live share link (${freeUpBytesText(bytes)}). ${count === 1 ? "Its link stops" : `${count} links stop`} working.`
    : `Also delete ${it} with a live share link (${freeUpBytesText(bytes)}). ${plural(count, "It stays", "They stay")} unless ticked.`
}
