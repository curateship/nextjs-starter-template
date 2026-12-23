import { Fragment } from "react"
import type * as React from "react"
import { Loader2Icon } from "lucide-react"

import { WidgetCard } from "@/components/shared/widgets/widget-card"
import { WidgetGrid } from "@/components/shared/widgets/widget-grid"
import { WidgetMenu } from "@/components/shared/widgets/widget-menus"
import { Button } from "@/components/ui/button"
import { Meter } from "@/components/ui/meter"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import { DATING_WIDGET_OFFER, findDatingWidget, type DatingWidgetId } from "@/lib/dating/dating-page"
import { BAND_NEEDS_LIKES, DATING_APP_WORDS, OPENER_STYLE_WORDS, type DatingApp } from "@/lib/dating/options"

import { AppPicker } from "./apps"
import { dollars } from "./words"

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
  onChangeHours,
}: {
  data: DatingDashboard
  layout: WidgetLayout
  busy: string | null
  onChange: (layout: WidgetLayout) => void
  onReadCard: (app: DatingApp) => void
  onReadChats: (app: DatingApp) => void
  /** Compare apps' Change hours: the left ⋮ at Rules, on that app's set. */
  onChangeHours: (app: DatingApp) => void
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
                <WidgetBody id={widget.id} data={data} busy={busy} onReadCard={onReadCard} onReadChats={onReadChats} onChangeHours={onChangeHours} />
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
  onChangeHours,
}: {
  id: DatingWidgetId
  data: DatingDashboard
  busy: string | null
  onReadCard: (app: DatingApp) => void
  onReadChats: (app: DatingApp) => void
  onChangeHours: (app: DatingApp) => void
}) {
  if (id === "today") return <Today data={data} busy={busy} onReadCard={onReadCard} onReadChats={onReadChats} />
  if (id === "spend") return <Spend data={data} />
  if (id === "week") return <Week data={data} />
  if (id === "openers") return <Openers data={data} />
  if (id === "working") return <Working data={data} />
  return <Compare data={data} onChangeHours={onChangeHours} />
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
    </>
  )
}

/** The month's AI spend on every app against the one cap, and what each app's part of it was. */
function Spend({ data }: { data: DatingDashboard }) {
  const { dollars: spent, capDollars, byApp } = data.spend
  const spentOn = (app: DatingApp) => byApp.find((part) => part.app === app)?.dollars ?? 0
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
      {data.apps.length > 1 ? <Note>{data.apps.map(({ app }) => `${DATING_APP_WORDS[app].name} ${dollars(spentOn(app))}`).join(" · ")}</Note> : null}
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
      <Note>A reply means an answer within three days. A few dozen openers are needed before this means much.</Note>
    </>
  )
}

function Working({ data }: { data: DatingDashboard }) {
  return (
    <>
      {data.bands.length ? (
        <Facts
          rows={data.bands.map((band) => [
            `${band.from} to ${band.to}`,
            band.likes < BAND_NEEDS_LIKES ? `${band.likes} likes, not enough yet` : `${band.matches} of ${band.likes} likes matched, ${band.replied} replied`,
          ])}
        />
      ) : (
        <p className="text-sm text-muted-foreground">No liked cards with a score yet.</p>
      )}
      <Note>Liked cards by score, in bands of 10. A band needs {BAND_NEEDS_LIKES} likes before its numbers show. Samples are not counted.</Note>
    </>
  )
}

/**
 * Compare apps (parts 23 and 24 of "facebook/01"): each app's month side by
 * side, and the suggestion to move swiping hours when one app clearly does
 * better. Change hours opens that app's Rules; nothing changes by itself.
 */
function Compare({ data, onChangeHours }: { data: DatingDashboard; onChangeHours: (app: DatingApp) => void }) {
  const { rows, moveHours } = data.compare
  if (rows.length < 2) return <p className="text-sm text-muted-foreground">Shows once you have two apps.</p>
  return (
    <>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-2.5 text-sm">
        {rows.map((row) => (
          <li key={row.app} className="grid gap-0.5">
            <span className="truncate font-medium">{DATING_APP_WORDS[row.app].name}</span>
            <span className="text-muted-foreground tabular-nums">
              {row.perHundred === null ? `${row.likes} likes, not enough yet` : `${row.perHundred} matches out of 100 likes`}
              {`, ${row.replied} replied, ${row.dates} ${row.dates === 1 ? "date" : "dates"}, ${row.perMatch === null ? "no matches yet" : `${dollars(row.perMatch)} a match`}`}
            </span>
          </li>
        ))}
      </ul>
      {moveHours ? (
        <div className="grid gap-2">
          <p className="text-sm">{moveHours.words}</p>
          <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => onChangeHours(moveHours.to)}>
            Change hours
          </Button>
        </div>
      ) : null}
      <Note>Likes and matches since the 1st, and what the AI cost. Samples are not counted.</Note>
    </>
  )
}

function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 text-sm">
      {rows.map(([label, value]) => (
        <Fragment key={label}>
          <dt className="truncate text-muted-foreground">{label}</dt>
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
