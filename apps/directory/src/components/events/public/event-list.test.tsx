import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

// A real Link needs a router, and this is about the list's own layout.
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    params,
    children,
    ...rest
  }: {
    to: string
    params: { slug: string }
  } & React.ComponentProps<"a">) => (
    <a href={to.replace("$slug", params.slug)} {...rest}>
      {children}
    </a>
  ),
}))

import { EventList } from "@/components/events/public/event-list"
import type { ListedEvent, ListedLine, PublicFestivalLine } from "@/lib/api/events/public"

const trivia: ListedEvent = {
  id: "event-1",
  title: "Trivia night",
  slug: "trivia-night",
  summary: "",
  coverImage: "",
  placeName: "43 Down",
  startDate: "2026-11-26",
  startTime: "19:00",
  endDate: null,
  endTime: "22:00",
  takesSignUps: true,
  going: 0,
  full: false,
  scheduleStatus: "scheduled",
  category: { name: "Pub food", slug: "pub-food" },
  ended: false,
  signUpsClosed: false,
}

const TODAY = "2026-11-20"

function event(fields: Partial<ListedEvent> = {}): ListedLine {
  return { kind: "event", event: { ...trivia, ...fields } }
}

function festival(fields: Partial<PublicFestivalLine> = {}): ListedLine {
  return {
    kind: "festival",
    festival: {
      id: "festival-1",
      title: "Harbour Lights Festival",
      slug: "harbour-lights-festival",
      summary: "Three nights on the water",
      startDate: "2026-11-27",
      dates: "Nov 27 to 29",
      count: "12 events",
      featured: false,
      ended: false,
      ...fields,
    },
  }
}

/** The headings, in order, with the markup's tags taken out. */
function headings(markup: string) {
  return [...markup.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)].map((match) => match[1])
}

describe("the Events page's list", () => {
  it("puts each month's events under its own heading", () => {
    const markup = renderToStaticMarkup(
      <EventList
        today={TODAY}
        emptyMessage="Nothing"
        lines={[
          event(),
          event({ id: "2", startDate: "2026-12-01" }),
          event({ id: "3", startDate: "2026-12-03" }),
        ]}
      />
    )

    expect(headings(markup)).toEqual(["November 2026", "December 2026"])
    expect(markup).toContain(">THU<")
    expect(markup).toContain(">26<")
    expect(markup.replace(/\s/gu, " ")).toContain("7:00 – 10:00 PM")
    expect(markup).toContain("43 Down")
    expect(markup).toContain("Pub food")
    expect(markup).toContain("RSVP")
  })

  it("heads the featured events the server pins to the top Featured", () => {
    const markup = renderToStaticMarkup(
      <EventList
        today={TODAY}
        emptyMessage="Nothing"
        lines={[
          event({ id: "f", startDate: "2026-12-20", featured: true }),
          event({ id: "1", featured: false }),
          event({ id: "2", startDate: "2026-12-01", featured: false }),
        ]}
      />
    )

    expect(headings(markup)).toEqual(["Featured", "November 2026", "December 2026"])
  })

  it("labels a cancelled event and offers no RSVP", () => {
    const markup = renderToStaticMarkup(
      <EventList today={TODAY} emptyMessage="Nothing" lines={[event({ scheduleStatus: "cancelled" })]} />
    )

    expect(markup).toContain("Cancelled")
    expect(markup).not.toContain("RSVP")
  })

  it("says Full in place of RSVP, and the empty line with no events", () => {
    expect(
      renderToStaticMarkup(<EventList today={TODAY} emptyMessage="Nothing" lines={[event({ full: true })]} />)
    ).toContain(">Full<")
    expect(renderToStaticMarkup(<EventList today={TODAY} emptyMessage="Nothing is on." lines={[]} />)).toContain(
      "Nothing is on."
    )
  })

  it("offers no RSVP once sign-ups have closed, and nothing at all once the event is over", () => {
    const closed = renderToStaticMarkup(
      <EventList today={TODAY} emptyMessage="Nothing" lines={[event({ signUpsClosed: true, full: true, going: 2 })]} />
    )
    expect(closed).toContain(">Sign-ups closed<")
    expect(closed).not.toContain("RSVP")
    expect(closed).not.toContain(">Full<")

    const over = renderToStaticMarkup(
      <EventList
        today={TODAY}
        emptyMessage="Nothing"
        lines={[event({ ended: true, signUpsClosed: true, full: true, going: 2 })]}
      />
    )
    expect(over).toContain(">Ended<")
    for (const words of ["RSVP", "Full", "Sign-ups closed", "2 going"]) expect(over).not.toContain(words)
  })

  it("says the date on a row under Featured, and not on one under its month", () => {
    const words = (lines: ListedLine[]) =>
      renderToStaticMarkup(<EventList today={TODAY} emptyMessage="Nothing" lines={lines} />)
        .replace(/<[^>]*>/g, "")
        .replace(/\s/gu, " ")

    expect(words([event({ featured: true })])).toContain("Nov 26 · 7:00 – 10:00 PM")
    expect(words([event({ featured: true, startDate: "2027-01-15" })])).toContain("Jan 15, 2027 · 7:00 – 10:00 PM")
    expect(words([event()])).not.toContain("Nov 26 ·")
    // Its days are in the line already.
    expect(words([event({ featured: true, endDate: "2026-11-28" })])).not.toContain("Nov 26 ·")
  })
})

describe("a festival's row", () => {
  it("is dated by its first event, says its dates and number, and opens the festival", () => {
    const markup = renderToStaticMarkup(
      <EventList today={TODAY} emptyMessage="Nothing" lines={[event(), festival(), event({ id: "3", startDate: "2026-12-03" })]} />
    )

    expect(headings(markup)).toEqual(["November 2026", "December 2026"])
    expect(markup).toContain('href="/festivals/harbour-lights-festival"')
    expect(markup.replace(/<[^>]*>/g, "").replace(/\s/gu, " ")).toContain("Nov 27 to 29 · 12 events")
    expect(markup).toContain(">FRI<")
    expect(markup).toContain(">27<")
  })

  it("has no RSVP of its own", () => {
    expect(renderToStaticMarkup(<EventList today={TODAY} emptyMessage="Nothing" lines={[festival()]} />)).not.toContain("RSVP")
  })

  it("sits under Featured with the featured events", () => {
    const markup = renderToStaticMarkup(
      <EventList
        today={TODAY}
        emptyMessage="Nothing"
        lines={[festival({ startDate: "2027-01-08", featured: true }), event({ featured: false })]}
      />
    )
    expect(headings(markup)).toEqual(["Featured", "November 2026"])
  })
})

describe("one day's list", () => {
  it("has no month heading, because the day's own heading names it", () => {
    const markup = renderToStaticMarkup(
      <EventList today={TODAY} byMonths={false} emptyMessage="Nothing" lines={[event()]} />
    )

    expect(headings(markup)).toEqual([])
    expect(markup).toContain("Trivia night")
  })
})
