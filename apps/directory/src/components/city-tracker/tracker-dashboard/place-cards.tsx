import * as React from "react"
import { HistoryIcon, NewspaperIcon, PlusIcon, UsersRoundIcon } from "lucide-react"

import { PickedPeople } from "@/components/directory-people/picked-people"
import { RecordRows } from "@/components/directory/record-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { RecordNotice } from "@/components/shared/record-status"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import type { PlaceReport } from "@/lib/api/city-tracker/places"
import type { PickedPerson } from "@/lib/api/directory-people/listing-people"
import {
  newsSourceOf,
  TRACKER_LINK_MAX,
  TRACKER_NEWS_MAX,
  TRACKER_NEWS_SOURCE_MAX,
  TRACKER_NEWS_TITLE_MAX,
  TRACKER_PEOPLE_MAX,
  type TrackerNewsLink,
} from "@/lib/city-tracker/tracker-fields"
import { stepDateText, stepText, type TrackerStep } from "@/lib/city-tracker/tracker-timeline"
import { dayForPicker, dayFromPicker } from "@/lib/events/picker-day"
import { formatDate } from "@/lib/format/format-time"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/** The timeline in a place's panel, newest first (task city-tracker/01, Part 4). A click on a step changes it. */
export function TimelineCard({ steps, onAdd, onOpen }: { steps: TrackerStep[]; onAdd: () => void; onOpen: (step: TrackerStep) => void }) {
  return (
    <PanelCard storageId="tracker-timeline" icon={<HistoryIcon />} title="Timeline" meta={steps.length || undefined}>
      <div className="grid gap-3">
        {steps.length ? (
          <ol className="grid gap-1">
            {[...steps].reverse().map((step) => (
              <li key={step.id}>
                <button
                  type="button"
                  // The closing the site is about to write down itself has no step to change yet.
                  disabled={step.id === "last-day"}
                  className={cn("grid w-full cursor-pointer rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted disabled:pointer-events-none", focusRing)}
                  onClick={() => onOpen(step)}
                >
                  <span className="wrap-anywhere">{stepText(step)}</span>
                  <span className="text-xs text-muted-foreground">
                    {stepDateText(step)}
                    {step.byHand ? ", typed in" : ""}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground">Nothing yet. Each change of status, stage or opening date is written here.</p>
        )}
        <Button type="button" variant="outline" size="sm" className="w-fit" onClick={onAdd}>
          <PlusIcon className="size-4" />
          Add a step
        </Button>
      </div>
    </PanelCard>
  )
}

/** Up to ten links to where the news came from (Part 23), a row to each. A click changes one. */
export function NewsCard({ news, onChange }: { news: TrackerNewsLink[]; onChange: (news: TrackerNewsLink[]) => void }) {
  const [openId, setOpenId] = React.useState<string | null>(null)
  return (
    <PanelCard storageId="tracker-news" icon={<NewspaperIcon />} title="In the news" meta={news.length || undefined}>
      <div className="grid gap-3">
        {news.length ? (
          <RecordRows
            id="tracker-news"
            rows={news.map((link, index) => ({
              id: String(index),
              name: link.title.trim() || link.url.trim() || "New link",
              line: [link.source.trim(), link.date ? formatDate(dayForPicker(link.date)!) : ""].filter(Boolean).join(" · "),
            }))}
            box={{
              openId,
              onOpenChange: (id) => {
                setOpenId(id)
                // One closed with no address was never a link.
                if (!id && news.some((link) => !link.url.trim())) onChange(news.filter((link) => link.url.trim()))
              },
              content: (id) => (
                <NewsLinkFields
                  link={news[Number(id)]}
                  onChange={(patch) => onChange(news.map((link, at) => (at === Number(id) ? { ...link, ...patch } : link)))}
                />
              ),
            }}
            onRemove={(id) => onChange(news.filter((_, at) => at !== Number(id)))}
            removeLabel={(row) => `Remove ${row.name}`}
          />
        ) : null}
        {news.length < TRACKER_NEWS_MAX ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-fit"
            onClick={() => {
              onChange([...news, { url: "", title: "", source: "", date: "" }])
              setOpenId(String(news.length))
            }}
          >
            <PlusIcon className="size-4" />
            Add a link
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">That is all {TRACKER_NEWS_MAX}. Remove one to add another.</p>
        )}
      </div>
    </PanelCard>
  )
}

/** One link's own boxes. They save while you type, as the rest of the place does. */
function NewsLinkFields({ link, onChange }: { link: TrackerNewsLink; onChange: (patch: Partial<TrackerNewsLink>) => void }) {
  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <FieldLabel htmlFor="news-url">Web address</FieldLabel>
        <Input
          id="news-url"
          inputMode="url"
          maxLength={TRACKER_LINK_MAX}
          placeholder="thestar.com/…"
          value={link.url}
          onChange={(event) => {
            const url = event.target.value
            // The site's name follows the address until somebody types their own.
            const follows = !link.source || link.source === sourceOf(link.url)
            onChange({ url, ...(follows ? { source: sourceOf(url) } : {}) })
          }}
        />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor="news-title">Headline</FieldLabel>
        <Input
          id="news-title"
          maxLength={TRACKER_NEWS_TITLE_MAX}
          value={link.title}
          onChange={(event) => onChange({ title: event.target.value })}
        />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor="news-source">Site's name</FieldLabel>
        <Input
          id="news-source"
          maxLength={TRACKER_NEWS_SOURCE_MAX}
          value={link.source}
          onChange={(event) => onChange({ source: event.target.value })}
        />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor="news-date">Date</FieldLabel>
        <DatePicker id="news-date" short value={dayForPicker(link.date)} onChange={(date) => onChange({ date: dayFromPicker(date) })} />
      </div>
    </div>
  )
}

const sourceOf = (typed: string) => newsSourceOf(/^https?:\/\//i.test(typed.trim()) ? typed.trim() : `https://${typed.trim()}`)

/** The people behind it (Part 25), picked from the site's people. */
export function PeopleBehindCard({ people, onChange }: { people: PickedPerson[]; onChange: (people: PickedPerson[]) => void }) {
  return (
    <PanelCard storageId="tracker-people" icon={<UsersRoundIcon />} title="People behind it" meta={people.length || undefined}>
      <PickedPeople
        id="tracker-people"
        people={people}
        most={TRACKER_PEOPLE_MAX}
        nothing="Nobody yet. The chef, the owner or the architect can show on its page."
        removeLabel={(name) => `Take ${name} off this place`}
        onOrder={onChange}
        onPick={(person) => onChange([...people, person])}
        onRemove={(id) => onChange(people.filter((person) => person.id !== id))}
      />
    </PanelCard>
  )
}

/** "It hasn't closed", on top of the place it is about (Part 8). Its page stays as it is until the admin answers. */
export function NotClosedCard({ reports }: { reports: PlaceReport[] }) {
  return (
    <RecordNotice>
      <p className="font-medium">
        {reports.length === 1 ? "Somebody says this place hasn't closed." : `${reports.length} people say this place hasn't closed.`}
      </p>
      {reports.map((report) => (
        <div key={report.id} className="grid gap-1">
          <p className="wrap-anywhere">
            <a className="underline underline-offset-2" href={`mailto:${report.reporterEmail}`}>
              {report.reporterEmail}
            </a>{" "}
            on {formatDate(report.createdAt)}
          </p>
          {report.note ? <p className="whitespace-pre-line">{report.note}</p> : null}
        </div>
      ))}
    </RecordNotice>
  )
}
