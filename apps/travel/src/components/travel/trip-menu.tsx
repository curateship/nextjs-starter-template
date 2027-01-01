import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { CalendarDaysIcon, InfoIcon, LuggageIcon, StarIcon, Trash2Icon } from "lucide-react"

import { MenuBand, MenuViewFooterButton } from "@/components/shared/notes/menu-views"
import { LockRow } from "@/components/shared/notes/page-rows"
import { MenuFooterButton, TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { RateTrip } from "@/components/travel/rate-trip"
import { useTrip } from "@/components/travel/trip-context"
import { FieldMenuRow, useTripFields } from "@/components/travel/trip-fields"
import { useTripAction } from "@/components/travel/use-trip-action"
import { useTripBin } from "@/components/travel/use-trip-bin"
import { ScrollArea } from "@/components/ui/scroll-area"
import { saveTrip } from "@/lib/api/travel/trips"
import { getTravelErrorMessage } from "@/lib/travel/errors"

/**
 * The trip's ⋮, Trip settings, at the top of its left panel: the shell's flat
 * tabbed menu (Travel trips 4, part 3). Trip, Dates and Details fold. A row
 * drops its own box or list, and one with a lot in it, such as Cover photo,
 * opens inside the same dropdown (Tyler, 1 Jan 2027: "Those are reserved for
 * settings with a lot of options"). The foot, which stays in view, has Rate the
 * trip, Lock blocks, then Delete ("delete always bottom").
 *
 * The description isn't in it: it is written in place under the panel's
 * header. Every field saves itself, so the one being typed in is left before
 * the menu shuts.
 */
export function TripMenu() {
  const { trip } = useTrip().page
  const navigate = useNavigate()
  const fields = useTripFields()
  const [open, setOpen] = React.useState(false)
  const { binTrips, busy: deleting } = useTripBin()
  const lock = useLockBlocks()
  const repeats = fields.repeats(() => setOpen(false))

  // Into the Trips table's Bin, so it doesn't ask first (Travel features part 8). It lands on the Bin tab
  // with the trip open on the right, so the page itself shows where it went (Travel polish part 15).
  async function deleteTrip() {
    setOpen(false)
    if (await binTrips([trip], { reload: false })) await navigate({ to: "/trips", search: { show: "bin", open: trip.id } })
  }

  return (
    <TabbedMenu
      label="Trip settings"
      flat
      width="20.4rem"
      open={open}
      onOpenChange={setOpen}
      tabs={[
        {
          value: "settings",
          label: "Settings",
          footer: (
            // One inset for the three, which the shell draws a hair apart.
            <div className="grid [&_button]:gap-2 [&_button]:px-[5px]">
              <MenuViewFooterButton id="trip-rate" icon={<StarIcon />} view={(leave) => <RateTrip back onLeave={leave} onClose={leave} />}>
                Rate the trip
              </MenuViewFooterButton>
              <LockRow locked={lock.locked} busy={lock.busy} onLock={lock.set} />
              <div className="[&_button]:text-destructive">
                <MenuFooterButton icon={<Trash2Icon />} disabled={deleting} onClick={() => void deleteTrip()}>
                  Delete
                </MenuFooterButton>
              </div>
            </div>
          ),
          content: (
            // Never so tall that the foot under it leaves a short screen: 9rem is the tab and the foot.
            <ScrollArea viewportClassName="max-h-[min(75vh,44rem,calc(var(--radix-popover-content-available-height)-9rem))]">
              <MenuBand storageId="trip-settings-trip" icon={<LuggageIcon />} title="Trip">
                {[fields.name, fields.destination, fields.tags, fields.cover].map((field) => (
                  <FieldMenuRow key={field.id} field={field} />
                ))}
              </MenuBand>
              <MenuBand storageId="trip-settings-dates" icon={<CalendarDaysIcon />} title="Dates">
                {[...fields.dates, ...fields.hours].map((field) => (
                  <FieldMenuRow key={field.id} field={field} />
                ))}
              </MenuBand>
              <MenuBand storageId="trip-settings-details" icon={<InfoIcon />} title="Details">
                {[fields.status, fields.currency, fields.travelMode, ...(repeats ? [repeats] : [])].map((field) => (
                  <FieldMenuRow key={field.id} field={field} />
                ))}
              </MenuBand>
            </ScrollArea>
          ),
        },
      ]}
    />
  )
}

/**
 * Lock blocks (Tyler, 7 Nov 2026: "add lock blocks button"): the trip's
 * description in the left panel, its words and blocks, reads only until it's
 * unlocked. The Budget block's tabs and fold still work, since they change
 * nothing on the trip.
 */
export function useLockBlocks() {
  const { page, refreshTrip } = useTrip()
  const { trip } = page
  const [run, busy] = useTripAction(getTravelErrorMessage)
  return {
    locked: trip.descriptionLocked,
    busy,
    set: (descriptionLocked: boolean) =>
      void run(async () => {
        await saveTrip({ tripId: trip.id, descriptionLocked })
        await refreshTrip()
      }),
  }
}
