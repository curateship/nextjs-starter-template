import { HoursFields } from "@/components/travel/hours-fields"
import { PickMenuRow, PickRow } from "@/components/travel/pick-rows"
import { useSaveTrip } from "@/components/travel/trip-budget-card"
import { useTrip } from "@/components/travel/trip-context"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { formatHours } from "@/lib/travel/board"
import { readTripHours, TIME_GAPS, TIME_STEPS, type TripHours } from "@/lib/travel/rules"

/**
 * Trip settings' two rows for the times a day lists (Travel features 9): the
 * hours of the trip's days and of its weekends, how far apart its times are,
 * and the time kept free around an activity.
 */
export function TripHoursRows() {
  const { trip } = useTrip().page
  const save = useSaveTrip()
  const hours = readTripHours(trip)
  const { weekend } = hours
  return (
    <>
      <PickRow label="Available time" value={formatHours(hours)}>
        <div className="grid gap-4">
          <HoursFields id="trip-hours" value={hours} onPick={(picked) => void save({ hours: picked })} />
          {/* A trip with no dates has no Saturday, so its weekends aren't asked for. */}
          {trip.startDate ? (
            <div className="grid gap-3">
              <Label htmlFor="trip-weekends" className="font-normal">
                <Checkbox
                  id="trip-weekends"
                  checked={weekend !== null}
                  onCheckedChange={(on) => void save({ hours: { weekend: on === true ? { from: hours.from, to: hours.to } : null } })}
                />
                Weekends have their own
              </Label>
              {weekend ? (
                <HoursFields id="trip-weekend" value={weekend} onPick={(picked) => void save({ hours: { weekend: { ...weekend, ...picked } } })} />
              ) : null}
            </div>
          ) : null}
          <div className="grid gap-2">
            <Label htmlFor="trip-hours-every">Every</Label>
            <Select value={String(hours.step)} onValueChange={(step) => void save({ hours: { step: Number(step) as TripHours["step"] } })}>
              <SelectTrigger id="trip-hours-every" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TIME_STEPS.map((step) => (
                  <SelectItem key={step} value={String(step)}>
                    {step} minutes
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </PickRow>
      <PickMenuRow
        label="Time between activities"
        value={gapWords(hours.gap)}
        selected={String(hours.gap)}
        options={TIME_GAPS.map((gap) => ({ value: String(gap), label: gapWords(gap) }))}
        onPick={(gap) => void save({ hours: { gap: Number(gap) as TripHours["gap"] } })}
      />
    </>
  )
}

const gapWords = (minutes: number) => (minutes ? `${minutes} minutes` : "None")
