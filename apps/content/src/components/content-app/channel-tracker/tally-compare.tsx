import * as React from "react"

import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord } from "@/components/crm/record-frame"
import { HeaderChoice, ListHeader } from "@/components/content-app/list-header"
import { dollarsText, totalDollars } from "@/components/content-app/channel-tracker/tally-parts"
import { BackToList, ChannelRecord } from "@/components/content-app/channel-tracker/tally-screen"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { ViewMenu } from "@/components/shared/view-menu"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { getTrackerErrorMessage, loadTallyView, type TallyView } from "@/lib/api/content-app/channel-tracker"
import {
  averageViews,
  kindTotals,
  lengthWords,
  moneyByVideo,
  moneyTotals,
  postingPace,
  shortsOutOf100,
  TALLY_WINDOW_LABELS,
  TALLY_WINDOWS,
  usualLength,
  videosInWindow,
} from "@/lib/content-app/channel-tracker/tally"
import { EFFORT_CHECK_LABELS, EFFORT_CHECKS, effortFacts, effortFrom } from "@/lib/content-app/channel-tracker/effort"
import { tallyProject } from "@/lib/content-app/channel-tracker/project-sums"
import type { ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import { useLoad } from "@/lib/hooks/use-load"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"
import { formatCount } from "@/lib/viral/creators"

/**
 * Compare channels (Part 24): two to four saved tallies side by side, one
 * column each, ticked on the saved list with Select. The time dropdown
 * narrows every column alike. A channel's name opens it on the right.
 */
export function TallyCompare({ ids, search, frame }: { ids: string[]; search: ToolSearch; frame: CrmFrame }) {
  const read = useLoad(() => Promise.all(ids.map((id) => loadTallyView(id))), getTrackerErrorMessage, { keys: [ids.join(",")] })
  const setListSearch = useListSearchNavigate()
  const tallies = read.data
  const since = search.since ?? null
  const openTally = tallies?.find((tally) => tally.id === search.open) ?? null

  // The right panel is never empty: the first channel opens while none of these is.
  const firstId = tallies?.[0]?.id
  const openInList = Boolean(search.open && ids.includes(search.open))
  React.useEffect(() => {
    if (firstId && !openInList) setListSearch({ open: firstId })
  }, [firstId, openInList, setListSearch])

  // Back to the project when every channel compared is filed under it, else to the Projects table.
  const projects = tallies ? [...new Map(tallies.map((tally) => tallyProject(tally)).map((project) => [project.id, project])).values()] : []
  const header = (
    <ListHeader
      tabs={<BackToList search={search} title={`Compare ${ids.length} channels`} project={projects.length === 1 ? projects[0] : undefined} />}
      choices={
        <HeaderChoice>
          <ViewMenu
            label="Which time"
            value={since ?? "all"}
            choices={[{ value: "all", label: TALLY_WINDOW_LABELS.all }, ...TALLY_WINDOWS.map((each) => ({ value: each, label: TALLY_WINDOW_LABELS[each] }))]}
            onValueChange={(next) => setListSearch({ since: next === "all" ? undefined : next })}
          />
        </HeaderChoice>
      }
      end={<PanelReopenButton side="right" label="Show the channel" />}
      search={null}
      massSelect={null}
      menuLabel="More for this comparison"
    />
  )

  return frame({
    ids: tallies ? tallies.map((tally) => tally.id) : [],
    middle: (
      <>
        {header}
        {read.error ? (
          <ErrorRow message={read.error} onRetry={read.retry} className="p-4" />
        ) : !tallies ? (
          <LoadingRow label="Reading the tallies" />
        ) : (
          <CompareTable tallies={tallies} since={since} openId={search.open} onOpen={(id) => setListSearch({ open: id })} />
        )}
      </>
    ),
    right: {
      label: "Channel",
      showLabel: "Show the channel",
      content: openTally ? <ChannelRecord key={openTally.id} tally={openTally} /> : <EmptyRecord title="Channel" icon={null} line="" loading hideLabel="Hide the channel" />,
    },
  })
}

function CompareTable({ tallies, since, openId, onOpen }: { tallies: TallyView[]; since: (typeof TALLY_WINDOWS)[number] | null; openId: string | undefined; onOpen: (id: string) => void }) {
  const columns = tallies.map((tally) => {
    const videos = videosInWindow(tally.videos, since)
    const totals = kindTotals(videos)
    const pace = postingPace(tally.videos)
    const dollars = moneyTotals(videos, moneyByVideo(tally.videos, tally.money), tally.money)
    const longLength = usualLength(videos, "long")
    // Its Effort in the time picked, against the saved list (Tyler, 7 Dec 2026, picking "Effort in Compare"); none for the sample.
    const effort = tally.isSample ? null : effortFrom(effortFacts(videos), tally.effortList)
    return { tally, totals, pace, dollars, longLength, effort, share: shortsOutOf100(totals) }
  })
  type Column = (typeof columns)[number]
  const rows: { label: string; value: (column: Column) => string }[] = [
    { label: "Subscribers", value: ({ tally }) => formatCount(tally.subscribers) },
    { label: "Long videos", value: ({ totals }) => totals.long.videos.toLocaleString("en-US") },
    { label: "Shorts", value: ({ totals }) => totals.short.videos.toLocaleString("en-US") },
    { label: "Live streams", value: ({ totals }) => totals.stream.videos.toLocaleString("en-US") },
    { label: "Long views", value: ({ totals }) => formatCount(totals.long.views) },
    { label: "Shorts views", value: ({ totals }) => formatCount(totals.short.views) },
    { label: "Average long views", value: ({ totals }) => formatCount(averageViews(totals.long)) },
    { label: "Average Shorts views", value: ({ totals }) => formatCount(averageViews(totals.short)) },
    { label: "Shorts' views out of 100", value: ({ share }) => (share === null ? "-" : String(share)) },
    { label: "Long videos usually run", value: ({ longLength }) => (longLength === null ? "-" : lengthWords(longLength)) },
    { label: "Long videos a week", value: ({ pace }) => String(pace.long) },
    { label: "Shorts a week", value: ({ pace }) => String(pace.short) },
    { label: "Earned", value: ({ dollars }) => dollarsText(totalDollars(dollars)) },
    { label: "Effort", value: ({ effort }) => (effort ? String(effort.effort) : "-") },
    ...EFFORT_CHECKS.map((check) => ({
      label: `Effort: ${EFFORT_CHECK_LABELS[check]}`,
      value: ({ effort }: Column) => (effort ? String(effort.checks[check]) : "-"),
    })),
  ]
  return (
    <ScrollArea className="min-h-0 flex-1">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead column="main" className="w-48" />
            {columns.map(({ tally }) => (
              <TableHead key={tally.id} column="meta" className="max-w-48">
                {/* The channel's name opens it on the right; the one open reads in full weight. */}
                <button
                  type="button"
                  aria-pressed={tally.id === openId}
                  className={cn("block max-w-full truncate text-left hover:underline", focusRing, tally.id === openId && "font-medium text-foreground")}
                  onClick={() => onOpen(tally.id)}
                >
                  {tally.title}
                </button>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.label}>
              <TableCell column="main">{row.label}</TableCell>
              {columns.map((column) => (
                <TableCell key={column.tally.id} column="mutedMeta" className="tabular-nums">
                  {row.value(column)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="px-6 py-3 text-xs text-muted-foreground">
        The weekly pace counts the last 90 days, whatever the time dropdown says. Money uses each tally's own CPMs. Effort counts long videos alone, each check
        ranked against the channels on the list: the most on the list is a 10.
      </p>
    </ScrollArea>
  )
}
