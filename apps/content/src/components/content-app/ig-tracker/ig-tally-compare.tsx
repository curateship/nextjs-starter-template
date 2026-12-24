import { UserRoundIcon } from "lucide-react"
import * as React from "react"

import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { HeaderChoice, ListHeader } from "@/components/content-app/list-header"
import { ChannelAvatar } from "@/components/content-app/channel-tracker/tally-parts"
import { BackToList } from "@/components/content-app/channel-tracker/tally-screen"
import { DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { ViewMenu } from "@/components/shared/view-menu"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { getIgTrackerErrorMessage, loadIgTallyView } from "@/lib/api/content-app/ig-tracker"
import { tallyProject } from "@/lib/content-app/channel-tracker/project-sums"
import { TALLY_WINDOW_LABELS, TALLY_WINDOWS, videosInWindow } from "@/lib/content-app/channel-tracker/tally"
import type { ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import {
  accountEngagement,
  daysAgoText,
  engagementPer100,
  followerChange,
  igKindTotals,
  partnerships,
  postingGaps,
  postsAWeek,
  signedCount,
  type IgTallyView,
} from "@/lib/content-app/ig-tracker/ig-tally"
import { formatDateTime } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"
import { formatCount } from "@/lib/viral/creators"

/**
 * Compare accounts: two to four saved IG tallies side by side, one column
 * each, ticked on the saved list with Select, as YT Channel Tracker's Compare
 * is. The time dropdown narrows every column alike. An account's name opens
 * it on the right.
 */
export function IgTallyCompare({ ids, search, frame }: { ids: string[]; search: ToolSearch; frame: CrmFrame }) {
  const read = useLoad(() => Promise.all(ids.map((id) => loadIgTallyView(id))), getIgTrackerErrorMessage, { keys: [ids.join(",")] })
  const setListSearch = useListSearchNavigate()
  const tallies = read.data
  const since = search.since ?? null
  const openTally = tallies?.find((tally) => tally.id === search.open) ?? null

  const firstId = tallies?.[0]?.id
  const openInList = Boolean(search.open && ids.includes(search.open))
  React.useEffect(() => {
    if (firstId && !openInList) setListSearch({ open: firstId })
  }, [firstId, openInList, setListSearch])

  // Back to the project when every account compared is filed under it, else to the Projects table.
  const shared = tallies ? [...new Map(tallies.map((tally) => tallyProject(tally)).map((project) => [project.id, project])).values()] : []
  const sharedProject = shared.length === 1 ? shared[0] : undefined

  return frame({
    ids: tallies ? tallies.map((tally) => tally.id) : [],
    middle: (
      <>
        <ListHeader
          tabs={<BackToList search={search} title={`Compare ${ids.length} accounts`} project={sharedProject} />}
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
          end={<PanelReopenButton side="right" label="Show the account" />}
          search={null}
          massSelect={null}
          menuLabel="More for this comparison"
        />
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
      label: "Account",
      showLabel: "Show the account",
      content: openTally ? <CompareAccount key={openTally.id} tally={openTally} /> : <EmptyRecord title="Account" icon={null} line="" loading hideLabel="Hide the account" />,
    },
  })
}

function CompareTable({ tallies, since, openId, onOpen }: { tallies: IgTallyView[]; since: (typeof TALLY_WINDOWS)[number] | null; openId: string | undefined; onOpen: (id: string) => void }) {
  const columns = tallies.map((tally) => {
    const posts = videosInWindow(tally.posts, since)
    return { tally, posts, totals: igKindTotals(posts), change: followerChange(tally.runs), gaps: postingGaps(posts), found: partnerships(posts) }
  })
  type Column = (typeof columns)[number]
  // Compared tallies are all one tracker's, so the first says which network's words to use.
  const tiktok = tallies[0]?.network === "tiktok"
  const one = tiktok ? "Video" : "Reel"
  const rows: { label: string; value: (column: Column) => string }[] = [
    { label: "Followers", value: ({ tally }) => formatCount(tally.followers) },
    { label: "Followers this week", value: ({ change }) => (change ? signedCount(change.change) : "-") },
    { label: "Engagement", value: ({ tally, posts }) => engagementPer100(accountEngagement(posts, { network: tally.network, followers: tally.followers })) },
    { label: `${one}s`, value: ({ totals }) => totals.reel.posts.toLocaleString("en-US") },
    ...(tiktok
      ? []
      : [
          { label: "Carousels", value: ({ totals }: Column) => totals.carousel.posts.toLocaleString("en-US") },
          { label: "Photos", value: ({ totals }: Column) => totals.photo.posts.toLocaleString("en-US") },
        ]),
    { label: `${one} views`, value: ({ totals }) => formatCount(totals.reel.plays) },
    { label: `Average ${one.toLowerCase()} views`, value: ({ totals }) => formatCount(totals.reel.posts ? Math.round(totals.reel.plays / totals.reel.posts) : null) },
    { label: `${one}s a week`, value: ({ tally }) => String(postsAWeek(tally.posts, "reel")) },
    { label: "Last posted", value: ({ gaps }) => daysAgoText(gaps.sinceLast) },
    ...(tiktok ? [] : [{ label: "Paid partnerships", value: ({ found }: Column) => found.paid.toLocaleString("en-US") }]),
  ]
  return (
    <ScrollArea className="min-h-0 flex-1">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead column="main" className="w-48" />
            {columns.map(({ tally }) => (
              <TableHead key={tally.id} column="meta" className="max-w-48">
                <button
                  type="button"
                  aria-pressed={tally.id === openId}
                  className={cn("block max-w-full truncate text-left hover:underline", focusRing, tally.id === openId && "font-medium text-foreground")}
                  onClick={() => onOpen(tally.id)}
                >
                  {tally.name}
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
      <p className="px-6 py-3 text-xs text-muted-foreground">{one}s a week counts the last 90 days, and Followers this week the runs, whatever the time dropdown says.</p>
    </ScrollArea>
  )
}

/** One compared account on the right: who it is and its newest numbers. */
function CompareAccount({ tally }: { tally: IgTallyView }) {
  const last = tally.runs[tally.runs.length - 1]
  return (
    <RecordFrame
      avatar={<ChannelAvatar url={tally.avatarUrl} className="size-6" />}
      title={tally.name}
      line={tally.isSample ? "Sample" : `@${tally.handle}`}
      hideLabel="Hide the account"
      body={
        <PanelCard icon={<UserRoundIcon />} storageId="ig-tally-compare-account" title="Account">
          <DetailRows>
            <DetailRow label="Followers" value={formatCount(tally.followers)} />
            <DetailRow label="Posts counted" value={tally.posts.length.toLocaleString("en-US")} />
            <DetailRow
              label="Engagement"
              value={engagementPer100(accountEngagement(tally.posts, { network: tally.network, followers: tally.followers }), { followers: true, network: tally.network })}
            />
            <DetailRow label="Last run" value={last ? formatDateTime(last.ranAt) : tally.reading ? "Reading now" : "Waiting to be read"} />
            <DetailRow label="Project" value={tally.projectName ?? "None"} />
          </DetailRows>
        </PanelCard>
      }
    />
  )
}
