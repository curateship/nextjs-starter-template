import * as React from "react"
import { MapPinIcon } from "lucide-react"

import type { Activity } from "@/lib/api/travel/trips"
import { googleRatingLine } from "@/lib/travel/google-rating"
import { hoursLines } from "@/lib/travel/hours"
import type { OpeningHours } from "@/lib/travel/rules"
import { cn } from "@/lib/utils"

/**
 * What is saved about a place, only to read: its address, Google's stars and
 * price, and its website, menu and phone as links. A saved place's panel and an
 * activity's Place with no signal both show it.
 */
export function PlaceLines({
  place,
  website,
  menuUrl,
  phone,
}: Pick<Activity, "place" | "website" | "menuUrl" | "phone">) {
  const google = googleRatingLine(place)
  const links = [
    website ? { label: "Website", href: website } : null,
    menuUrl ? { label: "Menu", href: menuUrl } : null,
    phone ? { label: phone, href: `tel:${phone.replace(/[^\d+]/g, "")}` } : null,
  ].filter((link): link is { label: string; href: string } => link !== null)
  return (
    <>
      {place?.address ? (
        <p className="flex items-start gap-2 px-1 text-sm">
          <MapPinIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0">{place.address}</span>
        </p>
      ) : (
        <p className="px-1 text-sm text-muted-foreground">No address saved for this place.</p>
      )}
      {google ? <p className="px-1 text-xs text-muted-foreground">{google}</p> : null}
      {links.length ? (
        <p className="flex flex-wrap gap-x-3 gap-y-1 px-1 text-sm">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              target={link.href.startsWith("tel:") ? undefined : "_blank"}
              rel="noreferrer"
              className="underline underline-offset-2 hover:text-foreground"
            >
              {link.label}
            </a>
          ))}
        </p>
      ) : null}
    </>
  )
}

/** A place's opening hours, a line per weekday. The activity's own day stands out (Travel polish 6, part 7). */
export function HoursList({ hours, onWeekday }: { hours: OpeningHours; onWeekday: number | null }) {
  return (
    <dl className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-2 gap-y-0.5 text-xs">
      {hoursLines(hours).map((line) => {
        const own = line.index === onWeekday
        return (
          <React.Fragment key={line.weekday}>
            <dt aria-current={own ? "date" : undefined} className={own ? "font-semibold" : "text-muted-foreground"}>
              {line.weekday}
            </dt>
            <dd className={cn(own && "font-semibold")}>{line.text}</dd>
          </React.Fragment>
        )
      })}
    </dl>
  )
}
