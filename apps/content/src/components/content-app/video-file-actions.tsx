import { ArchiveIcon, HardDriveIcon, Loader2Icon, ScissorsIcon, Undo2Icon } from "lucide-react"

import { readThenAsk } from "@/components/content-app/ask-action"
import { LeftWhole, readTrimPlan } from "@/components/content-app/draft-details/use-trim-to-used"
import { ArchiveWords } from "@/components/content-app/use-archive-video"
import type { RecordAction } from "@/components/shared/record-footer"
import { archiveVideos, getArchivedErrorMessage, loadArchivePlans } from "@/lib/api/video/archived-videos"
import { getTrimErrorMessage, startTrimToUsed } from "@/lib/api/video/trim-to-used"
import { archiveRefusal, archiveWords, type ArchivedFiles } from "@/lib/video/archived-videos"
import { trimBytesText, trimPlanWords } from "@/lib/video/trim-to-used"

/**
 * What a dashboard does to a video's files, each reading first what it would
 * free or delete and saying it in the question. The same from a row, a card,
 * the ticked ones and the open video's footer.
 */

/** Trim to what's used (`workspace/docs/trim-to-used.md`). */
export function trimAction(id: string, { trimming, onStarted }: { trimming: boolean; onStarted: () => void }): RecordAction {
  return readThenAsk({
    tick: "trim",
    label: trimming ? "Trimming" : "Trim to what's used",
    short: trimming ? undefined : "Trim",
    icon: trimming ? Loader2Icon : ScissorsIcon,
    describeError: getTrimErrorMessage,
    read: () => readTrimPlan(id),
    ask: (plan) => {
      const words = trimPlanWords(plan.files)
      return {
        title: "Trim this video to what's used?",
        description: (
          <div className="grid gap-3">
            <p>{words.lead}</p>
            <LeftWhole lines={words.whole} />
          </div>
        ),
        // It cuts the files themselves.
        destructive: true,
        confirmLabel: `Trim and free about ${trimBytesText(plan.freedBytes)}`,
        work: async () => {
          await startTrimToUsed(id)
          onStarted()
        },
      }
    },
  })
}

/**
 * Archived (`workspace/docs/archived-videos.md`), for one video or the ticked
 * ones. The ones that can't be archived are named in the question; when none
 * can, a toast says why instead. `archive` runs the job and reads the list again.
 */
export function archiveAction(ids: string[], { label = "Archived", archive }: { label?: string; archive: (job: () => Promise<unknown>) => Promise<unknown> }): RecordAction {
  return archiving(ids, { tick: "archive", label, icon: ArchiveIcon }, archive)
}

/** What an Archived video still offers about its files: Undo while its day lasts, or another try at the ones storage would not let go. */
export function archivedFilesActions(
  id: string,
  files: ArchivedFiles | null,
  { undo, archive, busy }: { undo: () => void; archive: (job: () => Promise<unknown>) => Promise<unknown>; busy: boolean }
): RecordAction[] {
  if (files?.goAt) return [{ tick: "archive", label: "Undo Archived", icon: Undo2Icon, primary: true, busy, act: undo }]
  if (files?.unfinished) return [archiving([id], { tick: "archive", label: "Delete the rest of its files", short: "Delete the rest", icon: HardDriveIcon }, archive)]
  return []
}

function archiving(ids: string[], action: Pick<RecordAction, "tick" | "label" | "short" | "icon">, archive: (job: () => Promise<unknown>) => Promise<unknown>) {
  return readThenAsk({
    ...action,
    describeError: getArchivedErrorMessage,
    read: async () => {
      const plans = await loadArchivePlans(ids)
      const refusal = archiveRefusal(plans)
      if (refusal) throw new Error(refusal)
      return plans
    },
    ask: (plans) => {
      const words = archiveWords(plans)
      return {
        title: words.title,
        description: (
          <div className="grid gap-3">
            <p>{words.lead}</p>
            <ArchiveWords words={words} />
          </div>
        ),
        destructive: true,
        confirmLabel: words.confirm,
        work: () => archive(() => archiveVideos(plans.flatMap((plan) => (plan.refused ? [] : [plan.videoId])))),
      }
    },
  })
}
