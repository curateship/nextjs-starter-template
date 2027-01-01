import * as React from "react"
import { Building2Icon } from "lucide-react"

import type { TrackerLoaded, TrackerSectionProps } from "@/components/city-tracker/tracker-dashboard/load-section"
import { NewPlaceDropdown } from "@/components/city-tracker/tracker-dashboard/new-place-dropdown"
import { placeCache, usePlaceActions } from "@/components/city-tracker/tracker-dashboard/place-actions"
import { PlaceRecord } from "@/components/city-tracker/tracker-dashboard/place-record"
import { PlacesTabs } from "@/components/city-tracker/tracker-dashboard/places-tabs"
import { TipRecord } from "@/components/city-tracker/tracker-dashboard/tip-record"
import { TrackerPhoto } from "@/components/city-tracker/tracker-photo"
import { EmptyRecord } from "@/components/crm/record-frame"
import { useNewsletterPicks } from "@/components/newsletters/newsletter-picks"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { needStanding, RequestsList, useRequests } from "@/components/shared/three-panel/requests-list"
import { getTrackerErrorMessage } from "@/lib/api/city-tracker/places"
import { requestSortOf } from "@/lib/directory/request-sort"
import { useListSearchNavigate } from "@/lib/nav/list-search"

const NOUN = { one: "request", many: "requests" }

/**
 * Needs you and Tips (task city-tracker/01, Part 1): what, why, and since
 * when. A tip opens what was sent, and the rest open the place.
 */
export function PlaceNeedsSection({
  data,
  tab,
  search,
  frame,
  onChanged,
}: TrackerSectionProps<Extract<TrackerLoaded, { section: "places" }>> & { tab: "needs" | "tips" }) {
  const setListSearch = useListSearchNavigate()
  const q = search.q ?? ""
  const { needs, tabCounts, total } = data.page
  const requests = useRequests({
    noun: NOUN,
    rows: needs,
    nameOf: (need) => need.name,
    standingOf: needStanding,
    openId: search.open,
    filterKey: [tab, q].join("|"),
    page: data.page,
    ...requestSortOf(search),
    describeError: getTrackerErrorMessage,
    refresh: () => {
      placeCache.forget()
      return onChanged()
    },
  })
  const { list, work } = requests
  const actionsOf = usePlaceActions({ work, list, newsletters: useNewsletterPicks("tracker") })
  React.useEffect(() => () => placeCache.forget(), [])
  const openNeed = needs.find((need) => need.id === search.open)

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle: (
      <RequestsList
        name="tracker-needs"
        requests={requests}
        tabs={<PlacesTabs value={tab} counts={tabCounts} q={search.q} />}
        search={{ value: q, label: "Search by name" }}
        primary={<NewPlaceDropdown />}
        main={{
          label: "Place",
          cell: (need) => ({
            lead: <TrackerPhoto place={need.face} sizes="28px" iconClassName="size-4" className="size-7 rounded-md" />,
            name: need.name,
            line: need.why,
          }),
        }}
        total={total}
        empty={
          q.trim() ? (
            <NoMatches words={q} noun="requests" onClear={() => setListSearch({ q: undefined, page: undefined })} />
          ) : tab === "needs" ? (
            "Nothing needs you."
          ) : (
            "No tips are waiting."
          )
        }
      />
    ),
    right: {
      label: "Request",
      showLabel: "Show the request",
      content: openNeed?.kind === "tip" ? (
        <TipRecord key={openNeed.id} id={openNeed.id} name={openNeed.name} requests={requests} onGone={list.skip} />
      ) : openNeed ? (
        <PlaceRecord
          key={openNeed.id}
          placeId={openNeed.id}
          name={openNeed.name}
          read={placeCache.get.bind(placeCache)}
          kinds={data.kinds}
          work={work}
          actionsOf={actionsOf}
          onSaved={() => {
            placeCache.forget(openNeed.id)
            void onChanged()
          }}
          onGone={list.skip}
        />
      ) : (
        <EmptyRecord
          title="Request"
          icon={<Building2Icon aria-hidden />}
          line={list.ids.length ? "Click a request to see it here." : q.trim() ? NO_MATCH_LINE : "What waits for your answer shows here."}
          hideLabel="Hide the request"
        />
      ),
    },
  })
}
