import * as React from "react"
import { useRouter } from "@tanstack/react-router"

import { calendarChanged } from "@/components/fitness/program/calendar-version"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"

let running = 0

/** Whether a change is on its way, so reading the program again waits for it (`use-caught-up.ts`). */
export const programSaving = () => running > 0

/**
 * A change to the program on screen: sent, then the calendar and the page are
 * read again. A refusal says why in the error toast and answers false.
 */
export function useProgramAction() {
  const router = useRouter()
  const [run, busy] = useAsyncAction(getFitnessErrorMessage)
  const act = React.useCallback(
    (work: () => Promise<unknown>) => {
      running += 1
      return run(async () => {
        await work()
        calendarChanged()
        await router.invalidate({ sync: true })
      }).finally(() => {
        running -= 1
      })
    },
    [router, run]
  )
  return [act, busy] as const
}
