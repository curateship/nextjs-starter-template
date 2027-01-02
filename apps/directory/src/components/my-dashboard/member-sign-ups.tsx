import { Link, useRouter } from "@tanstack/react-router"
import { CalendarIcon } from "lucide-react"

import { AddToCalendarMenu } from "@/components/events/public/calendar-menus"
import { AskFirstButton, MemberListCard, MemberRow, MemberRowLine } from "@/components/my-dashboard/member-card"
import { TakeSeatButton } from "@/components/my-dashboard/take-seat-button"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { getMemberErrorMessage, giveUpSeat, type MySignUp, type MySignUps } from "@/lib/api/my-dashboard/member"
import { eventRowText } from "@/lib/events/event-time"
import { formatDateTime } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"

/**
 * Event sign-ups (task directory/52, Part 5): each event this account's email
 * has a seat at, waits for or is offered one at, until the event is over.
 */
export function MemberSignUps({ signUps, timeZone, siteUrl }: MySignUps) {
  return (
    <MemberListCard
      title={signUps.length ? "My event sign-ups" : "No event sign-ups"}
      line={
        signUps.length
          ? "The events you signed up for with this account's email. Each one leaves this list when it is over."
          : "Sign up for an event with this account's email, and it is listed here until it is over."
      }
      action={
        signUps.length ? null : (
          <Button asChild variant="outline">
            <Link to="/events">
              <CalendarIcon />
              See events
            </Link>
          </Button>
        )
      }
    >
      {signUps.length ? signUps.map((row) => <SignUpRow key={row.id} row={row} timeZone={timeZone} siteUrl={siteUrl} />) : null}
    </MemberListCard>
  )
}

const STATE = {
  confirmed: {
    badge: "You have a seat",
    giveUp: "Give up my seat",
    title: "Give up your seat?",
    line: "The next person on the waiting list is offered it. You can sign up again only while there is room.",
  },
  waiting: {
    badge: "On the waiting list",
    giveUp: "Leave the waiting list",
    title: "Leave the waiting list?",
    line: "You lose your place in the line.",
  },
  offered: {
    badge: "A seat came free",
    giveUp: "Turn it down",
    title: "Turn this seat down?",
    line: "The next person on the waiting list is offered it, and you leave the list.",
  },
} as const

function SignUpRow({ row, timeZone, siteUrl }: Omit<MySignUps, "signUps"> & { row: MySignUp }) {
  const router = useRouter()
  const [run, busy] = useAsyncAction(getMemberErrorMessage)
  const state = STATE[row.status]
  const off = row.scheduleStatus !== "scheduled"
  return (
    <MemberRow
      name={row.title}
      href={`/events/${row.slug}`}
      badge={
        <>
          <Badge variant={row.status === "confirmed" ? "secondary" : "outline"}>{state.badge}</Badge>
          {off ? <Badge variant="destructive">{row.scheduleStatus === "cancelled" ? "Cancelled" : "Postponed"}</Badge> : null}
        </>
      }
      actions={
        <>
          {row.status === "offered" && !off ? <TakeSeatButton signUpId={row.id} of={row.title} /> : null}
          {row.status === "confirmed" && !off ? (
            <AddToCalendarMenu event={{ ...row, url: `${siteUrl}/events/${row.slug}` }} timeZone={timeZone} />
          ) : null}
          {row.started ? null : (
            <AskFirstButton
              label={state.giveUp}
              of={row.title}
              title={state.title}
              description={state.line}
              confirmLabel={state.giveUp}
              busy={busy}
              onConfirm={() =>
                run(async () => {
                  await giveUpSeat(row.id)
                  await router.invalidate()
                })
              }
            />
          )}
        </>
      }
    >
      <MemberRowLine>
        {eventRowText(row)}
        {row.placeName ? `, ${row.placeName}` : ""}
      </MemberRowLine>
      {row.place ? <MemberRowLine>You are number {row.place} in line.</MemberRowLine> : null}
      {row.offerEndsAt ? <MemberRowLine>It is held for you until {formatDateTime(row.offerEndsAt)}.</MemberRowLine> : null}
    </MemberRow>
  )
}
