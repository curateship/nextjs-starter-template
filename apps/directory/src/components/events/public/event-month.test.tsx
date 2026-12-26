import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { expect, it, vi } from "vitest"

// A real Link needs a router, and this is about what each day holds.
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    params,
    search,
    children,
    ...rest
  }: { to: string; params?: { slug: string }; search?: { day?: string } } & React.ComponentProps<"a">) => (
    <a href={`${to.replace("$slug", params?.slug ?? "")}${search?.day ? `?day=${search.day}` : ""}`} {...rest}>
      {children}
    </a>
  ),
}))

import { EventMonth } from "@/components/events/public/event-month"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { FestivalDays, PublicEventCard } from "@/lib/api/events/public"

/** A festival in the month: one line on each day that holds one of its events (task events/38, Part 4). */

const event = (id: string, startDate: string) =>
  ({
    id,
    title: id,
    slug: id,
    startDate,
    startTime: "19:00",
    endDate: null,
    endTime: null,
    scheduleStatus: "scheduled",
    featured: false,
  }) as unknown as PublicEventCard

const harbour: FestivalDays = {
  festival: {
    id: "f1",
    title: "Harbour Lights",
    slug: "harbour-lights",
    summary: "",
    startDate: "2026-07-03",
    dates: "Jul 3 to 5",
    count: "4 events",
    featured: false,
    ended: false,
  },
  days: [
    { date: "2026-07-03", events: 1 },
    { date: "2026-07-05", events: 3 },
  ],
}

function draw(events: PublicEventCard[], festivals: FestivalDays[] = [harbour]) {
  const host = renderToStaticMarkup(
    <TooltipProvider>
      <EventMonth month={{ year: 2026, month: 7 }} events={events} festivals={festivals} today="2026-07-04" category={null} />
    </TooltipProvider>
  )
  return {
    links: [...host.matchAll(/<a [^>]*href="([^"]*)"[^>]*>/g)].map((match) => match[1]!),
    names: [...host.matchAll(/aria-label="((?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),[^"]*)"/g)].map((match) => match[1]!),
    html: host,
  }
}

it("shows the festival once on each day that holds one of its events, and not on the day between", () => {
  const { links, names } = draw([])
  expect(links.filter((href) => href === "/festivals/harbour-lights")).toHaveLength(2)
  expect(names).toEqual(["Fri, Jul 3: Harbour Lights", "Sun, Jul 5: Harbour Lights"])
})

it("puts it above the day's single events, counts it as one line, and names both on a phone", () => {
  const { html, names } = draw(["a", "b", "c"].map((id) => event(id, "2026-07-03")))
  expect(html.indexOf("/festivals/harbour-lights")).toBeLessThan(html.indexOf("/events/a"))
  // Three lines fit: the festival, a and b. The third event is the one more.
  expect(html).toContain("+1 more")
  expect(names[0]).toBe("Fri, Jul 3: Harbour Lights and 3 events")
})

it("says nothing is on only when the month has neither", () => {
  expect(draw([], []).html).toContain("Nothing is on in July 2026.")
  expect(draw([]).html).not.toContain("Nothing is on")
})
