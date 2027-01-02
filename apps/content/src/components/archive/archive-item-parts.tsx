import * as React from "react"
import {
  CaptionsIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  ExternalLinkIcon,
  FileTextIcon,
  GalleryHorizontalIcon,
  HardDriveIcon,
  ImageIcon,
  LanguagesIcon,
  Loader2Icon,
  LogInIcon,
  RatioIcon,
  SparklesIcon,
  SubtitlesIcon,
  TypeIcon,
} from "lucide-react"

import { PanelCard } from "@/components/shared/panel-card"
import { PropertyFact } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { DayLines, type DayPoint } from "@/components/social/day-lines"
import { Button } from "@/components/ui/button"
import type { ChartConfig } from "@/components/ui/chart"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { CoverImage } from "@/components/viral/cover-image"
import { getArchiveErrorMessage, loadArchiveItem, saveArchiveItem, saveItemDrafts, type ArchiveItemView } from "@/lib/api/archive/items"
import { writeArchiveCaptions } from "@/lib/api/archive/posting"
import { CAPTION_NETWORKS, fileSizeText, type CaptionNetwork } from "@/lib/archive/items"
import { networkNames } from "@/lib/content-app/draft-details"
import { seriesColour } from "@/lib/dashboard/chart-colours"
import { formatDate } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"
import { NETWORK_NAMES, type Network } from "@/lib/social/networks"
import { CAPTION_MAX, captionProblem, POST_STATUS_WORDS } from "@/lib/social/phone-apps"
import { DESCRIPTION_MAX } from "@/lib/social/youtube/options"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { archiveItemStatus, CONTENT_STATUS_LABELS } from "@/lib/video/project-videos"
import { formatClock } from "@/lib/video/timeline-utils"

/** Words typed in Captions save themselves this long after the last letter. */
const SAVE_DELAY_MS = 700

/** How often an item still on its way from the editor is asked for again. */
const ARRIVING_POLL_MS = 4_000

export type Item = ArchiveItemView & { canDownload: boolean }

/** A video copy's status for its Video card: where it stands in a few words, then its posts, drafts and views when it has any. */
export type CopyStatus = { words: string; more: React.ReactNode }

/**
 * One item of a project's Content, read for its panel: an upload, or the
 * posting copy of a finished video or carousel (`workspace/docs/archive.md`).
 * Wide or Tall, once picked, says which of the owner's copies shows. `seen`
 * is what its row says of it, and a change there reads it again.
 */
export function useArchiveItem(itemId: string | null, seen: string) {
  const [shapeId, setShapeId] = React.useState<string | null>(null)
  const shownId = shapeId ?? itemId
  const read = useLoad(() => (shownId ? loadArchiveItem(shownId) : Promise.resolve(null)), getArchiveErrorMessage, { keys: [shownId, seen] })
  const { data, retry, setData } = read
  // Still copying from the editor: ask again until it lands.
  React.useEffect(() => {
    if (data?.status !== "copying") return
    const timer = setTimeout(retry, ARRIVING_POLL_MS)
    return () => clearTimeout(timer)
  }, [data, retry])
  return {
    item: data && data.id === shownId ? data : null,
    error: read.error,
    retry,
    pickShape: setShapeId,
    /** Draws a change already saved, or being saved. */
    patch: (changed: Partial<Item>) => setData((now) => (now ? { ...now, ...changed } : now)),
  }
}

/**
 * One card per video, its shapes inside (Tyler, 16 Dec 2026: "One card, shapes inside"). Nothing while it has one.
 * Each tab is as wide as its word, as every row of pills is.
 */
