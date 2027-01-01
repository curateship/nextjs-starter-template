import * as React from "react"
import { UserRoundIcon } from "lucide-react"

import { PropertyFact } from "@/components/shared/property-rows"
import { NoneCell } from "@/components/shared/table-cells"
import { formatCount } from "@/lib/viral/creators"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  formatDollars,
  type TallyVideo,
  type VideoKind,
  type VideoMoney,
} from "@/lib/content-app/channel-tracker/tally"
import { formatDateTime } from "@/lib/format/format-time"
import { cn } from "@/lib/utils"
import { ProjectChoice } from "@/components/content-app/record-picture"

/**
 * Small pieces YT Channel Tracker's screens share (`workspace/docs/tools.md`):
 * the channel's picture, the project picker, a box of figures and how money
 * reads.
 */

/**
 * A YouTube channel picture asked for at 88px, enough for the biggest tile
 * (32px on a sharp screen), where the read stores the 800px one.
 */
function smallChannelPicture(url: string) {
  return /^https:\/\/yt\d\.ggpht\.com\//.test(url) ? url.replace(/=s\d+-/, "=s88-") : url
}

/**
 * The channel's round picture, or a person icon where there is none or it
 * will not load. Asked for without saying which page wants it: YouTube's
 * picture server answers "too many requests" to many pictures asked for
 * from one page, and the same pictures without it.
 */
export function ChannelAvatar({ url, className }: { url: string | null; className?: string }) {
  // Remembered by address, so another channel's picture gets its own try.
  const [broken, setBroken] = React.useState<string | null>(null)
  // The person is smaller than its circle, whose edge would cut it.
  if (!url || broken === url) {
    return (
      <span aria-hidden className={cn("grid place-items-center rounded-full bg-muted text-muted-foreground", className)}>
        <UserRoundIcon className="size-4 max-h-3/4 max-w-3/4" />
      </span>
    )
  }
  return (
    <img
      src={smallChannelPicture(url)}
      alt=""
      referrerPolicy="no-referrer"
      className={cn("rounded-full object-cover", className)}
      onError={() => setBroken(url)}
    />
  )
}

/** The value a project Select holds for "No project". */
const NONE = "none"

