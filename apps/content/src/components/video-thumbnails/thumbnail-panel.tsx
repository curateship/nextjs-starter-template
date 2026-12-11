import * as React from "react"
import { EditorPanelHeader } from "@/components/video-editor/editor-panel-header"
import {
  ClapperboardIcon,
  GalleryHorizontalIcon,
  ImageIcon,
  LanguagesIcon,
  LayoutTemplateIcon,
  LightbulbIcon,
  PlusIcon,
  SendIcon,
  StarIcon,
  Trash2Icon,
  WandSparklesIcon,
} from "lucide-react"

import { PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import { ThumbnailCard } from "@/components/video-thumbnails/thumbnail-card"
import { TemplateGallery } from "@/components/video-thumbnails/thumbnail-template-gallery"
import { nameThumbnails } from "@/lib/content-app/draft-thumbnails"
import { useWriter } from "@/components/video-thumbnails/use-writer"
import {
  Button,
} from "@/components/ui/button"
import {
  ConfirmDialog,
} from "@/components/ui/confirm-dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

import {
  LoadingRow,
} from "@/components/ui/loading-row"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  ScrollArea,
} from "@/components/ui/scroll-area"

import {
  Hint,
} from "@/components/video-assets/hint"
import {
  FittedPreview,
} from "@/components/video-thumbnails/thumbnail-layer"
import {
  useProjectGuest,
} from "@/components/video-editor/project-guest"
import {
  SendToPromoDialog,
  type PromoSendTarget,
} from "@/components/video-promo/send-to-promo-dialog"
import {
  ThumbnailMenu,
} from "@/components/video-thumbnails/thumbnail-menu"
import {
  useThumbnails,
} from "@/components/video-thumbnails/thumbnail-store"
import {
  aiUnitCostCents,
} from "@/lib/ai/ai-models"

import {
  askForIdeas,
  listLanguageCopies,
  makeThumbnailIdea,
  translateThumbnailTo,
} from "@/lib/api/video/thumbnail-ai"
import {
  removeThumbnail,
  starThumbnail,
} from "@/lib/api/video/thumbnails"
import {
  writerCostCents,
  formatAiEstimate,
  withEstimate,
} from "@/lib/video/ai-estimates"

import {
  formatCents,
} from "@/lib/video/project-spend"
import {
  ideasCostCents,
  type ThumbnailIdea,
} from "@/lib/video/thumbnail-ai"
import {
  formatClock,
} from "@/lib/video/timeline-utils"
import {
  THUMBNAIL_SHAPE_LABELS,
  thumbnailGroupOf,
  type ThumbnailShape,
} from "@/lib/video/thumbnails"

import {
  cn,
} from "@/lib/utils"

/**
 * The Thumbnail editor's left panel (thumbnails.md): the video the open one
 * is for, its versions, the AI that makes them, and other languages. The board
 * itself is in the middle and the picked layer's settings are on the right.
 */
export function ThumbnailPanel() {
  const { list, open } = useThumbnails()
  return (
    <div className="flex h-full min-h-0 flex-col">
      <EditorPanelHeader
        icon={<ImageIcon className="size-4" />}
        title="Thumbnail"
        action={
          <div className="flex items-center gap-1">
            <NewThumbnailMenu />
            <ThumbnailMenu />
          </div>
        }
      />
      <ScrollArea className="min-h-0 flex-1">
        {/* The shell's side panel body: its gutter, and the mark Settings → Styling → Panel cards reaches the cards through. */}
        <div data-side-panel-body="" className={cn(PANEL_GUTTER, "grid grid-cols-[minmax(0,1fr)]")}>
          <ForVideoCard />
          <Versions />
          {list ? (
            <>
              <IdeasCard />
              {open ? <LanguagesCard /> : null}
            </>
          ) : null}
        </div>
      </ScrollArea>
    </div>
  )
}

