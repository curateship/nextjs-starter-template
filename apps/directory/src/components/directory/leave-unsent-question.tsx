import { useBlocker } from "@tanstack/react-router"

import { WrappedTitle } from "@/components/directory/wrapped-title"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { listOfWords } from "@/lib/directory/awards"

/**
 * Asks before My listings is left with changes nobody sent (task polish/38,
 * Part 32). One for the whole page, naming the listings that have some.
 *
 * - The page's own windows live in its address (`?applicants=`, `?enquiries=`
 *   and the rest). Opening one stays on the page, so nothing is asked.
 * - Closing the tab, or going to another site, gets the browser's question.
 */
export function LeaveUnsentQuestion({ titles }: { titles: string[] }) {
  const blocker = useBlocker({
    shouldBlockFn: leavesThePage,
    enableBeforeUnload: true,
    disabled: titles.length === 0,
    withResolver: true,
  })
  return (
    <ConfirmDialog
      open={blocker.status === "blocked"}
      onOpenChange={(open) => {
        if (!open) blocker.reset?.()
      }}
      title={<WrappedTitle>Leave without sending?</WrappedTitle>}
      description={`Your changes to ${listOfWords(titles)} have not been sent for approval. If you leave, they are gone.`}
      cancelLabel="Keep editing"
      confirmLabel="Leave"
      onConfirm={() => blocker.proceed?.()}
    />
  )
}

const leavesThePage = ({ current, next }: { current: { pathname: string }; next: { pathname: string } }) =>
  current.pathname !== next.pathname
