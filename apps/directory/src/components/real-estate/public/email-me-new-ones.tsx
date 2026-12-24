import * as React from "react"
import { BellIcon, BellRingIcon } from "lucide-react"

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { getSaveErrorMessage } from "@/lib/api/directory/saves"
import { deleteMyRealEstateAlert, emailMeNewRealEstate, loadMyAlertsHere } from "@/lib/api/real-estate/saves"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { focusRing } from "@/lib/layout/focus-ring"
import { listOfWords } from "@/lib/directory/awards"
import {
  ALERT_KEEPS,
  sameAlert,
  type RealEstateAlert,
  type RealEstateAlertSearch,
} from "@/lib/real-estate/real-estate-alerts"
import { cn } from "@/lib/utils"

function signIn() {
  const redirect = `${window.location.pathname}${window.location.search}`
  window.location.assign(`/login?redirect=${encodeURIComponent(redirect)}`)
}

/**
 * "Email me new ones" beside the Real estate page's Filters (task
 * real-estate/01, Part 40). A click keeps the tab and the kind,
 * neighbourhood, price and bedrooms in view as an alert. While an alert for
 * exactly those exists the button is lit, and a click on it deletes that
 * alert. Somebody signed out is sent to sign in and comes back to the same
 * page. The hint names what an alert keeps, and the filters in view it can't.
 */
export function EmailMeNewOnes({ search, leftOut }: { search: RealEstateAlertSearch; leftOut: string[] }) {
  // Wrapped, so "signed out" (an answer of null) is told apart from "not read yet".
  const read = useLoad(() => loadMyAlertsHere().then((here) => ({ here })), getSaveErrorMessage)
  const [changed, setChanged] = React.useState<RealEstateAlert[] | null>(null)
  const [run, busy] = useAsyncAction(getSaveErrorMessage)
  const here = read.data?.here ?? null
  const alerts = changed ?? here?.alerts ?? []
  const on = alerts.find((alert) => sameAlert(alert.search, search))

  const click = () => {
    // Read and found nobody signed in. Before the read comes back, the server's own answer decides.
    if (read.data && !here) return signIn()
    void run(async () => {
      try {
        setChanged(
          on && here
            ? await deleteMyRealEstateAlert({ workspaceId: here.siteId, alertId: on.id })
            : await emailMeNewRealEstate(search)
        )
      } catch (error) {
        if (error instanceof Error && error.message.includes("AUTH_REQUIRED")) return signIn()
        throw error
      }
    })
  }

  const Icon = on ? BellRingIcon : BellIcon
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-pressed={Boolean(on)}
          disabled={busy}
          onClick={click}
          className={cn(
            "mt-[3px] inline-flex h-8 shrink-0 items-center gap-1.5 self-start rounded-sm text-sm whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
            on && "font-medium text-foreground",
            focusRing
          )}
        >
          <Icon aria-hidden="true" className="size-4" />
          {on ? "Emailing you new ones" : "Email me new ones"}
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">
        {on
          ? `Click to stop. You get one email a day at most, naming every new match for ${ALERT_KEEPS}.`
          : `One email a day at most, naming every new match for ${ALERT_KEEPS}. You need to be signed in.`}
        {leftOut.length ? ` It can't use ${listOfWords(leftOut)}, so you hear about more than you see here.` : null}
      </TooltipContent>
    </Tooltip>
  )
}
