import { Fragment } from "react"
import type * as React from "react"
import { ClockIcon, Loader2Icon } from "lucide-react"

import { WidgetCard } from "@/components/shared/widgets/widget-card"
import { WidgetGrid } from "@/components/shared/widgets/widget-grid"
import { WidgetMenu } from "@/components/shared/widgets/widget-menus"
import { Button } from "@/components/ui/button"
import { Meter } from "@/components/ui/meter"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import { DATING_WIDGET_OFFER, findDatingWidget, type DatingWidgetId } from "@/lib/dating/dating-page"
import { CHAT_END_WORDS, ENDS_NEEDS_CHATS, HOUR_NEEDS_LIKES, listedEnds, MOVES_NEEDED, perHundredLikes, suggestionWords } from "@/lib/dating/insights"
import { BAND_NEEDS_LIKES, appName, OPENER_STYLE_WORDS, type AnyApp, type DatingApp } from "@/lib/dating/options"
import { hourWords } from "@/lib/dating/phone-clock"
import { cn } from "@/lib/utils"

import { AppPicker } from "./apps"
import { dollars, phoneReadWords } from "./words"

/**
 * The Dating dashboard's Overview (part 5 of task
 * "features/07-three-panel-design"): what the left panel's stats were, each
 * in the shell's widget card, in the shell's two rows straight on the
 * dashboard beside the left page. Set in the left ⋮'s Widgets tab. The
 * figures are the dashboard's own, read again with it, and count every app
 * together (Tyler, 23 Dec 2026: "All apps together").
 */
export function DatingOverview({
  data,
  layout,
  busy,
  onChange,
  onReadCard,
  onReadChats,
  onChangeRules,
}: {
  data: DatingDashboard
  layout: WidgetLayout
  busy: string | null
  onChange: (layout: WidgetLayout) => void
  onReadCard: (app: DatingApp) => void
  onReadChats: (app: DatingApp) => void
  /** Change hours and Change like line: the left ⋮ at Rules, on that app's set when one is named. */
  onChangeRules: (app?: DatingApp) => void
}) {
  return (
    <WidgetGrid
      offer={DATING_WIDGET_OFFER}
      layout={layout}
      onChange={onChange}
      drawWidget={(id) => {
        const widget = findDatingWidget(id)
        if (!widget) return null
        const Icon = widget.icon
        return (
          <WidgetCard title={widget.label} icon={<Icon />} menu={<WidgetMenu title={widget.label} />}>
            <ScrollArea className="min-h-0 flex-1" viewportClassName="h-full">
              <div className="grid content-start gap-3 p-3">
                <WidgetBody id={widget.id} data={data} busy={busy} onReadCard={onReadCard} onReadChats={onReadChats} onChangeRules={onChangeRules} />
              </div>
            </ScrollArea>
          </WidgetCard>
        )
      }}
    />
  )
}

function WidgetBody({
  id,
  data,
  busy,
  onReadCard,
  onReadChats,
  onChangeRules,
}: {
  id: DatingWidgetId
  data: DatingDashboard
  busy: string | null
  onReadCard: (app: DatingApp) => void
  onReadChats: (app: DatingApp) => void
  onChangeRules: (app?: DatingApp) => void
}) {
  if (id === "today") return <Today data={data} busy={busy} onReadCard={onReadCard} onReadChats={onReadChats} />
  if (id === "spend") return <Spend data={data} />
  if (id === "week") return <Week data={data} />
  if (id === "openers") return <Openers data={data} />
  if (id === "working") return <Working data={data} onChangeRules={onChangeRules} />
  if (id === "ends") return <Ends data={data} />
  if (id === "passes") return <Passes data={data} />
  if (id === "hours") return <Hours data={data} onChangeRules={onChangeRules} />
  if (id === "moves") return <AfterMove data={data} />
  return <Compare data={data} onChangeRules={onChangeRules} />
}

