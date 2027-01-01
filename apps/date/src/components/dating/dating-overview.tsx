import * as React from "react"
import { ClockIcon, Loader2Icon } from "lucide-react"

import { EmptyRow } from "@/components/shared/feed-card"
import type { RecordAction } from "@/components/shared/record-footer"
import { DashboardOverview, NeedsYouCard } from "@/components/shared/three-panel/overview"
import { useRowActions } from "@/components/shared/three-panel/row-actions"
import { QuestionView } from "@/components/shared/dropdown-view"
import { Button } from "@/components/ui/button"
import { Meter } from "@/components/ui/meter"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { readCardInFront, readMatchesNow, type DatingDashboard } from "@/lib/api/dating/dashboard"
import { DATING_WIDGET_OFFER, type DatingWidgetId } from "@/lib/dating/dating-page"
import { CHAT_END_WORDS, ENDS_NEEDS_CHATS, HOUR_NEEDS_LIKES, listedEnds, MOVES_NEEDED, perHundredLikes, suggestionWords } from "@/lib/dating/insights"
import { needsYouCount, shownLeads, type LeadListItem } from "@/lib/dating/leads"
import { BAND_NEEDS_LIKES, appName, OPENER_STYLE_WORDS, type AnyApp, type DatingApp } from "@/lib/dating/options"
import { hourWords } from "@/lib/dating/phone-clock"
import { formatRecentDay } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { cn } from "@/lib/utils"

import { AppPicker } from "./apps"
import { phoneOf } from "./phone-apps"
import { LIKE_AT_ROW, SWIPING_HOURS_ROW } from "./app-rules"
import { useDating } from "./use-dating"
import { dollars, phoneReadWords } from "./words"

/**
 * The Dating dashboard's Overview: its widgets in the shell's two rows,
 * straight on the dashboard beside the left panel, and set in the left ⋮'s
 * Widgets tab. The figures are the dashboard's own, read again with it, and
 * count every app together (Tyler, 23 Dec 2026: "All apps together"). Needs you
 * opens the tab it counts.
 */
export function DatingOverview({ layout, onChange, onNeedsYou }: { layout: WidgetLayout; onChange: (layout: WidgetLayout) => void; onNeedsYou: () => void }) {
  const { data, openAppSettings } = useDating()
  const changeHours = (app?: DatingApp) => openAppSettings(app, SWIPING_HOURS_ROW)
  const draw = (children: React.ReactNode) => (
    <ScrollArea className="min-h-0 flex-1" viewportClassName="h-full">
      <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-3 p-3">{children}</div>
    </ScrollArea>
  )
  return (
    <DashboardOverview<DatingWidgetId, DatingDashboard>
      offer={DATING_WIDGET_OFFER}
      layout={layout}
      onChange={onChange}
      // Read with the dashboard, so there is nothing of its own to wait for or to fail.
      read={{ data, error: null, retry: () => {} }}
      draw={{
        "needs-you": () => <NeedsYouCard waiting={needsYouCount(data.leads)} oldest={oldestWait(data.leads)} onOpen={onNeedsYou} />,
        today: () => draw(<Today data={data} />),
        spend: () => draw(<Spend data={data} />),
        week: () => draw(<Week data={data} />),
        openers: () => draw(<Openers data={data} />),
        working: () => draw(<Working data={data} onChangeLikeLine={(app) => openAppSettings(app, LIKE_AT_ROW)} />),
        ends: () => draw(<Ends data={data} />),
        passes: () => draw(<Passes data={data} />),
        hours: () => draw(<Hours data={data} onChangeHours={() => changeHours()} />),
        moves: () => draw(<AfterMove data={data} />),
        compare: () => draw(<Compare data={data} onChangeHours={changeHours} />),
      }}
    />
  )
}

/** When the longest wait started. A Second Look card waits for nobody, so it never counts as one. */
function oldestWait(leads: LeadListItem[]): Date | null {
  const since = shownLeads(leads, { group: "waiting" }).flatMap((lead) => (lead.waiting !== "second-look" && lead.waitingSince ? [new Date(lead.waitingSince).getTime()] : []))
  return since.length ? new Date(Math.min(...since)) : null
}

