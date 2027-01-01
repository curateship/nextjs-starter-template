import type { CrmFrame } from "@/components/crm/crm-frame"
import { loadTrackerKinds } from "@/lib/api/city-tracker/kinds"
import { loadTrackerPlacesPage, type TrackerPlacesPage } from "@/lib/api/city-tracker/places"
import { type CustomSection, loadCustomSectionRows, loadCustomSections, type CustomSectionSummary } from "@/lib/api/directory/custom-sections"
import { trackerSectionOf, type TrackerSearch } from "@/lib/city-tracker/tracker-dashboard-search"
import type { TrackerKind } from "@/lib/city-tracker/tracker-fields"

/** What the route reads for the City tracker dashboard's row showing. Each row reads only its own records. */
export type TrackerLoaded =
  | { section: "overview" }
  | { section: "places"; page: TrackerPlacesPage; kinds: TrackerKind[]; sections: CustomSection[] }
  | { section: "fields"; sections: CustomSectionSummary[]; kinds: TrackerKind[] }
  | { section: "kinds"; kinds: TrackerKind[] }

/** What every row of the dashboard is handed by the frame. */
export type TrackerSectionProps<Data> = {
  data: Data
  search: TrackerSearch
  frame: CrmFrame
  /** Something changed: the counts on the left and the list read again. */
  onChanged: () => Promise<unknown>
}

export async function loadTrackerSection(search: TrackerSearch): Promise<TrackerLoaded> {
  const section = trackerSectionOf(search)
  switch (section) {
    case "overview":
      return { section }
    case "kinds":
      return { section, kinds: await loadTrackerKinds() }
    case "fields": {
      const [sections, kinds] = await Promise.all([loadCustomSectionRows("tracker"), loadTrackerKinds()])
      return { section, sections, kinds }
    }
    case "places": {
      const [page, kinds, sections] = await Promise.all([
        loadTrackerPlacesPage({
          tab: search.tab ?? "published",
          q: search.q,
          status: search.status,
          stage: search.stage,
          kindId: search.kind,
          neighbourhoodId: search.neighbourhood,
          gap: search.gap,
          filled: search.filled,
          views: search.days,
          sort: search.sort,
          direction: search.direction,
          page: search.page,
          limit: search.size,
        }),
        loadTrackerKinds(),
        loadCustomSections("tracker"),
      ])
      return { section, page, kinds, sections }
    }
  }
}
