import { CalendarIcon } from "lucide-react"

import { CalendarMenu } from "@/components/events/public/calendar-menus"
import { googleCalendarLink, googleSubscribeLink, webcalLink } from "@/lib/events/calendar-file"
import type { PublicOpenHouse } from "@/lib/real-estate/real-estate-times"

/**
 * A property's open houses on its page (task real-estate/01, Part 34): one
 * line each, "Open house Sat, Jan 9, 2 to 4 PM", with Add to calendar. One
 * that has passed is not sent here at all.
 */
export function OpenHouseLines({
  openHouses,
  property,
  siteUrl,
  timeZone,
}: {
  openHouses: PublicOpenHouse[]
  /** `address` is the one a visitor may read: the street alone when its number is hidden. */
  property: { title: string; slug: string; address: string }
  siteUrl: string
  timeZone: string
}) {
  if (!openHouses.length) return null
  const pageUrl = `${siteUrl}/real-estate/${property.slug}`
  return (
    <ul className="grid gap-2">
      {openHouses.map((time) => (
        <li key={time.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border bg-muted/50 p-3 text-sm">
          <CalendarIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-40 flex-1 font-medium">Open house {time.text}</span>
          <CalendarMenu
            label="Add to calendar"
            choices={[
              {
                label: "Google Calendar",
                href: googleCalendarLink(
                  {
                    id: time.id,
                    title: `Open house: ${property.title}`,
                    summary: "",
                    placeName: "",
                    placeAddress: property.address,
                    url: pageUrl,
                    startDate: time.day,
                    startTime: time.starts,
                    endDate: time.day,
                    endTime: time.ends,
                  },
                  timeZone
                ),
                newTab: true,
              },
              {
                label: "Apple Calendar or Outlook",
                href: `/real-estate/${property.slug}/open-house.ics?t=${time.id}`,
                newTab: false,
              },
            ]}
          />
        </li>
      ))}
    </ul>
  )
}

/**
 * "Subscribe" beside the Open house this weekend chip (Part 35). Once added,
 * every open house the site's properties get appears in the visitor's
 * calendar by itself.
 */
export function OpenHousesSubscribeMenu({ feedUrl }: { feedUrl: string }) {
  return (
    <CalendarMenu
      label="Subscribe"
      heading="Every open house, now and later"
      variant="ghost"
      choices={[
        { label: "Google Calendar", href: googleSubscribeLink(feedUrl), newTab: true },
        { label: "Apple Calendar or Outlook", href: webcalLink(feedUrl), newTab: false },
      ]}
    />
  )
}
