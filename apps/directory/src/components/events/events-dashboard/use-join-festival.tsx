import * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { getFestivalErrorMessage, joinFestival, type FestivalJoin } from "@/lib/api/events/festivals"
import { eventsSectionSearch } from "@/lib/events/events-dashboard-search"
import { festivalQuestion } from "@/lib/events/festivals"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLastValue } from "@/lib/hooks/use-last-value"

type Asked = Extract<FestivalJoin, { kind: "asks" }>

/**
 * Putting events into a festival, from the festival, from an event and from
 * Select on the Events row (task events/38, Part 2). The server adds them at
 * once, or says what has to be agreed to first: an event that would leave
 * another festival, or a repeating event that is left out. The window asks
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
  // Held through the window's closing fade, so its words stay.
  const lastAsked = useLastValue(asked)
  const question = lastAsked ? festivalQuestion(lastAsked) : null
  const [run, busy] = useAsyncAction(getFestivalErrorMessage)
  /** Where the question was asked from. The window's own memory is of the row that opened the record. */
  const askedFrom = React.useRef<Element | null>(null)

  return {
    busy,
    join: (festivalId: string, eventIds: string[]) =>
      void run(async () => {
        const answer = await joinFestival({ festivalId, eventIds, fromSelect })
        if (answer.kind === "asks") {
          askedFrom.current = document.activeElement
          setAsked(answer)
        } else await onJoined(festivalId, [])
      }),
    window: (
      <ConfirmDialog
        open={asked !== null}
        onOpenChange={(open) => {
          if (!open) setAsked(null)
        }}
        title={question?.title ?? ""}
        description={
          <span className="grid gap-3">
            {question?.words.map((words, index) => <span key={index}>{words}</span>)}
          </span>
        }
        confirmLabel={question?.confirm ?? ""}
        destructive={false}
        loading={busy}
        // Back to where it was asked, or the list or menu it was asked from
        // would lose the focus to the row and close.
        onCloseAutoFocus={(event) => {
          const from = askedFrom.current
          if (!(from instanceof HTMLElement) || from === document.body || !from.isConnected) return
          event.preventDefault()
          from.focus()
        }}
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