/** The day's swipes against the apps' limits added up, its counts, and the two reads a phone does on request. */
function Today({ data }: { data: DatingDashboard }) {
  if (!data.apps.length) return <EmptyRow>Shows once you add an app.</EmptyRow>
  const today = data.tally[0]
  const swipes = data.apps.reduce((sum, app) => sum + app.hour.swipesToday, 0)
  const limit = data.apps.reduce((sum, app) => sum + app.rules.swipesPerDay, 0)
  return (
    <>
      <Meter size="sm" value={swipes} max={limit} label="Swipes today" valueText={`${swipes} of ${limit} swipes`} />
      <Facts
        rows={[
          ["Swipes", `${swipes} of ${limit}`],
          ["Likes", today?.likes ?? 0],
          ["Matches", today?.matches ?? 0],
          ["Messages sent", today?.messages ?? 0],
          ["Dates suggested", today?.datesProposed ?? 0],
        ]}
      />
      <div className="flex flex-wrap gap-2">
        <ReadButton data={data} label="Profiles" hint="Read the profile on the phone's screen now, without swiping" work="read-card" read={readCardInFront} />
        <ReadButton data={data} label="Chats" hint="Read the app's chat list on the phone now" work="read-matches" read={readMatchesNow} />
      </div>
      <div className="grid gap-1 text-xs text-muted-foreground empty:hidden" aria-live="polite">
        {data.reads.map((read) =>
          read.kind === "read-card" || read.kind === "read-matches" ? (
            <p key={`${read.kind}:${read.app}`} className="flex items-center gap-1.5">
              {read.running ? <Loader2Icon className="size-3 shrink-0 animate-spin" /> : <ClockIcon className="size-3 shrink-0" />}
              {read.kind === "read-card" ? "Profiles" : "Chats"} on {appName(read.app)}: {phoneReadWords(read).toLowerCase()}
            </p>
          ) : null
        )}
      </div>
    </>
  )
}

/** The month's AI spend on every app against the one cap, where it is heading from the 5th on, and what each app's part of it was. */
function Spend({ data }: { data: DatingDashboard }) {
  const { dollars: spent, capDollars, byApp } = data.spend
  // A chat app's part is said once one is set up: the leads who moved there cost AI too.
  const everyApp = [...data.apps, ...data.chatApps]
  const spentOn = (app: AnyApp) => byApp.find((part) => part.app === app)?.dollars ?? 0
  return (
    <>
      {/* The month's spend against its cap, drawn as Today draws its swipes. */}
      <Meter size="sm" value={spent} max={capDollars} label="AI spend this month" valueText={`${dollars(spent)} of $${capDollars}`} />
      <Facts
        rows={[
          ["Spent this month", `${dollars(spent)} of $${capDollars}`],
          ["Cost per match", data.matchCost.perMatch === null ? "-" : dollars(data.matchCost.perMatch)],
          ["Cost per date", data.matchCost.perDate === null ? "-" : dollars(data.matchCost.perDate)],
        ]}
      />
      {data.spend.pace ? <p className="text-sm">{data.spend.pace}</p> : null}
      {everyApp.length > 1 ? <p className="text-xs text-muted-foreground">{everyApp.map(({ app }) => `${appName(app)} ${dollars(spentOn(app))}`).join(", ")}</p> : null}
    </>
  )
}

/** The look both of Overview's tables have: the widget's own padding at the sides, and close rows. */
const widgetTable =
  "tabular-nums [&_td:first-child]:pl-0 [&_td:last-child]:pr-0 [&_th:first-child]:pl-0 [&_th:last-child]:pr-0 [&_tbody_tr:first-child:not([data-slot=table-group-row])_td]:pt-2 [&_tbody_tr:last-child:not([data-slot=table-group-row])_td]:pb-0"

