import * as React from "react"
import { Link } from "@tanstack/react-router"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import {
  addToCompare,
  clearCompare,
  compareTickOutcome,
  emptyCompareList,
  readCompareList,
  removeFromCompare,
  startCompareWith,
  subscribeToCompare,
  type CompareList,
} from "@/lib/real-estate/real-estate-browser-lists"
import { COMPARE_MOST } from "@/lib/real-estate/real-estate-compare"
import { DEAL_LABELS, type Deal } from "@/lib/real-estate/real-estate-fields"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/**
 * What this browser has ticked to compare (task real-estate/01, Part 29). The
 * server and the first browser render both see nothing ticked, and the real
 * list arrives straight after, so the two never disagree about the page.
 */
export function useCompareList(): CompareList {
  return React.useSyncExternalStore(subscribeToCompare, readCompareList, emptyCompareList)
}

/**
 * The Compare tick on a card and on a property's page. Up to four, of one tab.
 * A fifth says why it was not added. One from the other tab asks first,
 * because adding it starts the comparison again.
 */
export function CompareTick({
  property,
  className,
}: {
  property: { id: string; deal: Deal; title: string }
  className?: string
}) {
  const list = useCompareList()
  const [asking, setAsking] = React.useState(false)
  const ticked = list.ids.includes(property.id)

  const tick = () => {
    // Read again at the click: another tab of the site may have changed it.
    const outcome = compareTickOutcome(readCompareList(), property)
    if (outcome === "remove") removeFromCompare(property.id)
    else if (outcome === "add") addToCompare(property)
    else if (outcome === "full") {
      showErrorToast(`You can compare ${COMPARE_MOST} properties at a time. Take one off to add this one.`)
    } else setAsking(true)
  }

  return (
    <>
      {/* Above the card's own link, which covers the whole card. */}
      <label className={cn("relative z-10 inline-flex w-fit cursor-pointer items-center gap-2 text-sm", className)}>
        <Checkbox checked={ticked} onCheckedChange={tick} aria-label={`Compare ${property.title}`} />
        Compare
      </label>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        destructive={false}
        title="Start a new comparison?"
        description={`You are comparing properties ${DEAL_LABELS[list.deal].toLowerCase()}, and this one is ${DEAL_LABELS[property.deal].toLowerCase()}. The two are never compared. Starting again takes the others off.`}
        confirmLabel="Start again"
        onConfirm={() => {
          startCompareWith(property)
          setAsking(false)
        }}
      />
    </>
  )
}

/**
 * The bar at the foot of every page that has a Compare tick. It shows once
 * something is ticked, and stays in view while the page scrolls, so the way to
 * the comparison is never further than the tick was.
 */
export function CompareBar() {
  const list = useCompareList()
  const count = list.ids.length
  if (!count) return null
  return (
    <div className="sticky bottom-4 z-20 flex justify-center">
      <div
        role="region"
        aria-label="Properties to compare"
        className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 rounded-xl border bg-background px-4 py-2 shadow-lg"
      >
        <p className="text-sm font-medium">
          {count === 1 ? "1 property" : `${count} properties`} to compare
        </p>
        <div className="flex items-center gap-2">
          <Button asChild size="sm">
            <Link to="/real-estate/compare">Compare</Link>
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={clearCompare}>
            Clear
          </Button>
        </div>
      </div>
    </div>
  )
}
