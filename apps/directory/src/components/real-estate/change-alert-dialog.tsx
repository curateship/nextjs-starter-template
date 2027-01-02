import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { BoxProblem } from "@/components/shared/box-problem"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { FormDialog } from "@/components/ui/form-dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getSaveErrorMessage } from "@/lib/api/directory/saves"
import { changeMyRealEstateAlert, type RealEstateMailChoices } from "@/lib/api/real-estate/saves"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"
import type { RealEstateAlert } from "@/lib/real-estate/real-estate-alerts"
import { BEDS_FILTERS, MAX_DOLLARS, bedsFilterLabel } from "@/lib/real-estate/real-estate-page"

const ANY = "any"

/** "2500" from "$2,500", or undefined for an empty box. */
const dollars = (typed: string) => (typed.trim() ? Number(typed.replace(/[$,\s]/g, "")) : undefined)

/** Change on a real estate alert: its area, its bedrooms and its price (task directory/52, Part 47). */
export function ChangeAlertDialog({
  siteId,
  alert,
  areas,
  onClose,
  onChanged,
}: {
  siteId: string
  alert: RealEstateAlert
  areas: { name: string; slug: string }[]
  onClose: () => void
  onChanged: (alerts: RealEstateMailChoices["alerts"]) => void
}) {
  const was = {
    area: alert.search.area ?? ANY,
    beds: alert.search.beds === undefined ? ANY : String(alert.search.beds),
    min: alert.search.min === undefined ? "" : String(alert.search.min),
    max: alert.search.max === undefined ? "" : String(alert.search.max),
  }
  const [draft, setDraft] = React.useState(was)
  const [run, busy] = useAsyncAction(getSaveErrorMessage)
  const set = (patch: Partial<typeof was>) => setDraft((now) => ({ ...now, ...patch }))
  const [min, max] = [dollars(draft.min), dollars(draft.max)]
  const wrongPrice = (price: number | undefined) =>
    price !== undefined && !(price >= 1 && price <= MAX_DOLLARS) ? "Type a price in dollars, such as 2500." : undefined
  const needed = useNeededBoxes({
    "alert-min": wrongPrice(min),
    "alert-max":
      wrongPrice(max) ?? (min !== undefined && max !== undefined && min > max ? "This has to be higher than the lowest price." : undefined),
  })
  const rent = alert.search.tab === "rent"

  async function save() {
    if (needed.refused()) return
    const done = await run(async () =>
      onChanged(
        await changeMyRealEstateAlert({
          workspaceId: siteId,
          alertId: alert.id,
          area: draft.area === ANY ? undefined : draft.area,
          beds: draft.beds === ANY ? undefined : Number(draft.beds),
          min: min === undefined ? undefined : Math.round(min),
          max: max === undefined ? undefined : Math.round(max),
        })
      )
    )
    if (done) onClose()
  }

  const price = (id: "min" | "max", label: string) => (
    <div className="grid content-start gap-2">
      <FieldLabel htmlFor={`alert-${id}`}>{label}</FieldLabel>
      <Input
        id={`alert-${id}`}
        inputMode="numeric"
        placeholder="Any"
        maxLength={14}
        value={draft[id]}
        disabled={busy}
        {...needed.mark(`alert-${id}`)}
        onChange={(event) => set({ [id]: event.target.value })}
      />
      <BoxProblem id={`alert-${id}`} words={needed.words(`alert-${id}`)} />
    </div>
  )

  return (
    <FormDialog open dirty={JSON.stringify(draft) !== JSON.stringify(was)} busy={busy} onClose={onClose}>
      {(requestClose) => (
        <DialogContent variant="admin" className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Change this alert</DialogTitle>
            <DialogDescription>You hear about what comes on the site from now on.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Card size="sm">
              <CardHeader>
                <CardTitle>What to look for</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                {areas.length ? (
                  <div className="grid gap-2">
                    <FieldLabel htmlFor="alert-area">Area</FieldLabel>
                    <Select value={draft.area} disabled={busy} onValueChange={(area) => set({ area })}>
                      <SelectTrigger id="alert-area" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={ANY}>Anywhere</SelectItem>
                        {areas.map((area) => (
                          <SelectItem key={area.slug} value={area.slug}>
                            {area.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}
                <div className="grid gap-2">
                  <FieldLabel htmlFor="alert-beds">Bedrooms</FieldLabel>
                  <Select value={draft.beds} disabled={busy} onValueChange={(beds) => set({ beds })}>
                    <SelectTrigger id="alert-beds" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ANY}>Any</SelectItem>
                      {BEDS_FILTERS.map((beds) => (
                        <SelectItem key={beds} value={String(beds)}>
                          {bedsFilterLabel(beds)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {price("min", rent ? "Lowest rent" : "Lowest price")}
                {price("max", rent ? "Highest rent" : "Highest price")}
              </CardContent>
            </Card>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={requestClose}>
              Cancel
            </Button>
            <Button type="button" disabled={busy} onClick={() => void save()}>
              {busy ? <Loader2Icon className="animate-spin" /> : null}
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </FormDialog>
  )
}
