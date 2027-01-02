import { useBlocker } from "@tanstack/react-router"

import { WrappedTitle } from "@/components/directory/wrapped-title"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { listOfWords } from "@/lib/directory/awards"

/**
 * Asks before the business dashboard's Listing or People is left with changes
 * nobody sent (task polish/38, Part 32). One for the whole page, naming the
 * listings that have some.
 *
 * - Picking another listing at the top keeps the address and swaps the boxes
 *   under it, so it asks too.
 * - Anything else in the address is a window over the page, and asks nothing.
 * - Closing the tab, or going to another site, gets the browser's question.
 */
export function LeaveUnsentQuestion({
  titles,
  listingId,
}: {
  titles: string[]
  /** The listing the boxes are about, on a page that shows one of several. */
  listingId?: string
}) {
  const blocker = useBlocker({
    shouldBlockFn: ({ current, next }) => {
      const asked = (next.search as { listing?: string } | undefined)?.listing
      return current.pathname !== next.pathname || (listingId !== undefined && asked !== undefined && asked !== listingId)
    },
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