/** The project a tally is filed under, or none (Part 25). */
export function ProjectSelect({
  id,
  value,
  projects,
  onChange,
  disabled,
}: {
  id: string
  value: string | null
  projects: readonly { id: string; name: string }[]
  onChange: (projectId: string | null) => void
  disabled?: boolean
}) {
  // A project deleted since reads as none, as the tally's own row does.
  const shown = value && projects.some((project) => project.id === value) ? value : NONE
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>Project</Label>
      <Select value={shown} onValueChange={(next) => onChange(next === NONE ? null : next)} disabled={disabled}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>No project</SelectItem>
          {projects.map((project) => (
            <SelectItem key={project.id} value={project.id}>
              <ProjectChoice projectId={project.id} name={project.name} />
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/**
 * A tracker's Rating as its number on a grey pill (Tyler, 29 Nov 2026: "Dont put 10 of 10. Put "10" with a bg"),
 * or None for the sample and an account with nothing read. The account trackers' lists draw it.
 */
export function RatingBadge({ rating }: { rating: { rating: number } | undefined }) {
  if (!rating) return <NoneCell />
  return (
    <span className="inline-flex min-w-7 justify-center rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium text-foreground tabular-nums">
      {rating.rating}
    </span>
  )
}

/** One figure as a line of a record: "None" where there is none, or where a platform hides it. */
export function Fact({ value, ...look }: { icon: React.ReactNode; label: string; value: React.ReactNode; tip?: string }) {
  const none = value === null || value === undefined || value === "-" || value === "None"
  return <PropertyFact {...look} value={none ? "None" : value} tone={none ? "empty" : "plain"} />
}

/**
 * One group of lines inside a tab of a record's Details, for a tab that holds more than one: its name, its figure on
 * grey right after it (Tyler, 1 Jan 2027, of Earned: "move the amount here with a bg"), then its lines. A line that
 * reaches the card's edges parts it from the group above.
 */
export function TabGroup({ title, value, children }: { title: string; value?: string | number; children: React.ReactNode }) {
  return (
    <section className="-mx-4 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 border-t px-4 pt-4 first:border-t-0 first:pt-0">
      {/* In a panel too narrow for both, the figure goes under the name, as a row's does. */}
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
        <h3 className="text-sm">{title}</h3>
        {value === undefined ? null : <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs tabular-nums">{value}</span>}
      </div>
      {children}
    </section>
  )
}

/** A count in a table's cell: "None" where there is none, or where a platform hides it. */
export function CountCell({ value }: { value: number | null }) {
  return value === null ? <NoneCell /> : <>{formatCount(value)}</>
}

/** A figure already in words, in a table's cell: "None" for the dash that says there is none. */
export function FigureCell({ text }: { text: string }) {
  return text === "-" || text === "None" ? <NoneCell /> : <>{text}</>
}

/** Dollars, or a dash while that side has no CPM. */
export function dollarsText(dollars: number | null) {
  return dollars === null ? "-" : formatDollars(dollars)
}

/**
 * One video's money in words: "Not monetized" when every view of it came
 * before the channel passed YouTube's bar (Tyler, 29 Nov 2026: "It should
 * show "Not monotized""), else its dollars. Null while its side has no CPM.
 */
export function videoMoneyText(money: VideoMoney | undefined): { text: string; monetized: boolean } | null {
  if (!money || money.dollars === null) return null
  return money.monetized ? { text: dollarsText(money.dollars), monetized: true } : { text: "Not monetized", monetized: false }
}

/**
 * One side's money on a channel's right panel: its dollars, "Not monetized" in
 * grey when every view on it came before the channel passed YouTube's bar, as
 * a video and a month read, or None with no videos or no CPM (polish batch
 * 8, 30 Nov 2026: "Shorts $0.00" for 8 Shorts inside the bar).
 */
export function SideMoney({ videos, dollars, monetized }: { videos: number; dollars: number | null; monetized: boolean }) {
  if (!videos || dollars === null) return <span className="font-normal text-muted-foreground">None</span>
  if (!monetized) return <span className="font-normal text-muted-foreground">Not monetized</span>
  return <>{dollarsText(dollars)}</>
}

/** Said in place of money while no CPM is typed. */
export const NO_CPM_LINE = "Type a CPM for long videos or Shorts on the channel, under Money, to see what it made."

/** The same, said of a new video, whose channel is a click away. */
export const NO_CPM_LINE_OUTSIDE = "Open the tally and type a CPM under Money to see what the channel made."

/** Every side's dollars added up; null while no side has a CPM. */
export function totalDollars(dollars: Record<VideoKind, number | null>) {
  const known = Object.values(dollars).filter((value): value is number => value !== null)
  return known.length ? known.reduce((sum, value) => sum + value, 0) : null
}

const ROUGH_MONTH = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", year: "numeric" })

/** Past this, YouTube says only "5 years ago", so a rough date names the year alone. */
const ROUGH_YEAR_AFTER_MS = 365 * 24 * 60 * 60 * 1000

/**
 * When a video went up: the day and time, or a rough date for a video read
 * without a key and not read in full (Part 40): "About Sep 2026" from
 * YouTube's "2 months ago", "About 2021" from its "5 years ago".
 */
export function postedWords(video: Pick<TallyVideo, "postedAt" | "roughDate" | "monthKnown">, at: Date = new Date()) {
  if (!video.roughDate) return formatDateTime(video.postedAt)
  const posted = new Date(video.postedAt)
  // Its month found by the month finder, its day not: the month alone, with no "About".
  if (video.monthKnown) return ROUGH_MONTH.format(posted)
  return at.getTime() - posted.getTime() > ROUGH_YEAR_AFTER_MS ? `About ${posted.getUTCFullYear()}` : `About ${ROUGH_MONTH.format(posted)}`
}
