import * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { type FestivalJoin, getFestivalErrorMessage, joinFestival } from "@/lib/api/events/festivals"
import { eventsSectionSearch } from "@/lib/events/events-dashboard-search"
import { festivalQuestion } from "@/lib/events/festivals"
import { useAsyncAction } from "@/lib/hooks/use-async-action"

type Asked = Extract<FestivalJoin, { kind: "asks" }>

/**
 * Putting events into a festival, from the festival, from an event and from
 * Select on the Events row (task events/38, Part 2). The server adds them at
 * once, or says what has to be agreed to first: an event that would leave
 * another festival, or a repeating event that is left out. The question asks
 * that, and a yes sends the same request again as agreed.
 */
export function useJoinFestival({
  fromSelect = false,
  onJoined,
}: {
  /** Select's rows are main events, so a repeating one is left out there. */
  fromSelect?: boolean
  /** The events are in: `festivalId` is the one they joined, `leftOut` the repeating ones that did not. */
  onJoined: (festivalId: string, leftOut: string[]) => Promise<unknown> | unknown
}) {
  const navigate = useNavigate()
  const [asked, setAsked] = React.useState<Asked | null>(null)
  const words = asked ? festivalQuestion(asked) : null
  const [run, busy] = useAsyncAction(getFestivalErrorMessage)

  return {
    busy,
    /** The same for a cell, which says itself that it was refused. Asked first where it has to be. */
    put: async (festivalId: string, eventId: string) => {
      const answer = await joinFestival({ festivalId, eventIds: [eventId], fromSelect })
      if (answer.kind === "asks") setAsked(answer)
    },
    join: (festivalId: string, eventIds: string[]) =>
      void run(async () => {
        const answer = await joinFestival({ festivalId, eventIds, fromSelect })
        if (answer.kind === "asks") setAsked(answer)
        else await onJoined(festivalId, [])
      }),
    question: (
      <QuestionDropdown
        open={asked !== null}
        onOpenChange={(open) => {
          if (!open) setAsked(null)
        }}
        title={words?.title ?? ""}
        description={
          <span className="grid gap-3">
            {words?.words.map((each, index) => <span key={index}>{each}</span>)}
          </span>
        }
        confirmLabel={words?.confirm ?? ""}
        destructive={false}
        loading={busy}
        onConfirm={() =>
          void run(async () => {
            if (!asked) return
            if (!asked.joining.length) {
              setAsked(null)
              await navigate({ to: "/admin/events", search: eventsSectionSearch("festivals", { open: asked.festival.id }) })
              return
            }
            await joinFestival({
              festivalId: asked.festival.id,
              eventIds: asked.joining.map((event) => event.id),
              fromSelect,
              agreed: true,
            })
            await onJoined(asked.festival.id, asked.repeats.map((event) => event.id))
            setAsked(null)
          })
        }
      />
    ),
  }
}
