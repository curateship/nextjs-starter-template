import * as React from "react"

import { getFlowRun, type FlowRunDetail } from "@/lib/api/video/flow"

/** How often the page asks how the run is getting on while a step is being made. */
const POLL_MS = 3_000
/** How many checks in a row may fail before the page says so: one short blip shows nothing. */
const FAILS_BEFORE_SAYING = 3

/**
 * Asks how a run is getting on every 3 seconds while `making`, and hands each
 * answer to `onRun`. True once three checks in a row have failed, so the run
 * never looks as if it is still working when nothing can be read about it;
 * false again at the next answer (Tyler, 19 Dec 2026, picking "A Flow run says
 * when it loses contact").
 */
export function useRunChecks(runId: string, making: boolean, onRun: (run: FlowRunDetail) => void): boolean {
  const [lost, setLost] = React.useState(false)
  React.useEffect(() => {
    if (!making) return
    let failed = 0
    let live = true
    const timer = window.setInterval(() => {
      getFlowRun(runId).then(
        (run) => {
          if (!live) return
          failed = 0
          setLost(false)
          onRun(run)
        },
        () => {
          if (!live) return
          failed += 1
          if (failed >= FAILS_BEFORE_SAYING) setLost(true)
        }
      )
    }, POLL_MS)
    return () => {
      live = false
      window.clearInterval(timer)
      setLost(false)
    }
  }, [making, onRun, runId])
  return lost
}