export function ShapeTabs({ item, onPick }: { item: Item; onPick: (itemId: string) => void }) {
  if (item.shapes.length < 2) return null
  return (
    <div className="py-3">
      <Tabs value={item.id} onValueChange={onPick}>
        <TabsList aria-label="Shape">
          {item.shapes.map((shape) => (
            <TabsTrigger key={shape.itemId} value={shape.itemId}>
              {shapeName(shape.aspect)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </div>
  )
}

/** "Wide", "Tall" or "Square", by its shape. */
function shapeName(aspect: string): string {
  const [width, height] = aspect.split(":").map(Number)
  if (!width || !height || width === height) return width && width === height ? "Square" : aspect
  return width > height ? "Wide" : "Tall"
}

/**
 * What can be typed about an item, as lines of its Details. Another copy of a
 * video or carousel has a name of its own there, since the panel's name is the
 * video's.
 */
export function ItemTextLines({ item, patch }: { item: Item; patch: (changed: Partial<Item>) => void }) {
  const save = (changed: { title?: string; description?: string }) => {
    const before = { title: item.title, description: item.description }
    patch(changed)
    saveArchiveItem({ itemId: item.id, ...changed }).catch((failure: unknown) => {
      patch(before)
      showErrorToast(getArchiveErrorMessage(failure))
    })
  }
  const ofOwner = Boolean(item.owner)
  return (
    <>
      {ofOwner ? (
        <PropertyTextRow
          icon={<TypeIcon />}
          label="Post title"
          value={item.title}
          maxLength={200}
          onCommit={(title) => {
            if (!title) return false
            save({ title })
          }}
        />
      ) : null}
      <PropertyTextRow
        icon={<FileTextIcon />}
        label={ofOwner ? "Post description" : "Description"}
        tip="Write captions reads it."
        value={item.description}
        multiline
        onCommit={(description) => save({ description })}
      />
    </>
  )
}

/** What an item's file says, as lines of its Details. */
export function ItemFactLines({ item }: { item: Item }) {
  const carousel = item.kind === "carousel"
  const facts: [React.ReactNode, string, string][] = [
    [<RatioIcon />, "Format", item.aspect ?? ""],
    [<ImageIcon />, "Size", item.width && item.height ? `${item.width} × ${item.height}` : ""],
    carousel
      ? [<GalleryHorizontalIcon />, "Slides", String(item.slideFiles.length)]
      : [<ClockIcon />, "Length", item.durationMs ? formatClock(item.durationMs) : ""],
    [<HardDriveIcon />, "File size", fileSizeText(item.fileSize)],
    [<LanguagesIcon />, "Language", item.language ?? ""],
    [<SubtitlesIcon />, "Subtitles", item.hasSubtitles ? "Yes" : ""],
    [<LogInIcon />, "Came from", item.source === "upload" ? "Uploaded" : item.videoProjectName ? `${item.videoProjectName} in the editor` : "The editor"],
  ]
  return facts.map(([icon, label, value]) => (value ? <PropertyFact key={label} icon={icon} label={label} value={value} /> : null))
}

/**
 * Where an item stands: the words for its card, and its posts, the networks to
 * tick and its views under them, when it has any.
 */
export function copyStatus(item: Item, canManage: boolean, patch: (changed: Partial<Item>) => void): CopyStatus {
  return {
    words: standsAs(item),
    more: hasStatusLines(item, canManage) ? <StatusLines item={item} canManage={canManage} onDrafts={(drafts) => patch({ drafts })} /> : null,
  }
}

/** The carousel swiped one slide at a time, or the image shown (part 22). A video plays in its Video card. */
export function ItemPreview({ item }: { item: Item }) {
  const [slide, setSlide] = React.useState(0)
  if (item.status === "copying") {
    return (
      <div className="flex aspect-video items-center justify-center gap-2 rounded-md bg-muted text-sm text-muted-foreground">
        <Loader2Icon className="size-4 animate-spin" />
        Arriving from the editor
      </div>
    )
  }
  if (item.kind === "carousel") {
    const current = item.slideFiles[Math.min(slide, item.slideFiles.length - 1)]
    return (
      <div className="grid gap-2">
        <div className="flex aspect-square items-center justify-center overflow-hidden rounded-md bg-muted">
          {current?.kind === "video" ? (
            <video key={current.url} src={current.url} controls playsInline className="size-full object-contain" />
          ) : current ? (
            <CoverImage key={current.url} src={current.url} alt={`Slide ${slide + 1}`} className="size-full object-contain" fallback={<GalleryHorizontalIcon className="size-6 text-muted-foreground" />} />
          ) : null}
        </div>
        <div className="flex items-center justify-between">
          <Button type="button" variant="ghost" size="icon" aria-label="Previous slide" onClick={() => setSlide((at) => Math.max(0, at - 1))}>
            <ChevronLeftIcon className="size-4" />
          </Button>
          <span className="text-sm text-muted-foreground">
            Slide {slide + 1} of {item.slideFiles.length}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Next slide"
            onClick={() => setSlide((at) => Math.min(item.slideFiles.length - 1, at + 1))}
          >
            <ChevronRightIcon className="size-4" />
          </Button>
        </div>
      </div>
    )
  }
  // An image that will not load shows the kind's icon in its place, not its file name on a blank box.
  return (
    <CoverImage
      src={item.fileUrl}
      alt={item.title}
      className="max-h-[60vh] w-full rounded-md bg-muted object-contain"
      fallback={
        <div className="flex aspect-video items-center justify-center rounded-md bg-muted">
          <ImageIcon className="size-6 text-muted-foreground" />
        </div>
      }
    />
  )
}

/**
 * The captions per network, written by Write captions in the accounts'
 * voice, saving as they are edited (part 36), in a card of their own.
 */
export function CaptionsCard({ item, onSaved }: { item: Item; onSaved: (captions: Item["captions"]) => void }) {
  const [captions, setCaptions] = React.useState(item.captions)
  const [writing, setWriting] = React.useState(false)
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  /** The save still waiting for typing to stop. */
  const waiting = React.useRef<(() => void) | null>(null)
  const latest = React.useRef(onSaved)
  React.useEffect(() => {
    latest.current = onSaved
  })
  // Another record or a fold takes this card's boxes away, so a save still waiting goes out at once rather than being lost.
  React.useEffect(
    () => () => {
      clearTimeout(timer.current)
      waiting.current?.()
    },
    []
  )

  function change(network: CaptionNetwork, value: string) {
    const next = { ...captions, [network]: value }
    setCaptions(next)
    clearTimeout(timer.current)
    const save = () => {
      waiting.current = null
      saveArchiveItem({ itemId: item.id, captions: next }).then(
        () => latest.current(next),
        (failure: unknown) => showErrorToast(getArchiveErrorMessage(failure))
      )
    }
    waiting.current = save
    timer.current = setTimeout(save, SAVE_DELAY_MS)
  }

  async function write() {
    setWriting(true)
    dismissErrorToast()
    try {
      const written = await writeArchiveCaptions(item.id)
      setCaptions(written.captions)
      onSaved(written.captions)
    } catch (failure) {
      showErrorToast(getArchiveErrorMessage(failure))
    } finally {
      setWriting(false)
    }
  }

  return (
    <PanelCard icon={<CaptionsIcon />} storageId="archive-captions" title="Captions">
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      {/* YouTube takes videos only, so a picture or carousel has no YouTube box. */}
      {CAPTION_NETWORKS.filter((network) => network !== "youtube" || item.kind === "video").map((network) => {
        const words = captions[network] ?? ""
        // YouTube's box is the video's description (YouTube task, part 5), held to YouTube's own limit.
        const youtube = network === "youtube"
        const max = youtube ? DESCRIPTION_MAX : CAPTION_MAX[network]
        const problem = !words
          ? null
          : youtube
            ? words.length > DESCRIPTION_MAX
              ? `The description is ${words.length.toLocaleString("en-US")} characters, and YouTube allows ${DESCRIPTION_MAX.toLocaleString("en-US")}. Shorten it first.`
              : null
            : captionProblem(network, words)
        return (
          <div key={network} className="grid gap-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <Label htmlFor={`archive-caption-${network}`}>{youtube ? "YouTube description" : NETWORK_NAMES[network]}</Label>
              <span className="text-xs text-muted-foreground">
                {words.length.toLocaleString()} of {max.toLocaleString()}
              </span>
            </div>
            <Textarea
              id={`archive-caption-${network}`}
              value={words}
              aria-invalid={problem ? true : undefined}
              placeholder={youtube ? "Click Write captions, or type the YouTube description." : `Click Write captions, or type the ${NETWORK_NAMES[network]} caption.`}
              onChange={(event) => change(network, event.target.value)}
            />
            {problem ? <p className="text-sm text-destructive">{problem}</p> : null}
          </div>
        )
      })}
      <Button type="button" variant="outline" size="sm" className="justify-self-start" disabled={writing} onClick={() => void write()}>
        {writing ? <Loader2Icon className="size-4 animate-spin" /> : <SparklesIcon className="size-4" />}
        Write captions
      </Button>
      <p className="text-xs text-muted-foreground">One AI call for each network the project has an account on.</p>
    </div>
    </PanelCard>
  )
}

/** Where it stands: "Posted to YouTube", or the same word as its card, Exported or Uploaded, and that it is not posted (Polish/13 Part 21). */
function standsAs(item: Item): string {
  const posted = [...new Set(item.posts.filter((post) => post.postedAt).map((post) => post.network))]
  return posted.length ? `Posted to ${networkNames(posted)}` : `${CONTENT_STATUS_LABELS[archiveItemStatus({ source: item.source, posted: 0 })]}, not posted`
}

/** Whether there are networks to tick for it, which only the owner does, and not in the Bin. */
function canPickDrafts(item: Item, canManage: boolean) {
  return canManage && item.draftChoices.length > 0 && !item.deletedAt
}

/** Whether `StatusLines` has anything to say: posts, drafts, or networks to tick. */
function hasStatusLines(item: Item, canManage: boolean) {
  return item.posts.length > 0 || item.drafts.length > 0 || canPickDrafts(item, canManage)
}

/**
 * Where it went out, and the networks a draft waits in for it (parts 35 and
 * 41). The owner ticks those here, where Add to project's window used to set
 * them (Tyler, 16 Dec 2026: "Remove it"); a guest reads them. In a video's
 * Video card, and in a Status card of its own for a carousel and a picture.
 */
function StatusLines({ item, canManage, onDrafts }: { item: Item; canManage: boolean; onDrafts: (drafts: string[]) => void }) {
  const [saving, setSaving] = React.useState(false)
  function toggle(network: string) {
    const next = item.drafts.includes(network) ? item.drafts.filter((each) => each !== network) : [...item.drafts, network]
    const before = item.drafts
    onDrafts(next)
    setSaving(true)
    dismissErrorToast()
    saveItemDrafts(item.id, next)
      .catch((failure: unknown) => {
        onDrafts(before)
        showErrorToast(getArchiveErrorMessage(failure))
      })
      .finally(() => setSaving(false))
  }
  return (
    <div className="grid gap-3">
      {item.posts.length ? <PostList posts={item.posts} /> : null}
      {canPickDrafts(item, canManage) ? (
        <fieldset className="grid gap-2" disabled={saving}>
          <legend className="mb-1 text-xs text-muted-foreground">Draft waiting in</legend>
          {item.draftChoices.map((network) => (
            <div key={network} className="flex items-center gap-2">
              <Checkbox id={`draft-${item.id}-${network}`} checked={item.drafts.includes(network)} onCheckedChange={() => toggle(network)} />
              <Label htmlFor={`draft-${item.id}-${network}`} className="font-normal">
                {NETWORK_NAMES[network as Network] ?? network}
              </Label>
            </div>
          ))}
        </fieldset>
      ) : item.drafts.length ? (
        <p className="text-sm text-muted-foreground">
          Draft waiting in {item.drafts.map((network) => NETWORK_NAMES[network as Network] ?? network).join(", ")}.
        </p>
      ) : null}
      <ViewsByDay posts={item.posts} />
    </div>
  )
}

/** Where a post that is not up has got to, in the tables' words. X's and LinkedIn's have a draft too. */
function postStandingWords(status: string): string {
  if (status === "draft") return "Draft"
  return (POST_STATUS_WORDS as Record<string, string>)[status] ?? status
}

/** Each post it went out as: the network, the account, when, its views and Open. An Archived video's panel lists them too. */
export function PostList({ posts }: { posts: Item["posts"] }) {
  return (
    <ul className="grid gap-1.5 text-sm">
      {posts.map((post, index) => (
        <li key={index} className="flex flex-wrap items-center gap-x-1.5">
          <span className="font-medium">{NETWORK_NAMES[post.network as Network] ?? post.network}</span>
          {post.handle ? <span className="text-muted-foreground">as {post.handle}</span> : null}
          <span className="text-muted-foreground">· {post.postedAt ? formatDate(post.postedAt) : postStandingWords(post.status)}</span>
          {post.views !== null ? <span className="text-muted-foreground">· {post.views.toLocaleString()} views</span> : null}
          {post.url ? (
            <a href={post.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline-offset-2 hover:underline">
              Open
              <ExternalLinkIcon className="size-3" />
            </a>
          ) : null}
        </li>
      ))}
    </ul>
  )
}

/**
 * Its views day by day, a line for each post whose views are read (Features
 * task Part 2; Tyler, 4 Dec 2026: "Archive item's right panel"). Nothing at
 * all until its posts have been read on two different days, as one day draws
 * no line (Tyler, 19 Dec 2026: "It should only show real data if there is data
 * to show").
 */
export function ViewsByDay({ posts }: { posts: Item["posts"] }) {
  const read = posts.filter((post) => post.days.length)
  const days = [...new Set(read.flatMap((post) => post.days.map((each) => each.day)))].sort()
  if (days.length < 2) return null
  const lines = read.map((post) => ({
    label: [NETWORK_NAMES[post.network as Network] ?? post.network, post.handle].filter(Boolean).join(" "),
    views: days.map((day) => post.days.find((each) => each.day === day)?.views ?? null),
  }))
  const keys = lines.map((_, index) => `post${index}`)
  // Every other shade of the one chart colour when there are few lines: its first two shades side by side
  // read as one colour on a thin line.
  const colour = (index: number) => seriesColour(lines.length <= 3 ? index * 2 : index)
  const config: ChartConfig = Object.fromEntries(lines.map((line, index) => [keys[index], { label: line.label, color: colour(index) }]))
  // One point a day, each post's views that day, or null on a day it was not read.
  const data: DayPoint[] = days.map((day, index) => ({
    at: new Date(`${day}T12:00:00Z`).getTime(),
    ...Object.fromEntries(lines.map((line, lineAt) => [keys[lineAt], line.views[index] ?? null])),
  }))
  return (
    <div className="grid gap-2">
      <span className="text-xs font-medium text-muted-foreground">Views, day by day</span>
      <DayLines data={data} config={config} lines={keys} className="h-[160px]" />
      {/* Which line is which post. */}
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {lines.map((line, index) => (
          <li key={keys[index]} className="flex min-w-0 items-center gap-1.5">
            <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ backgroundColor: colour(index) }} />
            <span className="truncate">{line.label}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
