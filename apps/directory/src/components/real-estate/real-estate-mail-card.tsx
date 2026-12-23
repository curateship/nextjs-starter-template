import * as React from "react"
import { BellIcon, Trash2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { getSaveErrorMessage } from "@/lib/api/directory/saves"
import { deleteMyRealEstateAlert, setSavedPropertyEmails, type SiteRealEstateMail } from "@/lib/api/real-estate/saves"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { focusRing } from "@/lib/layout/focus-ring"
import { alertPath } from "@/lib/real-estate/real-estate-alerts"

/**
 * One site's real estate emails on the saved page (task real-estate/01, Parts
 * 40 and 41): the switch for emails about saved properties, and the account's
 * alerts, each one deleted here. An alert is made on the Real estate page,
 * with "Email me new ones".
 */
export function RealEstateMailCard({ site }: { site: SiteRealEstateMail }) {
  const [alerts, setAlerts] = React.useState(site.alerts)
  const [savedChanges, setSavedChanges] = React.useState(site.savedChanges)
  const [run, busy] = useAsyncAction(getSaveErrorMessage)
  const switchId = `saved-property-emails-${site.siteId}`
  return (
    <Card>
      <CardHeader>
        <CardTitle>Real estate emails</CardTitle>
        <CardDescription>
          One email a day at most from {site.siteName}, naming every new match and every change. Every email has a stop link.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-1">
          <div className="flex items-center gap-2">
            <Switch
              id={switchId}
              checked={savedChanges}
              disabled={busy}
              onCheckedChange={(on) =>
                void run(async () => {
                  await setSavedPropertyEmails({ workspaceId: site.siteId, on })
                  setSavedChanges(on)
                })
              }
            />
            <label htmlFor={switchId} className="text-sm font-medium">
              Email me when a saved property changes
            </label>
          </div>
          <p className="text-xs text-muted-foreground">A price drop, a new open house, and when it is sold or rented.</p>
        </div>
        {alerts.length ? (
          <ul className="divide-y">
            {alerts.map((alert) => (
              <li key={alert.id} className="flex min-h-12 items-center gap-3 py-2">
                {/* Opens the Real estate page on what the alert matches now. */}
                <a
                  href={`${site.siteUrl}${alertPath(alert.search)}`}
                  className={`-my-1 flex min-w-0 flex-1 items-center gap-3 rounded-md py-1 hover:bg-accent/40 ${focusRing}`}
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted">
                    <BellIcon className="size-4 text-muted-foreground" aria-hidden="true" />
                  </span>
                  <span className="grid min-w-0 flex-1">
                    <span className="text-sm font-medium wrap-anywhere">{alert.words}</span>
                    <span className="text-xs text-muted-foreground">New matches are emailed to you</span>
                  </span>
                </a>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  disabled={busy}
                  aria-label={`Delete the alert for ${alert.words}`}
                  onClick={() =>
                    void run(async () => {
                      setAlerts(await deleteMyRealEstateAlert({ workspaceId: site.siteId, alertId: alert.id }))
                    })
                  }
                >
                  <Trash2Icon />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            No alerts. Click "Email me new ones" on the Real estate page to hear about new properties.
          </p>
        )}
      </CardContent>
    </Card>
  )
}
