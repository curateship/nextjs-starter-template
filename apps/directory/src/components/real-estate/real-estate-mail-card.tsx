import * as React from "react"
import { BellIcon, SettingsIcon, Trash2Icon } from "lucide-react"

import { ChangeAlertDialog } from "@/components/real-estate/change-alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { getSaveErrorMessage } from "@/lib/api/directory/saves"
import { deleteMyRealEstateAlert, type SiteRealEstateMail } from "@/lib/api/real-estate/saves"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { focusRing } from "@/lib/layout/focus-ring"
import { alertPath, type RealEstateAlert } from "@/lib/real-estate/real-estate-alerts"

/**
 * One site's real estate alerts on the saved page (task real-estate/01, Part
 * 40), each one changed and deleted here. An alert is made on the Real estate
 * page, with "Email me new ones". The switch for emails about saved properties
 * is on Profile, with every other email.
 */
export function RealEstateMailCard({ site }: { site: SiteRealEstateMail }) {
  const [alerts, setAlerts] = React.useState(site.alerts)
  const [changing, setChanging] = React.useState<RealEstateAlert | null>(null)
  const [run, busy] = useAsyncAction(getSaveErrorMessage)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Real estate alerts</CardTitle>
        <CardDescription>
          One email a day at most from {site.siteName}, naming every new match and every change. Every email has a stop link.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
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
                  aria-label={`Change the alert for ${alert.words}`}
                  onClick={() => setChanging(alert)}
                >
                  <SettingsIcon />
                </Button>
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
      {changing ? (
        <ChangeAlertDialog
          key={changing.id}
          siteId={site.siteId}
          alert={changing}
          areas={site.areas}
          onClose={() => setChanging(null)}
          onChanged={setAlerts}
        />
      ) : null}
    </Card>
  )
}