/** "+" in the header: a new thumbnail from the play bar's frame when it is for a video, a blank one, or a template. */
function NewThumbnailMenu() {
  const { create, templates, busy, list, video } = useThumbnails()
  const [gallery, setGallery] = React.useState(false)
  return (
    <>
    <DropdownMenu>
      <Hint label="New thumbnail">
        <DropdownMenuTrigger asChild>
          <Button type="button" size="icon-sm" variant="ghost" aria-label="New thumbnail" disabled={!list || busy !== null}>
            <PlusIcon />
          </Button>
        </DropdownMenuTrigger>
      </Hint>
      <DropdownMenuContent align="end" className="w-64">
        {video ? (
          <>
            <DropdownMenuLabel>From the play bar&apos;s frame</DropdownMenuLabel>
            {(["wide", "tall"] as const).map((shape) => (
              <DropdownMenuItem key={shape} onSelect={() => void create({ shape })}>
                {THUMBNAIL_SHAPE_LABELS[shape]}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
          </>
        ) : null}
        <DropdownMenuLabel>Blank</DropdownMenuLabel>
        {(["wide", "tall"] as const).map((shape) => (
          <DropdownMenuItem key={shape} onSelect={() => void create({ shape, blank: true })}>
            {THUMBNAIL_SHAPE_LABELS[shape]}
          </DropdownMenuItem>
        ))}
        {templates.length ? (
          <>
            <DropdownMenuSeparator />
            {/* Every template as its picture (Template gallery). */}
            <DropdownMenuItem onSelect={() => setGallery(true)}>
              <LayoutTemplateIcon />
              From a template
              <span className="ml-auto text-xs text-muted-foreground">{templates.length}</span>
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
    <TemplateGallery open={gallery} onOpenChange={setGallery} />
    </>
  )
}

/**
 * For video, the first card of the left panel (Tyler, 9 Dec 2026: "The "for
 * video" needs to be out of the 3 dot dropdown and into the left panel for
 * easier access"; until then it was the ⋮'s first row, as he asked on 3 Dec).
 * A guest's thumbnails stay on the video they came from, so a guest has none.
 */
function ForVideoCard() {
  const { open, videos, setVideoFor, busy } = useThumbnails()
  const guest = useProjectGuest() !== null
  if (!open || guest) return null
  return (
    <ThumbnailCard
      icon={<ClapperboardIcon />}
      title="For video"
      description={
        open.video_id
          ? "This frame, ideas, languages and the star use this video."
          : "Pick a video to take its frames and star it as its picture."
      }
    >
      <Label htmlFor="thumbnail-for-video" className="sr-only">
        For video
      </Label>
      <Select
        value={open.video_id ?? NO_VIDEO}
        disabled={busy !== null || videos === null}
        onValueChange={(next) => void setVideoFor(next === NO_VIDEO ? null : next)}
      >
        <SelectTrigger id="thumbnail-for-video" className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_VIDEO}>None</SelectItem>
          {(videos ?? []).map((video) => (
            <SelectItem key={video.id} value={video.id}>
              {video.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </ThumbnailCard>
  )
}

/** The None row's value in For video; a video id is never this. */
const NO_VIDEO = "none"

/**
 * The open thumbnail's versions, newest first, with the star when it is for a
 * video (part 7): only that video's, or for a thumbnail for no video only the
 * versions made from it (thumbnailGroupOf; Tyler, 9 Dec 2026).
 */
function Versions() {
  const { projectId, list, videos, loadError, open, video, openThumbnail, replaceRow, removeRow, run } = useThumbnails()
  const [deleting, setDeleting] = React.useState<string | null>(null)
  // Sending to Promo is the owner's, so a guest from Project has no button (part 10).
  const guest = useProjectGuest() !== null
  const [sending, setSending] = React.useState<PromoSendTarget | null>(null)
  if (loadError) return <p className="text-sm text-muted-foreground">{loadError}</p>
  if (!list) return <LoadingRow label="Loading the thumbnails" />
  if (!list.length) {
    return (
      <p className="text-sm text-muted-foreground">
        No thumbnail yet. The + at the top of this panel makes one.
      </p>
    )
  }
  // Each tile's video and its name as the project's lists say it ("Frame rate check thumbnail", "Wide thumbnail 2"),
  // numbered across the whole project as every list numbers them.
  const videoName = (videoId: string | null) => (videoId ? (videos?.find((one) => one.id === videoId)?.name ?? null) : null)
  const named = new Map(
    nameThumbnails(
      list.map((row) => ({
        id: row.id,
        projectId,
        title: row.title,
        shape: row.shape,
        videoName: videoName(row.video_id),
        createdAt: new Date(row.created_at),
      }))
    ).map((one) => [one.id, one.name])
  )
  // Opened for a video with no thumbnail yet, none is open and the card lists that video's, which is none.
  const shown = open ? thumbnailGroupOf(list, open) : video ? [] : list
  if (!shown.length) {
    return (
      <p className="text-sm text-muted-foreground">
        {video ? `No thumbnail for ${video.name} yet.` : "No thumbnail open."} The + at the top of this panel makes one.
      </p>
    )
  }
  return (
    <ThumbnailCard
      icon={<GalleryHorizontalIcon />}
      title="Versions"
      description={
        open?.video_id
          ? "This video's thumbnails. A starred one is its picture and export cover."
          : "This thumbnail and the versions made from it."
      }
    >
      <ul className="grid grid-cols-2 gap-2">
        {shown.map((row) => (
          <li key={row.id} className="group relative grid content-start gap-1">
            <button
              type="button"
              onClick={() => openThumbnail(row.id)}
              aria-label={`Open ${named.get(row.id) ?? "the thumbnail"}`}
              aria-current={row.id === open?.id || undefined}
              className={cn(
                "block w-full overflow-hidden rounded-md border",
                // The open one carries the editor's picked ring, as a picked text look does, clear in light and dark.
                row.id === open?.id ? "ring-2 ring-foreground ring-offset-2 ring-offset-background" : "hover:opacity-90"
              )}
            >
              <FittedPreview
                design={{ shape: row.shape, backgroundColor: row.background_color, layers: row.layers }}
                filterKey={`version-${row.id}`}
              />
            </button>
            {/* Its name, so two alike versions can be told apart (Polish/07 Part 7); every tile shares one video now. */}
            <span className="line-clamp-2 text-xs leading-snug break-words text-muted-foreground">{named.get(row.id)}</span>
            <div className="absolute top-1 right-1 flex gap-1">
              {/* The star makes it its video's picture, so a thumbnail for no video has none. */}
              {row.video_id ? (
              <Hint label={row.is_main ? "Take the star off" : "Make it the main one"}>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="secondary"
                  aria-label={row.is_main ? "Take the star off" : "Make it the main one"}
                  aria-pressed={row.is_main}
                  onClick={() =>
                    void run(row.is_main ? "Taking the star off…" : "Making it the main one…", async () => {
                      replaceRow(await starThumbnail(row.id, !row.is_main))
                    })
                  }
                >
                  <StarIcon className={cn(row.is_main && "fill-current")} />
                </Button>
              </Hint>
              ) : null}
              {guest ? null : (
                <Hint label="Add to project">
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="secondary"
                    aria-label="Add this thumbnail to a project"
                    onClick={() =>
                      setSending({
                        name: row.title || "This thumbnail",
                        kind: "picture",
                        thumbnailIds: [row.id],
                        sourceProjectId: projectId,
                      })
                    }
                  >
                    <SendIcon />
                  </Button>
                </Hint>
              )}
              <Hint label="Delete">
                <Button
                  type="button"
                  size="icon-xs"
                  variant="secondary"
                  aria-label="Delete this thumbnail"
                  onClick={() => setDeleting(row.id)}
                >
                  <Trash2Icon />
                </Button>
              </Hint>
            </div>
          </li>
        ))}
      </ul>
      {sending ? <SendToPromoDialog target={sending} onClose={() => setSending(null)} /> : null}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(next) => !next && setDeleting(null)}
        title="Delete this thumbnail?"
        description="It goes for good. A starred one takes its picture out of the media library too."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          const id = deleting
          if (!id) return
          setDeleting(null)
          await run("Deleting…", async () => {
            await removeThumbnail(id)
            removeRow(id)
          })
        }}
      />
    </ThumbnailCard>
  )
}

/** Ideas from the whole video, and making one (part 16). Only for a thumbnail for a video. */
function IdeasCard() {
  const { run, busy, tries, model, addVersion, open, video } = useThumbnails()
  const videoId = video?.id
  // Kept with the video they came from, so another video's ideas never show under this one.
  const [asked, setAsked] = React.useState<{ videoId: string; ideas: ThumbnailIdea[] } | null>(null)
  const ideas = asked && asked.videoId === videoId ? asked.ideas : null
  if (!videoId || !video) return null
  const frames = Math.min(60, Math.ceil(video.durationMs / 5_000) + 1)
  const shape: ThumbnailShape = open?.shape ?? "wide"
  return (
    // The price is said in the card's line, not on the button, which ran past the narrowest panel at 1280
    // (polish batch 15; the same move as Polish/04 Part 2).
    <ThumbnailCard
      icon={<LightbulbIcon />}
      title="Ideas from the video"
      description={`Reads the script, the transcript and a frame every 5 seconds, for ${formatAiEstimate(ideasCostCents(frames, 8_000))}.`}
    >
      <Button
        type="button"
        variant="outline"
        disabled={busy !== null}
        onClick={() =>
          void run("Reading the video…", async () => {
            setAsked({ videoId, ideas: await askForIdeas(videoId) })
          })
        }
      >
        <LightbulbIcon />
        {ideas ? "Three more ideas" : "Three ideas"}
      </Button>
      {ideas?.map((idea, index) => (
        <div key={index} className="grid gap-1.5 rounded-md border bg-background p-2">
          <p className="text-sm font-semibold">{idea.words}</p>
          <p className="text-xs text-muted-foreground">
            At {formatClock(idea.atMs)} · {idea.expression} · {idea.background}
          </p>
          <Button
            type="button"
            size="sm"
            disabled={busy !== null}
            onClick={() =>
              void run(`Making ${tries} ${tries === 1 ? "version" : "versions"}…`, async () => {
                const rows = await makeThumbnailIdea({ videoId, shape, idea, model, tries })
                for (const row of rows.reverse()) addVersion(row)
              })
            }
          >
            <WandSparklesIcon />
            Make it · {formatCents(aiUnitCostCents(model, tries))}
          </Button>
        </div>
      ))}
    </ThumbnailCard>
  )
}

/** A button per language copy of the video (part 24). Only for a thumbnail for a video. */
function LanguagesCard() {
  const { open, run, busy, list, video } = useThumbnails()
  const videoId = video?.id ?? null
  const writer = useWriter()
  // Kept with the video they were read for, so another video's copies never show under this one.
  const [read, setRead] = React.useState<{ videoId: string; copies: { id: string; language: string | null }[] } | null>(null)
  const copies = read && read.videoId === videoId ? read.copies : []
  React.useEffect(() => {
    if (!videoId) return
    let live = true
    listLanguageCopies(videoId)
      .then((rows) => live && setRead({ videoId, copies: rows }))
      .catch(() => live && setRead({ videoId, copies: [] }))
    return () => {
      live = false
    }
  }, [videoId])
  // The language just made, said under the buttons, since the copy itself is on another video (Part 33).
  const [made, setMade] = React.useState<{ videoId: string; language: string } | null>(null)
  const main = list?.find((row) => row.is_main && row.shape === open?.shape && row.video_id === videoId) ?? open
  if (!copies.length || !main) return null
  return (
    <ThumbnailCard icon={<LanguagesIcon />} title="Other languages" description="Copies the main thumbnail onto the language copy with its words translated.">
      {copies.map((copy) => (
        <Button
          key={copy.id}
          type="button"
          variant="outline"
          disabled={busy !== null}
          onClick={() =>
            void run(`Translating into ${copy.language}…`, async () => {
              setMade(null)
              await translateThumbnailTo(main.id, copy.id)
              if (videoId) setMade({ videoId, language: copy.language ?? "the language" })
            })
          }
        >
          <LanguagesIcon />
          {withEstimate(`Make it in ${copy.language ?? "the copy's language"}`, writer ? writerCostCents(writer, 1_200, 600) : null)}
        </Button>
      ))}
      {made && made.videoId === videoId ? (
        <p role="status" className="text-xs text-muted-foreground">
          Made on the {made.language} copy. Open that video to see it.
        </p>
      ) : null}
    </ThumbnailCard>
  )
}
