import type * as React from "react"

import { dollars } from "@/lib/pomodoro/dollars"
import { useFlowflyGo } from "@/components/pomodoro/flowfly/flowfly-list"
import { needLine, needName } from "@/components/pomodoro/flowfly/flowfly-needs"
import { NumberCard } from "@/components/shared/three-panel/number-card"
import {
  DashboardOverview,
  NeedsYouCard,
  OverviewList,
  OverviewNote,
  OverviewRowButton,
  OverviewScroll,
  OverviewSeeAll,
} from "@/components/shared/three-panel/overview"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { getFlowflyErrorMessage, loadFlowflyOverview, type FlowflyOverview } from "@/lib/api/pomodoro/flowfly"
import { formatDateTime } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { waitedText } from "@/lib/format/waiting"
import { useLoad } from "@/lib/hooks/use-load"
import { formatFocusTime } from "@/lib/pomodoro/focus-time"
import { FLOWFLY_WIDGET_OFFER, type FlowflyWidgetId } from "@/lib/pomodoro/flowfly-page"

const SWITCHES = [
  ["sessions", "Sessions"],
  ["rooms", "Rooms"],
  ["chat", "Chat"],
  ["follows", "Follows and cheers"],
  ["joinReal", "Join real rooms"],
] as const

const counted = (many: number, one: string, more: string) => `${many.toLocaleString()} ${plural(many, one, more)}`

/**
 * The Flowfly dashboard's Overview: Tyler's five picked widgets (13 Nov 2026)
 * on the shell's shared page. A number opens the list it counts; one with no
 * list behind it is no button (his polish pick 5, 1 Jan 2027).
 */
export function FlowflyOverviewGrid({ layout, onChange }: { layout: WidgetLayout; onChange: (layout: WidgetLayout) => void }) {
  const go = useFlowflyGo()
  const read = useLoad(loadFlowflyOverview, getFlowflyErrorMessage, { remember: "pomodoro-flowfly-overview" })
  return (
    <DashboardOverview<FlowflyWidgetId, FlowflyOverview>
      offer={FLOWFLY_WIDGET_OFFER}
      layout={layout}
      onChange={onChange}
      read={read}
      draw={{
        "focus-today": ({ focusToday }) => (
          <NumberCard
            value={formatFocusTime(focusToday.seconds)}
            line={`${counted(focusToday.sessions, "session", "sessions")} by ${counted(focusToday.people, "person", "people")} since midnight UTC, real members only`}
          />
        ),
        waiting: ({ needs }) => (
          <>
            <OverTheList>
              <NeedsYouCard
                waiting={needs.total}
                oldest={needs.rows[0] ? new Date(needs.rows[0].since) : null}
                onOpen={() => go("needs")}
              />
            </OverTheList>
            {needs.rows.length ? (
              <OverviewScroll>
                {needs.rows.map((need) => (
                  <OverviewRowButton
                    key={need.id}
                    title={needName(need)}
                    line={needLine(need)}
                    value={waitedText(need.since)}
                    onOpen={() => go("needs", { open: need.id })}
                  />
                ))}
              </OverviewScroll>
            ) : null}
          </>
        ),
        "rooms-live": ({ roomsLive }) => (
          <>
            <OverTheList>
              <NumberCard
                value={roomsLive.open}
                line={`${plural(roomsLive.open, "Room", "Rooms")} open now, with ${counted(roomsLive.people, "person", "people")} inside and ${counted(roomsLive.held, "held message", "held messages")}`}
                onOpen={() => go("rooms", { phase: "live" })}
              />
            </OverTheList>
            {roomsLive.busiest.length ? (
              <OverviewScroll>
                {roomsLive.busiest.map((room) => (
                  <OverviewRowButton
                    key={room.id}
                    title={room.name}
                    value={counted(room.people, "person", "people")}
                    onOpen={() => go("rooms", { phase: "live", open: room.id })}
                  />
                ))}
              </OverviewScroll>
            ) : null}
          </>
        ),
        "madeup-today": ({ madeUp }) => <MadeUpToday madeUp={madeUp} go={go} />,
        "top-focusers": ({ topFocusers }) => (
          <OverviewList
            empty="Nobody on the leaderboard has focused this week."
            note="This week, real members only"
            rows={topFocusers.map((row) => ({
              key: row.userId,
              title: row.name,
              value: formatFocusTime(row.seconds),
              onOpen: () => go("profiles", { member: row.userId }),
            }))}
            onSeeAll={() => go("profiles", { sort: "focus", direction: "desc" })}
          />
        ),
      }}
    />
  )
}

/** A number with a list right under it, in place of half the card each. */
function OverTheList({ children }: { children: React.ReactNode }) {
  return <div className="flex shrink-0 flex-col">{children}</div>
}

/** What the made-up members did today, what their chat cost, and anything switched off. */
function MadeUpToday({ madeUp, go }: { madeUp: FlowflyOverview["madeUp"]; go: ReturnType<typeof useFlowflyGo> }) {
  const off = SWITCHES.filter(([key]) => !madeUp.switches[key]).map(([, label]) => label)
  return (
    <>
      <OverTheList>
        <NumberCard
          value={`${madeUp.focusedToday.toLocaleString()} of ${madeUp.total.toLocaleString()}`}
          line={`Focused today, with ${counted(madeUp.roomsOpen, "made-up room", "made-up rooms")} open`}
        />
      </OverTheList>
      {madeUp.paused ? (
        <div className="shrink-0 px-1.5">
          <OverviewRowButton title="Paused" value={madeUp.paused.toLocaleString()} onOpen={() => go("madeup", { tab: "paused" })} />
        </div>
      ) : null}
      <OverviewNote>
        {`${counted(madeUp.linesToday, "chat line", "chat lines")} today for ${dollars(madeUp.centsToday)} of ${dollars(madeUp.capCents)}, counted in UTC. Someone real was last on the site: ${madeUp.lastRealSeenAt ? formatDateTime(madeUp.lastRealSeenAt) : "never"}.`}
        {madeUp.pausedAll ? " Pause everything is on." : ""}
        {off.length ? ` Turned off: ${off.join(", ")}.` : ""}
      </OverviewNote>
      <OverviewSeeAll onOpen={() => go("madeup", { tab: "all" })} />
    </>
  )
}
