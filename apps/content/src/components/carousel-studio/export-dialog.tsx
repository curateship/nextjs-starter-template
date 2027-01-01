import * as React from "react"
import { Link } from "@tanstack/react-router"
import {
  DownloadIcon,
  FileTextIcon,
  FilmIcon,
  Loader2Icon,
  SparklesIcon,
} from "lucide-react"

import { textLinkClassName } from "@/components/content-app/text-link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { NumberField } from "@/components/ui/number-field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { LengthCounter } from "@/components/video-assets/length-counter"
import { SteadyLabel } from "@/components/video-assets/steady-label"
import { loadMusicShelf } from "@/lib/api/video/music"
import { isBoolean, isNumber, isString, keptKey, oneOf, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import { showErrorToast } from "@/lib/toast/error-toast"
import {
  CAROUSEL_VIDEO_SECONDS,
  type CarouselVideoTransition,
} from "@/lib/video/carousel-schema"

/** What Export makes: the ZIP of slides, the PDF beside it, or a video. */
export type CarouselExportKind = "zip" | "pdf" | "video"

/**
 * The slideshow that goes into the project's Archive beside the carousel, a
 * slide every 3 seconds, with this track or none; null for none.
 */
export type CarouselSlideshow = { soundId: string | null } | null

export type CarouselVideoOptions = {
  secondsPerSlide: number
  transition: CarouselVideoTransition
  music?: { mediaId: string; sourceDurationMs: number }
}

const TRANSITIONS: { id: CarouselVideoTransition; label: string }[] = [
  { id: "cut", label: "Cut" },
  { id: "fade", label: "Fade" },
  { id: "slide", label: "Slide" },
]

const NO_MUSIC = "none"

/** What this carousel was last exported as, kept in this browser (coming-back.md). */
type ExportPicks = {
  kind: CarouselExportKind
  seconds: number
  transition: CarouselVideoTransition
  musicId: string
  slideshow: boolean
}

const START_PICKS: ExportPicks = {
  kind: "zip",
  seconds: CAROUSEL_VIDEO_SECONDS.start,
  transition: "fade",
  musicId: NO_MUSIC,
  slideshow: false,
}

const isKind = oneOf<CarouselExportKind>(["zip", "pdf", "video"])
const isTransition = oneOf(TRANSITIONS.map((option) => option.id))

function isExportPicks(value: unknown): value is ExportPicks {
  if (typeof value !== "object" || value === null) return false
  const picks = value as Record<keyof ExportPicks, unknown>
  return (
    isKind(picks.kind) &&
    isNumber(picks.seconds) &&
    picks.seconds >= CAROUSEL_VIDEO_SECONDS.min &&
    picks.seconds <= CAROUSEL_VIDEO_SECONDS.max &&
    isTransition(picks.transition) &&
    isString(picks.musicId) &&
    isBoolean(picks.slideshow)
  )
}

type MusicFile = { id: string; name: string; url: string }

async function loadMusic(): Promise<MusicFile[]> {
  const files = await loadMusicShelf()
  return files.map((file) => ({ id: file.id, name: file.original_name, url: file.url }))
}

/**
 * The Export window (workspace/docs/carousel-exports.md,
 * workspace/docs/carousel-video.md): the slides as a ZIP, the same slides as
 * a PDF for LinkedIn, or a video made from them, plus the post caption, which
 * AI can write from the slides.
 */
export function CarouselExportDialog({
  carouselId,
  open,
  onOpenChange,
  slideCount,
  videoSlides,
  caption,
  busy,
  writingCaption,
  error,
  madeVideo,
  onUpdateCaption,
  onWriteCaption,
  onExport,
}: {
  carouselId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  slideCount: number
  /** How many slides hold a clip; they come out as MP4s. */
  videoSlides: number
  caption: string
  busy: boolean
  writingCaption: boolean
  error: string | null
  /** The video Make the video just made, a draft in the project. */
  madeVideo: { projectId: string; videoId: string } | null
  onUpdateCaption: (caption: string) => void
  onWriteCaption: () => void
  onExport: (kind: CarouselExportKind, video: CarouselVideoOptions, slideshow: CarouselSlideshow) => void
}) {
  // `slideshow`: one beside the slides or PDF in the project's Archive (Tyler, 27 Nov 2026: "Carousel lands in Archive").
  const [picks, setPicks] = useKept(
    keptKey("carousel-export", useKeptOwner(), carouselId),
    START_PICKS,
    isExportPicks
  )
  const { kind, seconds, transition, slideshow } = picks
  const pick = (next: Partial<ExportPicks>) => setPicks((current) => ({ ...current, ...next }))
  // Reading the music's length before the video is queued.
  const [measuring, setMeasuring] = React.useState(false)
  const [music, setMusic] = React.useState<MusicFile[] | null>(null)
  // A track deleted since it was picked is No music.
  const musicId = !music || music.some((file) => file.id === picks.musicId) ? picks.musicId : NO_MUSIC

  React.useEffect(() => {
    if (!open || (kind !== "video" && !slideshow) || music) return
    let active = true
    loadMusic()
      .then((files) => {
        if (active) setMusic(files)
      })
      .catch(() => {
        if (!active) return
        setMusic([])
        showErrorToast("Your music shelf could not be loaded, so only No music is offered.")
      })
    return () => {
      active = false
    }
  }, [kind, music, open, slideshow])

  /** The picked track, or undefined for No music. The shelf is read first when a kept track is pressed before it is here. */
  async function pickedTrack() {
    if (musicId === NO_MUSIC) return undefined
    if (music) return music.find((file) => file.id === musicId)
    setMeasuring(true)
    try {
      const files = await loadMusic()
      setMusic(files)
      return files.find((file) => file.id === musicId)
    } finally {
      setMeasuring(false)
    }
  }

  async function handleExport() {
    const needsMusic = kind === "video" || slideshow
    let track: MusicFile | undefined
    try {
      track = needsMusic ? await pickedTrack() : undefined
    } catch {
      showErrorToast("Your music shelf could not be loaded. Try again, or pick No sound.")
      return
    }
    if (kind !== "video") {
      onExport(kind, { secondsPerSlide: seconds, transition }, slideshow ? { soundId: track?.id ?? null } : null)
      return
    }
    if (!track) {
      onExport("video", { secondsPerSlide: seconds, transition }, null)
      return
    }
    setMeasuring(true)
    const durationMs = await soundLength(track.url)
    setMeasuring(false)
    if (!durationMs) {
      showErrorToast(
        `${track.name} could not be read, so the video was not made. Pick another track or No music.`
      )
      return
    }
    onExport(
      "video",
      {
        secondsPerSlide: seconds,
        transition,
        music: { mediaId: track.id, sourceDurationMs: durationMs },
      },
      null
    )
  }

  const working = busy || measuring

  const label =
    kind === "pdf" ? "Download PDF" : kind === "video" ? "Make the video" : "Export slides"
  const Icon = kind === "pdf" ? FileTextIcon : kind === "video" ? FilmIcon : DownloadIcon

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!working) onOpenChange(nextOpen)
      }}
    >
      <DialogContent variant="admin" className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Export carousel</DialogTitle>
          <DialogDescription>
            Every export goes into this project's Content, with the PDF when you
            pick PDF for LinkedIn. A video is a draft of the project.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Card size="sm">
            <CardHeader>
              <CardTitle>Format</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <Tabs value={kind} onValueChange={(value) => pick({ kind: value as CarouselExportKind })}>
                <TabsList>
                  <TabsTrigger value="zip">Slides</TabsTrigger>
                  <TabsTrigger value="pdf">PDF for LinkedIn</TabsTrigger>
                  <TabsTrigger value="video">Video</TabsTrigger>
                </TabsList>
              </Tabs>
              <p className="text-sm text-muted-foreground">
                {kind === "zip"
                  ? `${slideCount} ${slideCount === 1 ? "slide" : "slides"} in one ZIP, each a full-size PNG${videoSlides ? `, or an MP4 for the ${videoSlides} with a clip` : ""}, plus caption.txt.`
                  : kind === "pdf"
                    ? `One PDF, one slide to a page, which is how LinkedIn takes a carousel.${videoSlides ? " A video slide shows its first frame." : ""}`
                    : "A 9:16 video with every slide in turn, made as a draft of this project you can still change, and exported like any video."}
              </p>
              {kind !== "video" ? (
                <div className="flex items-center gap-2">
                  <Checkbox id="carousel-export-slideshow" checked={slideshow} onCheckedChange={(value) => pick({ slideshow: value === true })} />
                  <Label htmlFor="carousel-export-slideshow">Also a slideshow video in Content, a slide every 3 seconds</Label>
                </div>
              ) : null}
              {kind !== "video" && slideshow ? (
                <div className="grid gap-2">
                  <FieldLabel htmlFor="carousel-export-slideshow-sound">Slideshow sound</FieldLabel>
                  <Select value={musicId} onValueChange={(value) => pick({ musicId: value })}>
                    <SelectTrigger id="carousel-export-slideshow-sound">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_MUSIC}>No sound</SelectItem>
                      {(music ?? []).map((file) => (
                        <SelectItem key={file.id} value={file.id}>
                          {file.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}
              {kind === "video" ? (
                <div className="grid gap-4">
                  <NumberField
                    id="carousel-video-seconds"
                    label="Seconds each slide stays up"
                    hint="A slide with a clip plays for the clip's own length, up to a minute."
                    value={seconds}
                    min={CAROUSEL_VIDEO_SECONDS.min}
                    max={CAROUSEL_VIDEO_SECONDS.max}
                    onChange={(value) => pick({ seconds: value })}
                  />
                  <div className="grid gap-2">
                    <FieldLabel hint="Fade and Slide blend half a second across each change, so the video runs no longer for them.">
                      Between slides
                    </FieldLabel>
                    <Tabs
                      value={transition}
                      onValueChange={(value) => pick({ transition: value as CarouselVideoTransition })}
                    >
                      <TabsList>
                        {TRANSITIONS.map((option) => (
                          <TabsTrigger key={option.id} value={option.id}>
                            {option.label}
                          </TabsTrigger>
                        ))}
                      </TabsList>
                    </Tabs>
                  </div>
                  <div className="grid gap-2">
                    <FieldLabel htmlFor="carousel-video-music" hint="Tracks on your music shelf, from the video editor's Music panel.">
                      Music
                    </FieldLabel>
                    <Select value={musicId} onValueChange={(value) => pick({ musicId: value })}>
                      <SelectTrigger id="carousel-video-music">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NO_MUSIC}>No music</SelectItem>
                        {(music ?? []).map((file) => (
                          <SelectItem key={file.id} value={file.id}>
                            {file.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {`${slideCount} ${slideCount === 1 ? "slide" : "slides"} at ${seconds} seconds is ${slideCount * seconds} seconds${videoSlides ? ", plus however long the clips run past that" : ""}.`}
                  </p>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardTitle>Post caption</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="grid gap-2">
                <FieldLabel htmlFor="carousel-export-caption">
                  Saved as caption.txt and shown under a shared link
                </FieldLabel>
                <Textarea
                  id="carousel-export-caption"
                  value={caption}
                  maxLength={2_200}
                  rows={1}
                  disabled={working || writingCaption}
                  onChange={(event) => onUpdateCaption(event.target.value)}
                />
                <LengthCounter length={caption.length} max={2_200} />
              </div>
              <div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={working || writingCaption}
                  onClick={onWriteCaption}
                >
                  {writingCaption ? (
                    <Loader2Icon className="animate-spin" />
                  ) : (
                    <SparklesIcon />
                  )}
                  <SteadyLabel busy={writingCaption} idle="Write it with AI" working="Writing…" />
                </Button>
              </div>
            </CardContent>
          </Card>

          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          {madeVideo ? (
            <p role="status" className="text-sm text-muted-foreground">
              Made as a draft.{" "}
              <Link to="/admin/video-editor/$projectId" params={{ projectId: madeVideo.projectId }} search={{ video: madeVideo.videoId }} className={textLinkClassName}>
                Open it
              </Link>
            </p>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={working}
            onClick={() => onOpenChange(false)}
          >
            {madeVideo ? "Close" : "Cancel"}
          </Button>
          <Button type="button" disabled={working} onClick={() => void handleExport()}>
            {working ? <Loader2Icon className="size-4 animate-spin" /> : <Icon className="size-4" />}
            <SteadyLabel
              busy={working}
              idle={label}
              working={kind === "video" ? "Making…" : "Exporting…"}
            />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const SOUND_LENGTH_WAIT_MS = 5_000

/**
 * A sound file's length in milliseconds, read by the browser, or null when it
 * cannot be read within five seconds.
 */
function soundLength(url: string) {
  return new Promise<number | null>((resolve) => {
    const audio = new Audio()
    const timer = window.setTimeout(() => done(null), SOUND_LENGTH_WAIT_MS)
    function done(value: number | null) {
      window.clearTimeout(timer)
      audio.onloadedmetadata = null
      audio.onerror = null
      audio.removeAttribute("src")
      resolve(value)
    }
    audio.preload = "metadata"
    audio.onloadedmetadata = () =>
      done(Number.isFinite(audio.duration) && audio.duration > 0 ? Math.round(audio.duration * 1000) : null)
    audio.onerror = () => done(null)
    audio.src = url
  })
}