/** The day's swipes against the apps' limits added up, its counts, and the two reads a phone does on request. */
function Today({
  data,
  busy,
  onReadCard,
  onReadChats,
}: {
  data: DatingDashboard
  busy: string | null
  onReadCard: (app: DatingApp) => void
  onReadChats: (app: DatingApp) => void
}) {
  if (!data.apps.length) return <p className="text-sm text-muted-foreground">Shows once you add an app.</p>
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
        <ReadButton data={data} label="Profiles" hint="Read the profile on the phone's screen now, without swiping" busy={busy === "read-card"} onRead={onReadCard} />
        <ReadButton data={data} label="Chats" hint="Read the app's chat list on the phone now" busy={busy === "read-matches"} onRead={onReadChats} />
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
          ["Cost per match", data.matchCost.perMatch === null ? "None yet" : dollars(data.matchCost.perMatch)],
          ["Cost per date", data.matchCost.perDate === null ? "None yet" : dollars(data.matchCost.perDate)],
        ]}
      />
      {data.spend.pace ? <p className="text-sm">{data.spend.pace}</p> : null}
      {everyApp.length > 1 ? <Note>{everyApp.map(({ app }) => `${appName(app)} ${dollars(spentOn(app))}`).join(" · ")}</Note> : null}
    </>
  )
}