/** A table in a widget: its first column names the row, and the rest are figures. A long heading wraps in its column. */
function FiguresTable({ first, columns, rows }: { /** The first column's heading, or what it is for a screen reader. */ first: React.ReactNode; columns: { key: string; label: string }[]; rows: { key: string; label: string; cells: (string | number | null)[] }[] }) {
  return (
    <Table className={widgetTable}>
      <TableHeader className="[&_tr]:bg-transparent">
        <TableRow>
          <TableHead className="h-auto px-1.5 pb-2 align-bottom text-xs">{first}</TableHead>
          {columns.map((column) => (
            <TableHead key={column.key} className="h-auto px-1.5 pb-2 text-right align-bottom text-xs whitespace-normal">
              {column.label}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.key}>
            <TableCell className="px-1.5 py-1 text-muted-foreground whitespace-normal">{row.label}</TableCell>
            {row.cells.map((cell, index) => (
              <TableCell key={columns[index].key} className={cn("px-1.5 py-1 text-right whitespace-normal", cell === null && "text-muted-foreground")}>
                {cell ?? "Not enough yet"}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function Week({ data }: { data: DatingDashboard }) {
  return (
    <FiguresTable
      first="Day"
      columns={[
        { key: "swipes", label: "Swipes" },
        { key: "likes", label: "Likes" },
        { key: "matches", label: "Matches" },
      ]}
      rows={data.tally.map((day, index) => ({ key: day.day, label: dayName(day.day, index), cells: [day.swipes, day.likes, day.matches] }))}
    />
  )
}

function Openers({ data }: { data: DatingDashboard }) {
  return (
    <>
      {data.openers.length ? (
        <Facts rows={data.openers.map((row) => [OPENER_STYLE_WORDS[row.style], `${row.replied} of ${row.sent} replied`])} />
      ) : (
        <EmptyRow>No first messages sent yet.</EmptyRow>
      )}
      {data.openerLean ? <p className="text-sm">The AI now leans to: {OPENER_STYLE_WORDS[data.openerLean]}.</p> : null}
    </>
  )
}

/** Liked cards by score, down to the dates that went well, and a like line worth raising (parts 1 and 30 of "features/10"). Nothing changes by itself. */
function Working({ data, onChangeLikeLine }: { data: DatingDashboard; onChangeLikeLine: (app: DatingApp) => void }) {
  return (
    <>
      {data.bands.length ? (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-2.5 text-sm tabular-nums">
          {data.bands.map((band) => (
            <li key={band.from} className="grid gap-0.5">
              <span className="font-medium">
                {band.from} to {band.to}
              </span>
              <span className="text-muted-foreground">
                {band.likes < BAND_NEEDS_LIKES
                  ? `${band.likes} ${plural(band.likes, "like")}, not enough yet`
                  : `${band.matches} of ${band.likes} ${plural(band.likes, "like")} matched, ${band.replied} replied, ${band.datesWell} ${plural(band.datesWell, "date")} went well`}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyRow>No liked cards with a score yet.</EmptyRow>
      )}
      {data.likeLines.map((hint) => (
        <Hint key={hint.app} words={hint.words} button="Change like line" onClick={() => onChangeLikeLine(hint.app)} />
      ))}
    </>
  )
}

/** A row for each number, null while there is too little behind it. */
const COMPARED: Array<{ label: string; value: (row: DatingDashboard["compare"]["rows"][number]) => string | number | null }> = [
  { label: "Likes", value: (row) => row.likes },
  { label: "Matches out of 100 likes", value: (row) => row.perHundred },
  { label: "Replied", value: (row) => row.replied },
  { label: "Dates", value: (row) => row.dates },
  { label: "Cost of a match", value: (row) => (row.perMatch === null ? null : dollars(row.perMatch)) },
]

/**
 * Compare apps (parts 23 and 24 of "facebook/01"): each app's month in a
 * column of its own, side by side, and the suggestion to move swiping hours when one app clearly does
 * better. Change hours opens that app's Rules; nothing changes by itself.
 */
function Compare({ data, onChangeHours }: { data: DatingDashboard; onChangeHours: (app: DatingApp) => void }) {
  const { rows, moveHours } = data.compare
  if (rows.length < 2) return <EmptyRow>Shows once you have two apps.</EmptyRow>
  return (
    <>
      <FiguresTable
        first={<span className="sr-only">This month</span>}
        columns={rows.map((row) => ({ key: row.app, label: appName(row.app) }))}
        rows={COMPARED.map(({ label, value }) => ({ key: label, label, cells: rows.map(value) }))}
      />
      {moveHours ? <Hint words={moveHours.words} button="Change hours" onClick={() => onChangeHours(moveHours.to)} /> : null}
    </>
  )
}

/** Where chats end (part 27 of "features/10"): every ended chat under what came last in it, then what the date suggestions got by how far in they came. */
function Ends({ data }: { data: DatingDashboard }) {
  const { total, ends, suggestions } = data.chatEnds
  if (total < ENDS_NEEDS_CHATS) return <p className="text-sm text-muted-foreground">{total} {plural(total, "chat")} ended, not enough yet.</p>
  return (
    <>
      <Facts rows={[...listedEnds(ends).map(({ end, count }): [string, number] => [CHAT_END_WORDS[end], count]), ["Ended chats", total]]} />
      {suggestions.length ? (
        <ul className="grid gap-1 text-sm">
          {suggestions.map((step) => (
            <li key={step.from}>{suggestionWords(step)}</li>
          ))}
        </ul>
      ) : null}
    </>
  )
}

/** Why cards get passed (part 28 of "features/10"): this month's passes, each under one reason. */
function Passes({ data }: { data: DatingDashboard }) {
  const { total, reasons } = data.passReasons
  return (
    <>
      {total ? <Facts rows={[...reasons.map(({ words, count }): [string, number] => [words, count]), ["Passed this month", total]]} /> : <EmptyRow>Nothing passed this month yet.</EmptyRow>}
    </>
  )
}

/** Best hours to swipe (part 29 of "features/10"): what the likes of each hour of the day came to, on the phone's clock. */
function Hours({ data, onChangeHours }: { data: DatingDashboard; onChangeHours: () => void }) {
  return (
    <>
      {data.hours.length ? (
        <>
          <Facts rows={data.hours.map(({ hour, likes, matches }) => [hourWords(hour), likes < HOUR_NEEDS_LIKES ? `${likes} ${plural(likes, "like")}, not enough yet` : `${perHundredLikes(likes, matches)} per 100 likes`])} />
          <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={onChangeHours}>
            Change hours
          </Button>
        </>
      ) : (
        <EmptyRow>No likes given yet.</EmptyRow>
      )}
    </>
  )
}

/** After the move (part 57 of "features/12"): for each chat app, how many leads moved there, how many wrote there, and how many had or have a date. */
function AfterMove({ data }: { data: DatingDashboard }) {
  const { afterMove } = data
  return (
    <>
      {afterMove.length ? (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-2.5 text-sm tabular-nums">
          {afterMove.map(({ app, moved, answered, dates }) => (
            <li key={app} className="grid gap-0.5">
              <span className="font-medium">{appName(app)}</span>
              <span className="text-muted-foreground">
                {moved < MOVES_NEEDED ? `${moved} moved, not enough yet` : `${moved} moved, ${answered} answered there, ${dates} ${plural(dates, "date")}`}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyRow>Nobody moved to a chat app yet.</EmptyRow>
      )}
    </>
  )
}

/** A suggestion, and the button that opens where it is changed. */
function Hint({ words, button, onClick }: { words: string; button: string; onClick: () => void }) {
  return (
    <div className="grid gap-2">
      <p className="text-sm">{words}</p>
      <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={onClick}>
        {button}
      </Button>
    </div>
  )
}

function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 text-sm">
      {rows.map(([label, value]) => (
        <React.Fragment key={label}>
          {/* Wraps: a dealbreaker is as long as the member typed it. */}
          <dt className="min-w-0 break-words text-muted-foreground">{label}</dt>
          <dd className="text-right tabular-nums">{value}</dd>
        </React.Fragment>
      ))}
    </dl>
  )
}

function dayName(day: string, index: number): string {
  if (index === 0) return "Today"
  if (index === 1) return "Yesterday"
  // Noon here, so the day is the same one in every time zone.
  return formatRecentDay(new Date(`${day}T12:00:00`))
}

/** One of Today's two reads. With two apps set up, it asks which, and an app with no phone says so and opens where one is paired. */
function ReadButton({ data, label, hint, work, read }: { data: DatingDashboard; label: string; hint: string; work: "read-card" | "read-matches"; read: (app: DatingApp) => Promise<unknown> }) {
  const { busy, act, openPhones } = useDating()
  const { start, asked } = useRowActions()
  const ask = (app: DatingApp): RecordAction => ({
    tick: "read",
    label,
    icon: ClockIcon,
    ...(data.apps.some((each) => each.app === app && phoneOf(data, each))
      ? { act: () => void act(work, () => read(app)) }
      : {
          view: ({ onLeave, onClose }) => (
            <QuestionView
              title="Pair a phone first"
              description={`Date reads ${appName(app)} on a phone you pair with it.`}
              confirmLabel="Pair a phone"
              destructive={false}
              onLeave={onLeave}
              onConfirm={() => {
                onClose()
                openPhones()
              }}
            />
          ),
        }),
  })
  return (
    <Tooltip>
      <AppPicker label={`${label}, on which app`} data={data} apps={data.apps} onPick={(app) => start(ask(app))}>
        {(onClick) => (
          <TooltipTrigger asChild>
            <Button type="button" variant="outline" size="sm" disabled={busy === work} onClick={onClick}>
              {busy === work ? <Loader2Icon className="animate-spin" /> : null}
              {label}
            </Button>
          </TooltipTrigger>
        )}
      </AppPicker>
      <TooltipContent>{hint}</TooltipContent>
      {asked}
    </Tooltip>
  )
}
