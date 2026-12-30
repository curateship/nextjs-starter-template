import * as React from "react"
import { useExplorerHoldings } from "./use-explorer-holdings"
import { ExplorerArrivalStrip } from "./explorer-arrivals"
import { ExplorerMap } from "./explorer-map"
import { useTradePageTitle } from "@/app/page-title"
import { Badge } from "@/components/ui/badge"
import { TableSurface } from "@/components/ui/table"
import { PageCardFolds } from "@/components/trade/card-folds"
import type { ExplorerOpening } from "@/lib/api/trade/market-explorer"
import {
  marketHistory,
  useLiveFiguresMap,
} from "@/lib/trade/live-market"
import { StreamedVenue } from "./streamed-venue"
import { ExplorerControls } from "./explorer-controls"
import { ExplorerStatus } from "./explorer-status"
import { explorerRows } from "./explorer-rows"
import { useExplorerFolders } from "./use-explorer-folders"
import { ExplorerTable } from "./explorer-table"
import {
  useExplorerClock,
  useExplorerLive,
  useExplorerPrefs,
  useExplorerVenues,
} from "./use-explorer"

/** Its dropdowns remember their folded cards the way the Trade dashboard does. */
export function MarketExplorerPage({ opening }: { opening: ExplorerOpening }) {
  return (
    <PageCardFolds>
      <MarketExplorer opening={opening} />
    </PageCardFolds>
  )
}

function MarketExplorer({ opening }: { opening: ExplorerOpening }) {
  useTradePageTitle("Markets")
  const [lastVisit] = React.useState(opening.prefs.lastVisit)
  const now = useExplorerClock()
  const { prefs, change, setSearch } = useExplorerPrefs(opening.prefs, true)
  const { venues, accept, retry, retrying, pending } = useExplorerVenues(
    opening,
    prefs.current.exchanges
  )
  const catalogs = useExplorerLive(venues, retry)
  const figures = useLiveFiguresMap(
    catalogs.flatMap((catalog) => catalog.rows.map((row) => row.key))
  )
  // Kept here, so the box still shows it when View is opened again.
  const [minimumVolume, setMinimumVolume] = React.useState(
    opening.minimumVolume
  )
  const [folderNotice, setFolderNotice] = React.useState("")
  const folders = useExplorerFolders(prefs.current.exchanges, (name) => {
    if (prefs.current.folder !== name) return
    const current = { ...prefs.current, folder: "" }
    change({
      ...prefs,
      current,
      views: prefs.views.map((one) =>
        one.id === prefs.activeView ? { ...one, view: current } : one
      ),
    })
    setFolderNotice(
      `Folder ${name} was deleted. The folder filter was cleared.`
    )
  })
  const holdings = useExplorerHoldings()
  const folderNames = [
    ...new Set(
      Object.values(folders.folders).flatMap(
        (list) =>
          list?.map((folder) => (folder.isFav ? "Fav" : folder.name)) ?? []
      )
    ),
  ].sort()
  const rows = explorerRows(
    venues,
    figures,
    marketHistory,
    now,
    prefs.current,
    { folders: folders.folders, marks: holdings.marks }
  )
  const count = catalogs.reduce((sum, catalog) => sum + catalog.rows.length, 0)
  const hidden = venues.reduce((sum, venue) => sum + venue.hidden, 0)
  return (
    <TableSurface className="flex min-h-0 min-w-0 flex-1 flex-col">
      {opening.venues.map((venue) => (
        <StreamedVenue key={venue.protocol} venue={venue} accept={accept} />
      ))}
      <div className="min-w-0 shrink-0">
        <ExplorerControls
          folderNames={folderNames}
          prefs={prefs}
          change={change}
          setSearch={setSearch}
          opening={opening}
          venues={venues}
          summary={<Badge variant="secondary">{count.toLocaleString()}</Badge>}
          status={{
            summary: `${catalogs.length} exchanges`,
            attention:
              holdings.error ||
              holdings.failed > 0 ||
              catalogs.some((catalog) => catalog.firstSeenError) ||
              venues.some((venue) => venue.message !== null),
            content: (
              <ExplorerStatus
                count={count}
                hidden={hidden}
                notes={[
                  folderNotice,
                  holdings.loading ? "Your wallets are loading." : "",
                  holdings.failed > 0
                    ? `${holdings.failed} wallet${holdings.failed === 1 ? "" : "s"} did not answer.`
                    : "",
                  holdings.error ? "Wallet holdings could not be loaded." : "",
                  catalogs.some((catalog) => catalog.firstSeenError)
                    ? "First-seen dates are unavailable."
                    : "",
                  pending > 0 ? `${pending} exchanges are loading.` : "",
                ].filter(Boolean)}
                minimumVolume={minimumVolume}
                onMinimumVolumeSaved={(volume) => {
                  setMinimumVolume(volume)
                  // The server hides the markets, so each list is asked again.
                  for (const venue of prefs.current.exchanges) void retry(venue)
                }}
                venues={venues}
                now={now}
                retrying={retrying}
                retry={(protocol) => void retry(protocol)}
              />
            ),
          }}
        />
      </div>
      <ExplorerArrivalStrip
        sound={prefs.discoverySound}
        rows={rows}
        view={prefs.current}
      />
      {prefs.current.layout === "map" ? (
        <ExplorerMap
          key={JSON.stringify(prefs.current)}
          rows={rows}
          view={prefs.current}
          pending={pending > 0 || (prefs.current.onlyMine && holdings.loading)}
          failed={!count && venues.some((venue) => !!venue.message)}
          retry={() => {
            for (const venue of venues.filter((venue) => venue.message))
              void retry(venue.protocol)
          }}
        />
      ) : (
        <ExplorerTable
          lastVisit={lastVisit}
          catalogVersion={catalogs
            .map((catalog) => `${catalog.protocol}:${catalog.rows.length}`)
            .join("|")}
          rows={rows}
          view={prefs.current}
          changeView={(current) =>
            change({
              ...prefs,
              current,
              views: prefs.views.map((view) =>
                view.id === prefs.activeView ? { ...view, view: current } : view
              ),
            })
          }
          pending={
            pending > 0 ||
            (prefs.current.onlyMine && holdings.loading) ||
            (!count && retrying.size > 0)
          }
          failed={!count && venues.some((venue) => !!venue.message)}
          retry={() => {
            for (const venue of venues.filter((venue) => venue.message))
              void retry(venue.protocol)
          }}
          folders={folders}
        />
      )}
    </TableSurface>
  )
}
