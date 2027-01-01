import * as React from "react"

import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { getTrimErrorMessage, loadTrimPlan, startTrimToUsed, type TrimPlan } from "@/lib/api/video/trim-to-used"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { NOTHING_TO_TRIM, TRIMMING_ALREADY, trimBytesText, trimPlanWords } from "@/lib/video/trim-to-used"

/** How often a trim started here is looked at, to see whether the worker is done. */
const TRIM_CHECK_MS = 10_000

/**
 * The videos whose trim was started here, so their row says Trimming until the
 * worker is done. Each is looked at every TRIM_CHECK_MS until its plan stops
 * saying it runs, so the row goes back by itself, as the bell says, with no
 * reload.
 */
export function useTrimsStarted() {
  const [started, setStarted] = React.useState<ReadonlySet<string>>(new Set())
  const startedKey = [...started].sort().join(",")
  React.useEffect(() => {
    if (!startedKey) return
    const timer = window.setInterval(() => {
      for (const id of startedKey.split(",")) {
        loadTrimPlan(id)
          .then((plan) => {
            if (plan.running) return
            setStarted((ids) => {
              const next = new Set(ids)
              next.delete(id)
              return next
            })
          })
          // A failed look leaves the row as it is; the next one tries again.
          .catch(() => undefined)
      }
    }, TRIM_CHECK_MS)
    return () => window.clearInterval(timer)
  }, [startedKey])
  return { has: (id: string) => started.has(id), add: (id: string) => setStarted((ids) => new Set(ids).add(id)) }
}

/** What a trim of this video would free. Nothing to cut, or a trim already under way, is thrown as its own sentence. */
export async function readTrimPlan(id: string): Promise<TrimPlan> {
  const plan = await loadTrimPlan(id)
  if (plan.running) throw new Error(TRIMMING_ALREADY)
  if (!plan.files.some((file) => !file.skipped)) throw new Error(NOTHING_TO_TRIM)
  return plan
}

/** The files a trim leaves whole, and why. Nothing when it cuts them all. */
export function LeftWhole({ lines }: { lines: string[] }) {
  if (!lines.length) return null
  return (
    <div className="space-y-1 text-sm text-muted-foreground">
      <p>Left whole:</p>
      <ul className="list-disc space-y-0.5 pl-5">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  )
}

/**
 * Trim to what's used (`workspace/docs/trim-to-used.md`) from the editor's ⋮;
 * a dashboard's is `trimAction` (`video-file-actions.tsx`). Reads what a trim
 * would free, then asks. Nothing to cut, or a trim already under way, is said
 * in the error toast instead. `dialog` is drawn once by the place that offers it.
 */
export function useTrimToUsed() {
  /** The plan the window shows, once read, and the video it is for. */
  const [asking, setAsking] = React.useState<{ id: string; plan: TrimPlan } | null>(null)
  const [busy, setBusy] = React.useState(false)
  const trims = useTrimsStarted()

  async function act(work: () => Promise<void>) {
    setBusy(true)
    dismissErrorToast()
    try {
      await work()
    } catch (failure) {
      showErrorToast(getTrimErrorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  /**
   * Reads the plan and opens the window. In the editor `saveFirst` sends the last edit, so the plan is of what is
   * on screen; `onAsked` runs as the window opens, to shut the menu it came from.
   */
  function ask(id: string, { saveFirst, onAsked }: { saveFirst?: () => Promise<void>; onAsked?: () => void } = {}) {
    void act(async () => {
      await saveFirst?.()
      const plan = await readTrimPlan(id)
      onAsked?.()
      setAsking({ id, plan })
    })
  }

  const words = asking ? trimPlanWords(asking.plan.files) : null
  const dialog = (
    <QuestionDropdown
      open={asking !== null}
      onOpenChange={(next) => {
        if (!next) setAsking(null)
      }}
      title="Trim this video to what's used?"
      description={words?.lead ?? ""}
      confirmLabel={`Trim and free about ${asking ? trimBytesText(asking.plan.freedBytes) : ""}`}
      loading={busy}
      onConfirm={() =>
        void act(async () => {
          if (!asking) return
          await startTrimToUsed(asking.id)
          trims.add(asking.id)
          setAsking(null)
        })
      }
    >
      <LeftWhole lines={words?.whole ?? []} />
    </QuestionDropdown>
  )

  return { ask, busy, started: trims.has, dialog }
}