function Week({ data }: { data: DatingDashboard }) {
  return (
    <table className="w-full text-sm tabular-nums">
      <thead className="text-left text-xs text-muted-foreground">
        <tr>
          <th className="pb-1 font-normal">Day</th>
          <th className="pb-1 text-right font-normal">Swipes</th>
          <th className="pb-1 text-right font-normal">Likes</th>
          <th className="pb-1 text-right font-normal">Matches</th>
        </tr>
      </thead>
      <tbody>
        {data.tally.map((day, index) => (
          <tr key={day.day}>
            <td className="py-0.5 text-muted-foreground">{dayName(day.day, index)}</td>
            <td className="py-0.5 text-right">{day.swipes}</td>
            <td className="py-0.5 text-right">{day.likes}</td>
            <td className="py-0.5 text-right">{day.matches}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Openers({ data }: { data: DatingDashboard }) {
  return (
    <>
      {data.openers.length ? (
        <Facts rows={data.openers.map((row) => [OPENER_STYLE_WORDS[row.style], `${row.replied} of ${row.sent} replied`])} />
      ) : (
        <p className="text-sm text-muted-foreground">No first messages sent yet.</p>
      )}
      {data.openerLean ? <p className="text-sm">The AI now leans to: {OPENER_STYLE_WORDS[data.openerLean]}.</p> : null}
      <Note>A reply means an answer within three days. A few dozen openers are needed before this means much.</Note>
    </>
  )
}

/** Liked cards by score, down to the dates that went well, and a like line worth raising (parts 1 and 30 of "features/10"). Nothing changes by itself. */
function Working({ data, onChangeRules }: { data: DatingDashboard; onChangeRules: (app: DatingApp) => void }) {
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
                  ? `${band.likes} likes, not enough yet`
                  : `${band.matches} of ${band.likes} likes matched, ${band.replied} replied, ${band.datesWell} ${band.datesWell === 1 ? "date" : "dates"} went well`}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No liked cards with a score yet.</p>
      )}
      {data.likeLines.map((hint) => (
        <Hint key={hint.app} words={hint.words} button="Change like line" onClick={() => onChangeRules(hint.app)} />
      ))}
      <Note>Liked cards by score, in bands of 10. A band needs {BAND_NEEDS_LIKES} likes before its numbers show. Samples are not counted.</Note>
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
function Compare({ data, onChangeRules }: { data: DatingDashboard; onChangeRules: (app: DatingApp) => void }) {
  const { rows, moveHours } = data.compare
  if (rows.length < 2) return <p className="text-sm text-muted-foreground">Shows once you have two apps.</p>
  return (
    <>
      {/* The widget has its own padding, and a long app name wraps in its column. */}
      <Table className="tabular-nums [&_td:first-child]:pl-0 [&_td:last-child]:pr-0 [&_th:first-child]:pl-0 [&_th:last-child]:pr-0 [&_tbody_tr:first-child:not([data-slot=table-group-row])_td]:pt-2 [&_tbody_tr:last-child:not([data-slot=table-group-row])_td]:pb-0">
        <TableHeader className="[&_tr]:bg-transparent">
          <TableRow>
            <TableHead className="h-auto px-1.5 pb-2 align-bottom">
              <span className="sr-only">This month</span>
            </TableHead>
            {rows.map((row) => (
              <TableHead key={row.app} className="h-auto px-1.5 pb-2 text-right align-bottom text-xs whitespace-normal">
                {appName(row.app)}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {COMPARED.map(({ label, value }) => (
            <TableRow key={label}>
              <TableCell className="px-1.5 py-1 text-muted-foreground whitespace-normal">{label}</TableCell>
              {rows.map((row) => {
                const shown = value(row)
                return (
                  <TableCell key={row.app} className={cn("px-1.5 py-1 text-right whitespace-normal", shown === null && "text-muted-foreground")}>
                    {shown ?? "Not enough yet"}
                  </TableCell>
                )
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {moveHours ? <Hint words={moveHours.words} button="Change hours" onClick={() => onChangeRules(moveHours.to)} /> : null}
      <Note>Likes and matches since the 1st, and what the AI cost. Samples are not counted.</Note>
    </>
  )
}

/** Where chats end (part 27 of "features/10"): every ended chat under what came last in it, then what the date suggestions got by how far in they came. */
function Ends({ data }: { data: DatingDashboard }) {
  const { total, ends, suggestions } = data.chatEnds
  if (total < ENDS_NEEDS_CHATS) {
    return (
      <>
        <p className="text-sm text-muted-foreground">{total === 1 ? "1 chat" : `${total} chats`} ended, not enough yet.</p>
        <Note>It needs {ENDS_NEEDS_CHATS} ended chats. Samples are not counted.</Note>
      </>
    )
  }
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
      <Note>A chat with no answer counts as ended 30 days after your last message. Samples are not counted.</Note>
    </>
  )
}

/** Why cards get passed (part 28 of "features/10"): this month's passes, each under one reason. */
function Passes({ data }: { data: DatingDashboard }) {
  const { total, reasons } = data.passReasons
  return (
    <>
      {total ? <Facts rows={[...reasons.map(({ words, count }): [string, number] => [words, count]), ["Passed this month", total]]} /> : <p className="text-sm text-muted-foreground">Nothing passed this month yet.</p>}
      <Note>Each pass counts under one reason. Samples are not counted.</Note>
    </>
  )
}

/** Best hours to swipe (part 29 of "features/10"): what the likes of each hour of the day came to, on the phone's clock. */
function Hours({ data, onChangeRules }: { data: DatingDashboard; onChangeRules: () => void }) {
  return (
    <>
      {data.hours.length ? (
        <>
          <Facts rows={data.hours.map(({ hour, likes, matches }) => [hourWords(hour), likes < HOUR_NEEDS_LIKES ? `${likes} ${likes === 1 ? "like" : "likes"}, not enough yet` : `${perHundredLikes(likes, matches)} per 100 likes`])} />
          <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => onChangeRules()}>
            Change hours
          </Button>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">No likes given yet.</p>
      )}
      <Note>Matches from every like so far, by the hour the like was given, on the phone's clock. Samples are not counted.</Note>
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
                {moved < MOVES_NEEDED ? `${moved} moved, not enough yet` : `${moved} moved, ${answered} answered there, ${dates} ${dates === 1 ? "date" : "dates"}`}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Nobody moved to a chat app yet.</p>
      )}
      <Note>A chat app needs {MOVES_NEEDED} leads who moved there before its numbers show. Samples are not counted.</Note>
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
        <Fragment key={label}>
          {/* Wraps: a dealbreaker is as long as the member typed it. */}
          <dt className="min-w-0 break-words text-muted-foreground">{label}</dt>
          <dd className="text-right tabular-nums">{value}</dd>
        </Fragment>
      ))}
    </dl>
  )
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="text-xs text-muted-foreground">{children}</p>
}

function dayName(day: string, index: number): string {
  if (index === 0) return "Today"
  if (index === 1) return "Yesterday"
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
}

/** One of Today's two reads. With two apps set up, it asks which. */
function ReadButton({ data, label, hint, busy, onRead }: { data: DatingDashboard; label: string; hint: string; busy: boolean; onRead: (app: DatingApp) => void }) {
  return (
    <Tooltip>
      <AppPicker label={`${label}, on which app`} data={data} apps={data.apps} onPick={onRead}>
        {(onClick) => (
          <TooltipTrigger asChild>
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onClick}>
              {busy ? <Loader2Icon className="animate-spin" /> : null}
              {label}
            </Button>
          </TooltipTrigger>
        )}
      </AppPicker>
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  )
}
