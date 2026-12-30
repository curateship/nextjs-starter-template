import * as React from "react"
import { ChevronDownIcon, ChartNoAxesCombinedIcon } from "lucide-react"

import {
  DashboardToolbar,
  DashboardToolbarTitle,
  DashboardToolbarControls,
  DashboardToolbarSearch,
} from "@/components/shared/dashboard-toolbar"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import type {
  ExplorerOpening,
  ExplorerVenue,
} from "@/lib/api/trade/market-explorer"
import {
  clearExplorerFilters,
  type ExplorerPrefs,
  type ExplorerView,
} from "@/lib/trade/market-explorer"

import { Amount, Choice } from "./explorer-fields"
import { ExplorerViewMenu, type ExplorerStatusShown } from "./explorer-view-menu"

/** The amounts "24h volume at least" offers by name. */
const VOLUME_PRESETS = [0, 1e6, 1e7, 1e8]

export function ExplorerControls({
  prefs,
  change,
  setSearch,
  opening,
  venues,
  summary,
  folderNames = [],
  status,
}: {
  status?: ExplorerStatusShown
  folderNames?: string[]
  summary?: React.ReactNode
  prefs: ExplorerPrefs
  change: (prefs: ExplorerPrefs) => void
  setSearch: (search: string) => void
  opening: ExplorerOpening
  venues: readonly ExplorerVenue[]
}) {
  // Custom was picked while Filters is open, so $0 or $1m can still be typed.
  const [customVolume, setCustomVolume] = React.useState(false)
  const view = prefs.current
  const customVolumeShown =
    customVolume || !VOLUME_PRESETS.includes(view.minimumVolume)
  const selectedExchanges = opening.availableVenues.filter((venue) =>
    view.exchanges.includes(venue.protocol)
  ).length
  const update = (patch: Partial<ExplorerView>) => {
    const next = { ...view, ...patch }
    change({
      ...prefs,
      current: next,
      views: prefs.views.map((one) =>
        one.id === prefs.activeView ? { ...one, view: next } : one
      ),
    })
  }
  const categories = [
    ...new Set(
      venues.flatMap(
        (venue) => venue.catalog?.rows.map((row) => row.category) ?? []
      )
    ),
  ].sort()
  // Lighter files every market as "other", so ticking any other kind hides
  // them all. Said here, or they would go missing with no reason given.
  const withoutKinds =
    view.categories.length > 0 && !view.categories.includes("other")
      ? venues.filter(
          (venue) =>
            view.exchanges.includes(venue.protocol) &&
            venue.catalog?.picker.marketKinds === false
        )
      : []
  return (
    <>
      <DashboardToolbar>
        <DashboardToolbarTitle>
          <span className="flex size-7 shrink-0 items-center justify-center sm:size-8 [&_svg]:size-4">
            <ChartNoAxesCombinedIcon aria-hidden="true" />
          </span>
          <h1 className="text-sm font-medium sm:text-base">Markets</h1>
          {summary}
        </DashboardToolbarTitle>
        <DashboardToolbarControls>
          <DashboardToolbarSearch
            aria-label="Search markets"
            placeholder="Search markets"
            value={view.search}
            maxLength={120}
            onChange={(event) => setSearch(event.target.value)}
          />
          <Popover
            onOpenChange={(open) => {
              if (open) setCustomVolume(false)
            }}
          >
            <PopoverTrigger asChild>
              <Button variant="outline">
                Filters{" "}
                <ChevronDownIcon
                  aria-hidden="true"
                  className="text-muted-foreground"
                />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80">
              <ScrollArea viewportClassName="max-h-[65vh]">
                <div className="grid gap-4 p-1">
                  <Label>Exchanges · {selectedExchanges}</Label>
                  <div className="grid gap-2">
                    {opening.availableVenues.map((venue) => (
                      <label
                        key={venue.protocol}
                        className="flex items-center gap-2 text-sm"
                      >
                        <Checkbox
                          checked={view.exchanges.includes(venue.protocol)}
                          onCheckedChange={(checked) => {
                            const current = view.exchanges
                            update({
                              exchanges: checked
                                ? [...new Set([...current, venue.protocol])]
                                : current.filter((id) => id !== venue.protocol),
                            })
                          }}
                        />
                        {venue.protocolLabel}
                      </label>
                    ))}
                  </div>

                  <div className="grid gap-2">
                    <Label>Kind of market</Label>
                    {categories.map((category) => (
                      <label
                        key={category}
                        className="flex items-center gap-2 text-sm"
                      >
                        <Checkbox
                          checked={view.categories.includes(category)}
                          onCheckedChange={(checked) =>
                            update({
                              categories: checked
                                ? [...view.categories, category]
                                : view.categories.filter(
                                    (one) => one !== category
                                  ),
                            })
                          }
                        />
                        {category}
                      </label>
                    ))}
                    {withoutKinds.map((venue) => (
                      <p
                        key={venue.protocol}
                        className="text-sm text-muted-foreground"
                      >
                        {venue.protocolLabel} gives no kind for its markets.
                        Tick other to see them.
                      </p>
                    ))}
                  </div>
                  <Choice
                    label="24h volume at least"
                    value={
                      customVolumeShown ? "custom" : String(view.minimumVolume)
                    }
                    options={[
                      ["0", "Any"],
                      ["1000000", "$1m"],
                      ["10000000", "$10m"],
                      ["100000000", "$100m"],
                      ["custom", "Custom"],
                    ]}
                    onChange={(value) => {
                      setCustomVolume(value === "custom")
                      if (value !== "custom")
                        update({ minimumVolume: Number(value) })
                    }}
                  />
                  {customVolumeShown && (
                    <Amount
                      label="Minimum 24h volume in dollars"
                      value={view.minimumVolume}
                      onChange={(minimumVolume) => {
                        // Typing can pass through a preset on its way.
                        setCustomVolume(true)
                        update({ minimumVolume })
                      }}
                    />
                  )}
                  <Choice
                    label="24h move direction"
                    value={view.moveDirection}
                    options={[
                      ["either", "Either"],
                      ["up", "Up"],
                      ["down", "Down"],
                    ]}
                    onChange={(moveDirection) =>
                      update({
                        moveDirection:
                          moveDirection as ExplorerView["moveDirection"],
                      })
                    }
                  />
                  <Amount
                    label="24h move at least %"
                    value={view.minimumMove}
                    onChange={(minimumMove) => update({ minimumMove })}
                  />
                  <Amount
                    label="Pace at least N×"
                    value={view.minimumPace}
                    onChange={(minimumPace) => update({ minimumPace })}
                  />
                  <Choice
                    label="Daily funding on $1,000"
                    value={view.dailyFunding}
                    options={[
                      ["any", "Any"],
                      ["longEarns", "Long earns"],
                      ["shortEarns", "Short earns"],
                      ["longCostsUnder", "Long costs under"],
                      ["shortCostsUnder", "Short costs under"],
                    ]}
                    onChange={(dailyFunding) =>
                      update({
                        dailyFunding:
                          dailyFunding as ExplorerView["dailyFunding"],
                      })
                    }
                  />
                  {view.dailyFunding.endsWith("CostsUnder") && (
                    <Amount
                      label="Costs under $ per day"
                      zeroIsAny={false}
                      value={view.maximumDailyCost}
                      onChange={(maximumDailyCost) =>
                        update({ maximumDailyCost })
                      }
                    />
                  )}
                  <Choice
                    label="In folder"
                    value={view.folder ? `folder:${view.folder}` : "__all"}
                    options={[
                      ["__all", "Any folder"],
                      ...folderNames.map(
                        (name) => [`folder:${name}`, name] as const
                      ),
                    ]}
                    onChange={(folder) =>
                      update({
                        folder: folder === "__all" ? "" : folder.slice(7),
                      })
                    }
                  />
                  {(
                    [
                      ["onlyMine", "Only mine"],
                      ["recentListings", "Listed in the last 7 days"],
                      ["hideQuiet", "Hide quiet markets"],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 text-sm"
                    >
                      <Checkbox
                        checked={view[key]}
                        onCheckedChange={(checked) =>
                          update({ [key]: checked === true })
                        }
                      />
                      {label}
                    </label>
                  ))}
                  <Choice
                    label="Funding"
                    value={view.funding}
                    options={[
                      ["any", "Any"],
                      ["paying", "Paying longs"],
                      ["costing", "Costing longs"],
                      ["cheap", "Paying or near zero"],
                    ]}
                    onChange={(funding) =>
                      update({ funding: funding as ExplorerView["funding"] })
                    }
                  />
                  <Amount
                    label="Max leverage at least"
                    value={view.minimumLeverage}
                    onChange={(minimumLeverage) => update({ minimumLeverage })}
                  />
                  <Choice
                    label="Trading available"
                    value={view.tradeable}
                    options={[
                      ["any", "Any"],
                      ["yes", "Tradeable only"],
                      ["no", "Test only"],
                    ]}
                    onChange={(tradeable) =>
                      update({
                        tradeable: tradeable as ExplorerView["tradeable"],
                      })
                    }
                  />
                  <Button
                    variant="outline"
                    onClick={() => {
                      setCustomVolume(false)
                      update(clearExplorerFilters(view))
                    }}
                  >
                    Clear filters
                  </Button>
                </div>
              </ScrollArea>
            </PopoverContent>
          </Popover>
          <ExplorerViewMenu
            prefs={prefs}
            change={change}
            venues={venues}
            status={status}
          />
        </DashboardToolbarControls>
      </DashboardToolbar>
    </>
  )
}
