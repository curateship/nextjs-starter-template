import * as React from "react"
import { announce } from "@/lib/announce"
import { askedChange } from "@/lib/asked-change"
import { RefusedChange } from "@/lib/bulk-change"
import { isLostConnection } from "@/lib/lost-connection"
import { dismissChangeError, dismissErrorToast, showChangeError, showErrorToast } from "@/lib/toast/error-toast"

/**
 * The shape every button that calls the server takes: clear the last failure,
 * mark itself busy, do the work, show the failure as a toast if it did not
 * work, and stop being busy either way. Nothing pops up when it works: the
 * screen showing the change is the answer (Tyler, 10 Nov 2026: "Remove all
 * success toast").
 *
 * `describeError` is the feature's own `getXErrorMessage`, so a failure is
 * still reported in that feature's words.
 *
 *     const [run, busy] = useAsyncAction(getPlanErrorMessage)
 *     …
 *     onClick={() => run(() => archivePlan(id))}
 *
 * `run` returns true when the work succeeded, for the callers that need to
 * close a dialog only on success.
 *
 * Work a table's cell asks for (`asked-change.ts`) has a message that names the
 * value and whose it is, and a screen reader hears "Saved".
 */
export function useAsyncAction(describeError: (error: unknown) => string) {
  const [busy, setBusy] = React.useState(false)

  const run = React.useCallback(
    async (work: () => Promise<unknown>) => {
      const change = askedChange()
      if (change) dismissChangeError(change.what)
      else dismissErrorToast()
      setBusy(true)
      try {
        await work()
        if (change) announce("Saved")
        return true
      } catch (error) {
        const lost = isLostConnection(error)
        if (!change) showErrorToast(lost ? "No connection. Check it and try again." : describeError(error))
        else if (lost) showChangeError(change.what, `No connection. ${change.what} was not changed.`, change.again)
        else {
          const why = error instanceof RefusedChange ? `: ${error.reason}.` : `. ${describeError(error)}`
          showChangeError(change.what, `${change.what} was not changed${why}`)
        }
        return false
      } finally {
        setBusy(false)
      }
    },
    [describeError]
  )

  return [run, busy] as const
}
