import * as React from "react"
import { CalendarDaysIcon, HouseIcon, MapIcon, PinIcon, StarIcon } from "lucide-react"

import type { PostForm } from "@/components/posts/posts-dashboard/post/use-post-form"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyBoxRow, PropertyDayRow, PropertyMenuRow, PropertyRows } from "@/components/shared/property-rows"
import { FieldLabel } from "@/components/ui/field-label"
import { Switch } from "@/components/ui/switch"
import { getPostErrorMessage, pinPost } from "@/lib/api/posts/posts"
import { dayForPicker, dayFromPicker } from "@/lib/events/picker-day"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { yearDayText, type YearDay } from "@/lib/posts/post-featured"

const MODES = {
  off: "Not featured",
  on: "Featured",
  until: "Until a day",
  yearly: "Every year, between two days",
} as const
type Mode = keyof typeof MODES

function modeOf(place: PostForm["place"]): Mode {
  if (!place.featured) return "off"
  if (place.featuredFromDay && place.featuredToDay) return "yearly"
  return place.featuredUntil ? "until" : "on"
}

/** "Jan 31", or "Jan 31, 2027" in another year than the site's own day. */
export function postDayText(day: string, today: string): string {
  const text = yearDayText(day.slice(5))
  return day.slice(0, 4) === today.slice(0, 4) ? text : `${text}, ${day.slice(0, 4)}`
}

/** A day of every year on this year's calendar, so it can be picked there. */
function onCalendar(day: YearDay | null, today: string): Date | null {
  return day ? (dayForPicker(`${today.slice(0, 4)}-${day}`) ?? null) : null
}

/**
 * Where it shows (task posts/01, Parts 18, 32, 33, 59 and 60). All of it works
 * at once, on a published post too: it says where a post is, not what it says.
 */
export function PostPlaceCard({ form }: { form: PostForm }) {
  const { post, place, published, pins, setPins } = form
  const { today } = form.data
  const [run] = useAsyncAction(getPostErrorMessage)
  const save = (change: Parameters<PostForm["changePlace"]>[0]) => void run(() => form.changePlace(change))
  /** A way that needs a day first, picked and not finished. */
  const [asked, setAsked] = React.useState<Mode | null>(null)
  const [first, setFirst] = React.useState<YearDay | null>(null)
  const [last, setLast] = React.useState<YearDay | null>(null)
  const mode = asked ?? modeOf(place)

  const pickMode = (next: Mode) => {
    setAsked(null)
    if (next === "off") save({ featured: false })
    else if (next === "on") save({ featured: true, featuredUntil: null, featuredFromDay: null, featuredToDay: null })
    else setAsked(next)
  }
  const season = (from: YearDay | null, to: YearDay | null) => {
    setFirst(from)
    setLast(to)
    if (!from || !to) return
    setAsked(null)
    save({ featured: true, featuredUntil: null, featuredFromDay: from, featuredToDay: to })
  }
  const from = first ?? place.featuredFromDay
  const to = last ?? place.featuredToDay
  const pinned = pins.filter((pin) => pin.pinned)

  return (
    <PanelCard storageId="post-place" icon={<MapIcon />} title="Where it shows" tip="It works at once, on a published post too.">
      <PropertyRows>
      <PropertyMenuRow
        icon={<StarIcon />}
        label="Featured"
        value={MODES[mode]}
        tone={mode === "off" ? "empty" : "plain"}
        options={(Object.keys(MODES) as Mode[]).map((each) => ({ value: each, label: MODES[each] }))}
        selected={mode}
        onPick={(next) => pickMode(next as Mode)}
      />
      {mode === "until" ? (
        <PropertyDayRow
          icon={<CalendarDaysIcon />}
          label="Last day"
          value={place.featuredUntil && !asked ? postDayText(place.featuredUntil, today) : "Pick a day"}
          tone={!place.featuredUntil || asked ? "missing" : "plain"}
          clearLabel="No last day"
          day={dayForPicker(place.featuredUntil) ?? null}
          onPick={(day) => {
            setAsked(null)
            save(
              day
                ? { featured: true, featuredUntil: dayFromPicker(day), featuredFromDay: null, featuredToDay: null }
                : { featured: true, featuredUntil: null }
            )
          }}
        />
      ) : null}
      {mode === "yearly" ? (
        <>
          <PropertyDayRow
            icon={<CalendarDaysIcon />}
            label="From, each year"
            value={from ? yearDayText(from) : "Pick a day"}
            tone={from ? "plain" : "missing"}
            clearLabel="Not every year"
            day={onCalendar(from, today)}
            onPick={(day) => (day ? season(dayFromPicker(day).slice(5), to) : pickMode("on"))}
          />
          <PropertyDayRow
            icon={<CalendarDaysIcon />}
            label="To, each year"
            value={to ? yearDayText(to) : "Pick a day"}
            tone={to ? "plain" : "missing"}
            clearLabel="Not every year"
            day={onCalendar(to, today)}
            onPick={(day) => (day ? season(from, dayFromPicker(day).slice(5)) : pickMode("on"))}
          />
        </>
      ) : null}
      <PropertyBoxRow
        icon={<PinIcon />}
        label="Pin"
        value={pinned.length ? `First in ${pinned.map((pin) => pin.name).join(", ")}` : "None"}
        tone={pinned.length ? "plain" : "empty"}
      >
        {pins.length ? (
          <div className="grid gap-3">
            <FieldLabel hint="The first post on that category's page. A category has one.">First in its category</FieldLabel>
            {pins.map((pin) => (
              <div key={pin.categoryId} className="flex items-center justify-between gap-3">
                <div className="grid min-w-0">
                  <FieldLabel htmlFor={`post-pin-${pin.categoryId}`} className="[&_label]:font-normal">
                    {pin.name}
                  </FieldLabel>
                  {pin.replaces && !pin.pinned ? (
                    <p className="text-xs text-muted-foreground">Takes the place of {pin.replaces}.</p>
                  ) : null}
                </div>
                <Switch
                  id={`post-pin-${pin.categoryId}`}
                  checked={pin.pinned}
                  onCheckedChange={(next) =>
                    void run(async () => {
                      await pinPost(post.id, pin.categoryId, next)
                      setPins(
                        pins.map((each) =>
                          each.categoryId === pin.categoryId ? { ...each, pinned: next, replaces: null } : each
                        )
                      )
                      form.onSaved()
                    })
                  }
                />
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {published && form.waiting ? "Click Update first. A post is pinned in a category readers see it in." : "Pick a category first."}
          </p>
        )}
      </PropertyBoxRow>
      <PropertyMenuRow
        icon={<HouseIcon />}
        label="Home page"
        tip="Kept off, no row on the home page picks it. It stays on the Posts page and its categories."
        value={place.keepOffHome ? "Kept off" : "Can show"}
        tone={place.keepOffHome ? "plain" : "empty"}
        options={[
          { value: "can", label: "Can show" },
          { value: "off", label: "Kept off" },
        ]}
        selected={place.keepOffHome ? "off" : "can"}
        onPick={(next) => save({ keepOffHome: next === "off" })}
      />
      </PropertyRows>
    </PanelCard>
  )
}
