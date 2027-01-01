import { SideRows } from "@/components/shared/notes/side-rows"
import { ErrorRow } from "@/components/ui/error-row"
import { InfoTip } from "@/components/ui/field-label"
import { LoadingRow } from "@/components/ui/loading-row"
import { getGoogleUse } from "@/lib/api/travel/google-use"
import { useLoad } from "@/lib/hooks/use-load"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { googleCountStartsAt } from "@/lib/travel/google-day"

/**
 * Google use, a widget on the Admin dashboard's Overview (Tyler, 1 Jan 2027:
 * "convert this in settings to a widget"). Read only: how many Google lookups
 * everyone used today and this month, and the five people who used the most
 * this month. Its days are the count's own, so the dashboard's range doesn't
 * change it. The first line says when the count starts over on the reader's
 * own clock (Travel polish 4, part 30).
 */
export default function GoogleUseWidget() {
  const { data: use, error, retry } = useLoad(getGoogleUse, getTravelErrorMessage, { remember: "travel-google-use" })
  if (!use) {
    return error ? <ErrorRow message={error} onRetry={retry} className="p-3" /> : <LoadingRow label="Loading Google use…" className="p-3" />
  }
  return (
    <>
      {error ? <ErrorRow message={error} onRetry={retry} className="p-3" /> : null}
      <p className="px-4 pt-3 text-muted-foreground">
        Each person gets 100 Google lookups a day. The count starts again at {googleCountStartsAt()}.{" "}
        <InfoTip
          about="Google use"
          className="align-[-2px]"
          tip="Picking a place, filling an activity from a Maps link, a place in a drafted plan, a place's photo and a new travel time each count as one."
        />
      </p>
      {use.googleOn ? null : (
        <p className="px-4 pt-2 text-muted-foreground">
          Google Maps isn't set up on this server, so nothing is looked up or counted yet.
        </p>
      )}
      <SideRows
        rows={[
          { key: "today", name: "Today", value: use.today.toLocaleString() },
          { key: "month", name: "This month", value: use.month.toLocaleString() },
        ]}
        empty=""
      />
      <h3 className="px-4 pt-2 font-medium">Most this month</h3>
      <SideRows
        rows={use.top.map((person) => ({
          key: person.email,
          name: person.name,
          line: person.email,
          value: person.lookups.toLocaleString(),
        }))}
        empty="Nobody has used a Google lookup this month."
      />
    </>
  )
}
