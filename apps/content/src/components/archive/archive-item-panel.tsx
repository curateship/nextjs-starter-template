import * as React from "react"
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ClapperboardIcon,
  DownloadIcon,
  ExternalLinkIcon,
  FilmIcon,
  GalleryHorizontalIcon,
  ImageIcon,
  Loader2Icon,
  PinIcon,
  PinOffIcon,
  RotateCcwIcon,
  SparklesIcon,
  Trash2Icon,
  CaptionsIcon,
  SendIcon,
} from "lucide-react"

import { CoverImage } from "@/components/viral/cover-image"
import { CoveredPanel } from "@/components/content-app/covered-panel"
import { useCoveredHeaderClass } from "@/components/content-app/use-covered-header"
import { DashboardCardTitleHeader } from "@/components/shared/dashboard-card-header"
import { MenuAction } from "@/components/shared/folding-menu"
import { PickGroup, PickRow } from "@/components/shared/notes/pick-rows"
import { TabbedMenu, type MySettingsTab } from "@/components/shared/notes/tabbed-menu"
import { RecordMenuActions, RecordMenuBody } from "@/components/content-app/record-menu"
import { CardTile, FactGrid } from "@/components/content-app/draft-details/draft-card"
import { CardPlayer, StandingLine } from "@/components/content-app/draft-details/video-thumbnail-card"
import { MoveToRow } from "@/components/content-app/draft-details/move-to-row"
import { moveProjectVideos } from "@/lib/api/video/project-videos"
import { TextPickRow } from "@/components/dashboard-page/text-pick-row"
import { PanelCard } from "@/components/shared/panel-card"
import { DayLines, type DayPoint } from "@/components/social/day-lines"
import type { ChartConfig } from "@/components/ui/chart"
import { seriesColour } from "@/lib/dashboard/chart-colours"
import { plural } from "@/lib/format/plural"
import { PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { SidePanelCollapseButton } from "@/components/shared/three-panels"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import {
  binArchiveItems,
  binThings,
  deleteArchiveItemForGood,
  getArchiveErrorMessage,
  loadArchiveItem,
  pinArchiveItem,
  moveArchiveItem,
  restoreArchiveItem,
  saveArchiveItem,
  saveItemDrafts,
  type ArchiveItemView,
} from "@/lib/api/archive/items"
import { writeArchiveCaptions } from "@/lib/api/archive/posting"
import { ARCHIVE_KIND_LABELS, BIN_DAYS, CAPTION_NETWORKS, fileSizeText, type ArchiveItemKind, type CaptionNetwork } from "@/lib/archive/items"
import { BIN_LABEL } from "@/lib/content-app/deleting"
import { formatDate } from "@/lib/format/format-time"
import { networkNames } from "@/lib/content-app/draft-details"
import { archiveItemStatus, CONTENT_STATUS_LABELS } from "@/lib/video/project-videos"
import { NETWORK_NAMES, type Network } from "@/lib/social/networks"
import { CAPTION_MAX, captionProblem, POST_STATUS_WORDS } from "@/lib/social/phone-apps"
import { DESCRIPTION_MAX } from "@/lib/social/youtube/options"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { formatClock } from "@/lib/video/timeline-utils"

/** Words typed in the ⋮ save themselves this long after the last letter. */
const SAVE_DELAY_MS = 700

const KIND_ICONS: Record<ArchiveItemKind, React.ComponentType<{ className?: string }>> = {
  video: FilmIcon,
  carousel: GalleryHorizontalIcon,
  picture: ImageIcon,
}

type Item = ArchiveItemView & { canDownload: boolean }

/** A video copy's status for its Video card: where it stands in a few words, then its posts, drafts and views when it has any. */
export type CopyStatus = { words: string; more: React.ReactNode }

/**
 * The right panel of the Archive (`workspace/docs/archive.md`): the open
 * item played, swiped or shown (part 22), what it is and where it came from,
 * its captions per network with Write captions (part 36), where it has gone
 * out (part 41) and the drafts waiting for it (part 35). The ⋮ is its
 * details and actions, as on Travel's trip page.
 */
export function ArchiveItemPanel({
  itemId,
  canManage,
  collapse = false,
  onChanged,
  onOpen,
  onOpenEditor,
  cards,
  menuActions,
  menuTabs,
}: {
  itemId: string | undefined
  canManage: boolean
  /** The collapse button at the header's edge, on the Projects dashboard, whose right panel shuts from it. */
  collapse?: boolean
  /** The list behind should read again: the item changed, moved or left. */
  onChanged: () => void
  /** Opens another item, or none once this one has left. */
  onOpen: (itemId: string | undefined) => void
  /** Opens the video's or carousel's editor, for a card that has one: the ⋮'s Open in the editor. */
  onOpenEditor?: () => void
  /**
   * A finished video's or carousel's own cards (`FinishedDraftPanel`), given the copy on show; without them a video
   * has the Video card of what its file says (`FileVideoCard`). A video's are given
   * its status too, which goes in its Video card (Tyler, 20 Dec 2026: "Move the status card into the video card");
   * nothing for a carousel, whose Status card is above them.
   */
  cards?: (copy: ArchiveItemView, status: CopyStatus | undefined) => React.ReactNode
  /** More of the ⋮'s actions, after Open in the editor, for a card with an editor behind it. */
  menuActions?: (close: () => void) => React.ReactNode
  /** More of the ⋮'s tabs, last, such as a walk's Route. */
  menuTabs?: MySettingsTab[]
}) {
  // Wide or Tall, picked at the top: which of the video's copies plays and posts. The card's own copy until then.
  const [shapeId, setShapeId] = React.useState<string | null>(null)
  const shownId = shapeId ?? itemId
  const [item, setItem] = React.useState<Item | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [reloads, setReloads] = React.useState(0)
  const headerClass = useCoveredHeaderClass()

  React.useEffect(() => {
    if (!shownId) return
    let cancelled = false
    loadArchiveItem(shownId).then(
      (loaded) => {
        if (!cancelled) {
          setItem(loaded)
          setError(null)
        }
      },
      (failure: unknown) => {
        if (!cancelled) setError(getArchiveErrorMessage(failure))
      }
    )
    return () => {
      cancelled = true
    }
  }, [shownId, reloads])

  // Still copying from Video: ask again until it lands.
  React.useEffect(() => {
    if (item?.status !== "copying") return
    const timer = setTimeout(() => setReloads((count) => count + 1), 4_000)
    return () => clearTimeout(timer)
  }, [item])

  if (!itemId) {
    return (
      <CoveredPanel>
        <DashboardCardTitleHeader
          icon={<FilmIcon className="size-4" />}
          title="Item"
          className={headerClass}
          action={collapse ? <SidePanelCollapseButton side="right" label="Hide the item" /> : undefined}
        />
        <p className="p-4 text-center text-sm text-muted-foreground">Click a video, carousel or picture to play it and see where it went.</p>
      </CoveredPanel>
    )
  }

  const shown = item && item.id === shownId ? item : null
  const lines = shown ? <StatusLines item={shown} canManage={canManage} onDrafts={(drafts) => setItem({ ...shown, drafts })} /> : null
  // Every video has its status in its Video card; a carousel and a picture have a Status card.
  const isVideo = shown?.kind === "video"
  const status = shown && isVideo ? { words: standsAs(shown), more: hasStatusLines(shown, canManage) ? lines : null } : undefined
  const Icon = shown ? KIND_ICONS[shown.kind] : FilmIcon
  return (
    <CoveredPanel>
      <DashboardCardTitleHeader
        icon={<Icon className="size-4" />}
        title={shown?.title || (shown ? "Untitled" : "Opening…")}
        className={headerClass}
        action={
          <>
          {shown ? (
            <ItemMenu
              item={shown}
              canManage={canManage}
              onSaved={(patch) => setItem({ ...shown, ...patch })}
              onOpenEditor={onOpenEditor}
              moreActions={menuActions}
              moreTabs={menuTabs}
              onChanged={() => {
                setReloads((count) => count + 1)
                onChanged()
              }}
              onLeft={(next) => {
                onChanged()
                onOpen(next)
              }}
            />
          ) : null}
          {collapse ? <SidePanelCollapseButton side="right" label="Hide the item" /> : null}
          </>
        }
      />
      <ScrollArea className="min-h-0 flex-1">
        {error ? (
          <div className="p-3.75">
            <ErrorRow message={error} onRetry={() => setReloads((count) => count + 1)} />
          </div>
        ) : !shown ? (
          <div className="p-3.75">
            <LoadingRow label="Opening the item" />
          </div>
        ) : (
          // The panel's gutter, so its cards reach the panel's edges when Panel cards are set to edge to edge
          // (Tyler, 1 Dec 2026: "not edge to edge"). The preview, facts and buttons keep the 15px.
          <div className={cn("grid grid-cols-[minmax(0,1fr)]", PANEL_GUTTER, "gap-3")}>
            {/* Its padding only while something shows above the cards, as `DraftPanelFrame`'s. */}
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3 pt-3.75 empty:hidden">
              {/* One card per video, its shapes inside (Tyler, 16 Dec 2026: "One card, shapes inside"). */}
              {shown.shapes.length > 1 ? (
                <Tabs value={shown.id} onValueChange={setShapeId}>
                  <TabsList aria-label="Shape" className="w-full">
                    {shown.shapes.map((shape) => (
                      <TabsTrigger key={shape.itemId} value={shape.itemId} className="flex-1">
                        {shapeName(shape.aspect)}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
              ) : null}
              {/* A video plays in its Video card below, so not here too (Tyler, 19 Dec 2026: "we already have the
                  video in the video card"). One still copying says so here. */}
              {isVideo && shown.status !== "copying" ? null : <Preview item={shown} />}
              {/* What it is, Open in the editor and Download sit in the ⋮ (Tyler, 3 Dec 2026, of a picture's: "all
                  these move to the 3 dot dropdown"). */}
              {shown.deletedAt ? (
                <p className="text-sm text-muted-foreground">In the Bin since {formatDate(shown.deletedAt)}. It goes for good {BIN_DAYS} days after that.</p>
              ) : null}
            </div>
            {/* The panel's cards together, marked as its body, so the first of
                them follows Settings -> Styling -> Panel cards -> Opacity (UI
                standard, "A side panel's body"). The preview, facts and buttons
                above are not cards. */}
            <div data-side-panel-body="" className="grid grid-cols-[minmax(0,1fr)] gap-0">
              {shown.caption ? (
                <PanelCard icon={<CaptionsIcon />} storageId="promo-archive-caption" title="Caption from the editor">
                  <p className="text-sm whitespace-pre-wrap">{shown.caption}</p>
                </PanelCard>
              ) : null}
              {status && !cards ? <FileVideoCard item={shown} status={status} /> : null}
              {isVideo ? null : (
                <PanelCard icon={<SendIcon />} storageId="promo-archive-posted" title="Status" badge={shown.posts.length ? shown.posts.length : undefined}>
                  {shown.posts.length ? null : <p className="text-sm text-muted-foreground">{standsAs(shown)}.</p>}
                  {hasStatusLines(shown, canManage) ? lines : null}
                </PanelCard>
              )}
              {cards?.(shown, status)}
            </div>
          </div>
        )}
      </ScrollArea>
    </CoveredPanel>
  )
}

/** "Wide", "Tall" or "Square", by its shape. */
function shapeName(aspect: string): string {
  const [width, height] = aspect.split(":").map(Number)
  if (!width || !height || width === height) return width && width === height ? "Square" : aspect
  return width > height ? "Wide" : "Tall"
}

/** What the item is, as the ⋮'s read-only rows: Shape, Length, Size, Language, Subtitles, Came from. */
function factRows(item: Item): [string, string][] {
  const length =
    item.kind === "carousel"
      ? `${item.slideFiles.length} ${plural(item.slideFiles.length, "slide")}`
      : item.durationMs
        ? formatClock(item.durationMs)
        : ""
  const rows: [string, string][] = [
    ["Shape", item.aspect ?? ""],
    ["Length", length],
    ["Size", fileSizeText(item.fileSize)],
    ["Language", item.language ?? ""],
    ["Subtitles", item.hasSubtitles ? "Yes" : ""],
    ["Came from", item.source === "upload" ? "Uploaded" : item.videoProjectName ? `${item.videoProjectName} in the editor` : "The editor"],
  ]
  return rows.filter(([, value]) => value)
}

/**
 * The Video card of a video with no editor behind it here, such as an upload,
 * laid out as an editor video's is (`ThisVideoCard`; Tyler, 20 Dec 2026,
 * picking the same Video card for uploads): the file playing, where it stands
 * and when it was added, Download, then what its file says. They share one
 * fold.
 */
function FileVideoCard({ item, status }: { item: Item; status: CopyStatus }) {
  const known = new Map(factRows(item))
  const facts: [string, React.ReactNode][] = [
    // Size is the picture's, as on an editor video's card, so the file's is named.
    ["Size", item.width && item.height ? `${item.width} × ${item.height}` : ""],
    ["Shape", known.get("Shape")],
    ["Length", known.get("Length")],
    ["File size", known.get("Size")],
    ["Language", known.get("Language")],
    ["Subtitles", known.get("Subtitles")],
    ["Came from", known.get("Came from")],
  ]
  const line = <StandingLine standing={status.words} when={`Added ${formatDate(item.createdAt)}`} />
  return (
    <PanelCard icon={<ClapperboardIcon />} storageId="draft-this-video" title="Video">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
        {item.status !== "copying" && item.fileUrl ? (
          <CardPlayer
            id={item.id}
            src={item.fileUrl}
            poster={item.coverUrl || undefined}
            durationMs={item.durationMs}
            download={item.canDownload ? item.fileUrl : null}
            line={line}
          />
        ) : (
          line
        )}
        {status.more ? <CardTile label="Status">{status.more}</CardTile> : null}
        <CardTile label="Facts">
          <FactGrid facts={facts.filter(([, value]) => value)} />
        </CardTile>
      </div>
    </PanelCard>
  )
}

/** The carousel swiped one slide at a time, or the picture shown (part 22). A video plays in its Video card. */
function Preview({ item }: { item: Item }) {
  const [slide, setSlide] = React.useState(0)
  if (item.status === "copying") {
    return (
      <div className="flex aspect-video items-center justify-center gap-2 rounded-md bg-muted text-sm text-muted-foreground">
        <Loader2Icon className="size-4 animate-spin" />
        Arriving from Video…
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
  // A picture that will not load shows the kind's icon in the picture's place, not its file name on a blank box.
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
 * voice, saving as they are edited (part 36): the ⋮'s Captions tab.
 */
function CaptionsFields({ item, onSaved }: { item: Item; onSaved: (captions: Item["captions"]) => void }) {
  const [captions, setCaptions] = React.useState(item.captions)
  const [writing, setWriting] = React.useState(false)
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  /** The save still waiting for typing to stop. */
  const waiting = React.useRef<(() => void) | null>(null)
  const latest = React.useRef(onSaved)
  React.useEffect(() => {
    latest.current = onSaved
  })
  // Closing the ⋮ takes this tab away, so a save still waiting goes out at once rather than being lost.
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
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 px-3 pt-2 pb-2">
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

/** A row of the ⋮ that is a link, such as Download, drawn as its action rows are. */
function MenuLink({ icon, href, download = false, children }: { icon: React.ReactNode; href: string; download?: boolean; children: React.ReactNode }) {
  return (
    <Button asChild variant="ghost" className="w-full justify-start text-[13px] font-normal">
      <a href={href} target="_blank" rel="noreferrer" download={download || undefined}>
        {icon}
        {children}
      </a>
    </Button>
  )
}

/**
 * The item's ⋮, the record ⋮ a draft's is (`draft-panel.md`, "The ⋮"):
 *
 * - **General:** the item's grey group (Name, Description, then what it is as
 *   plain rows, and Move to another project for one with no video or
 *   carousel behind it), then Open in the
 *   editor, Download, Pin and Delete, with no lines between them.
 * - **Captions:** a caption per network and Write captions, once it is ready
 *   and not in the Bin.
 * - **Route:** a finished walk's, from the page (`moreTabs`).
 *
 * Someone who can't manage the Archive gets Download and Captions only, and
 * no ⋮ at all when there is neither.
 */
function ItemMenu({
  item,
  canManage,
  onSaved,
  onOpenEditor,
  moreActions,
  moreTabs = [],
  onChanged,
  onLeft,
}: {
  item: Item
  canManage: boolean
  onSaved: (patch: Partial<Item>) => void
  onOpenEditor?: () => void
  moreActions?: (close: () => void) => React.ReactNode
  moreTabs?: MySettingsTab[]
  onChanged: () => void
  onLeft: (next: string | undefined) => void
}) {
  const [open, setOpen] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [forGood, setForGood] = React.useState(false)

  /** Name or Description, saved as the field is left. */
  async function saveField(patch: { title?: string; description?: string }) {
    try {
      await saveArchiveItem({ itemId: item.id, ...patch })
      dismissErrorToast()
      onSaved(patch)
      onChanged()
      return true
    } catch (failure) {
      showErrorToast(getArchiveErrorMessage(failure))
      return false
    }
  }

  async function act(work: () => Promise<void>) {
    setBusy(true)
    dismissErrorToast()
    try {
      await work()
    } catch (failure) {
      showErrorToast(getArchiveErrorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  const download = item.canDownload && item.fileUrl ? item.fileUrl : null
  const pdf = item.canDownload && item.pdfUrl ? item.pdfUrl : null
  const withCaptions = item.status === "ready" && !item.deletedAt
  if (!canManage && !download && !pdf && !withCaptions) return null

  const general = (
    <RecordMenuBody>
      <PickGroup title={ARCHIVE_KIND_LABELS[item.kind]}>
        {canManage ? (
          <>
            <TextPickRow id={`archive-name-${item.id}`} label="Name" value={item.title} onSave={(title) => saveField({ title })} />
            <TextPickRow
              id={`archive-description-${item.id}`}
              label="Description"
              value={item.description}
              shown={item.description ? "Written" : undefined}
              multiline
              onSave={(description) => saveField({ description })}
            />
          </>
        ) : null}
        {factRows(item).map(([label, value]) => (
          <PickRow key={label} label={label} value={value} disabled>
            {null}
          </PickRow>
        ))}
        {/* Move to only, so one thing never shows in two projects (Tyler, 16 Dec 2026: "Keep Move to, drop
            Copy to"). A video's card moves the whole video; a carousel stays where it was made. */}
        {canManage && !item.deletedAt && !item.owner?.startsWith("carousel:") ? (
          <MoveToRow
            projectId={item.projectId}
            move={(target) =>
              item.owner ? moveProjectVideos([item.owner.slice("video:".length)], target) : moveArchiveItem(item.id, target)
            }
            describeError={item.owner ? undefined : getArchiveErrorMessage}
            onMoved={() => {
              setOpen(false)
              // It leaves this project's list.
              onLeft(undefined)
            }}
          />
        ) : null}
      </PickGroup>
      <RecordMenuActions>
        {onOpenEditor ? (
          <MenuAction
            icon={<ExternalLinkIcon className="size-4" />}
            onClick={() => {
              setOpen(false)
              onOpenEditor()
            }}
          >
            Open in the editor
          </MenuAction>
        ) : item.videoEditUrl ? (
          <MenuLink icon={<ExternalLinkIcon className="size-4" />} href={item.videoEditUrl}>
            Open in the editor
          </MenuLink>
        ) : null}
        {moreActions && canManage && !item.deletedAt ? moreActions(() => setOpen(false)) : null}
        {download ? (
          <MenuLink icon={<DownloadIcon className="size-4" />} href={download} download>
            Download
          </MenuLink>
        ) : null}
        {pdf ? (
          <MenuLink icon={<DownloadIcon className="size-4" />} href={pdf} download>
            Download as PDF
          </MenuLink>
        ) : null}
        {!canManage ? null : item.deletedAt ? (
          <>
            <MenuAction
              icon={<RotateCcwIcon className="size-4" />}
              disabled={busy}
              onClick={() =>
                void act(async () => {
                  await restoreArchiveItem(item.id)
                  setOpen(false)
                  onChanged()
                })
              }
            >
              Put back
            </MenuAction>
            <MenuAction
              icon={<Trash2Icon className="size-4" />}
              destructive
              onClick={() => {
                setOpen(false)
                setForGood(true)
              }}
            >
              Delete for good
            </MenuAction>
          </>
        ) : (
          <>
            <MenuAction
              icon={item.pinned ? <PinOffIcon className="size-4" /> : <PinIcon className="size-4" />}
              disabled={busy}
              onClick={() =>
                void act(async () => {
                  await pinArchiveItem(item.id, !item.pinned)
                  setOpen(false)
                  onChanged()
                })
              }
            >
              {item.pinned ? "Unpin" : "Pin to the top"}
            </MenuAction>
            <MenuAction
              icon={busy ? <Loader2Icon className="size-4 animate-spin" /> : <Trash2Icon className="size-4" />}
              destructive
              disabled={busy}
              onClick={() =>
                void act(async () => {
                  // A video's or carousel's card takes the whole thing to the Bin with its copies (Tyler, 16 Dec 2026:
                  // "Bin for 30 days"); a card of its own takes just itself.
                  const [kind, id] = (item.owner ?? "").split(":")
                  if (item.owner && (kind === "video" || kind === "carousel") && id) await binThings([{ kind, id }])
                  else await binArchiveItems([item.id])
                  setOpen(false)
                  // It goes to the Bin, where it can be put back, so it doesn't ask first.
                  onLeft(undefined)
                })
              }
            >
              {BIN_LABEL}
            </MenuAction>
          </>
        )}
      </RecordMenuActions>
    </RecordMenuBody>
  )

  return (
    <>
      <TabbedMenu
        label="More for this item"
        align="end"
        width="20.4rem"
        open={open}
        onOpenChange={setOpen}
        tabs={[
          { value: "general", label: "General", content: general },
          ...(withCaptions
            ? [{ value: "captions", label: "Captions", content: <CaptionsFields item={item} onSaved={(captions) => onSaved({ captions })} /> }]
            : []),
          ...(canManage && !item.deletedAt ? moreTabs : []),
        ]}
      />
      <ConfirmDialog
        open={forGood}
        onOpenChange={setForGood}
        title="Delete this for good?"
        description="Its files go from storage now, and it can't be put back. Posts already made stay on their networks."
        confirmLabel="Delete for good"
        loading={busy}
        onConfirm={() =>
          void act(async () => {
            await deleteArchiveItemForGood(item.id)
            setForGood(false)
            onLeft(undefined)
          })
        }
      />
    </>
  )
}
