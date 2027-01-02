import * as React from "react"
import { isString, keptKey, oneOf, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import { Loader2Icon, SparklesIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"
import {
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { FormDialog } from "@/components/ui/form-dialog"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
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
import {
  createCarousel,
  createFromTemplate,
  getCarouselErrorMessage,
  listCarouselTemplates,
  writeCarouselWithAi,
  type CarouselFormat,
  type CarouselItem,
  type CarouselSource,
} from "@/lib/api/video/carousels"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { CAROUSEL_FORMATS } from "@/lib/video/carousel-schema"
import {
  CAROUSEL_SLIDE_COUNT,
  CAROUSEL_SOURCE_KINDS,
  type CarouselSourceKind,
} from "@/lib/video/carousel-writing"
import { plural } from "@/lib/format/plural"
import { DisabledReason } from "@/components/ui/disabled-reason"
import { ErrorRow } from "@/components/ui/error-row"
import { LengthCounter } from "@/components/video-assets/length-counter"
import { SteadyLabel } from "@/components/video-assets/steady-label"
import { listVideos } from "@/lib/api/video/project-videos"
import { cn } from "@/lib/utils"

type Start = "blank" | "template" | "ai"

/** Each source, with the shorter word Content's narrow popover shows so the four fit on one row. */
const SOURCES: { id: CarouselSourceKind; label: string; short: string }[] = [
  { id: "topic", label: "A topic", short: "Topic" },
  { id: "notes", label: "Notes", short: "Notes" },
  { id: "video", label: "A video", short: "Video" },
  { id: "link", label: "A web link", short: "Web link" },
]

/**
 * New carousel, in one project: blank, copied from one of your templates, or
 * written by AI from a topic, notes, one of the project's videos or a web page
 * (workspace/docs/carousel-templates.md, carousel-writing.md). Tyler,
 * 20 Oct 2026: templates are offered here and nowhere else. The project's own
 * templates are offered first (part 23 of the projects task).
 *
 * The carousel editor's Carousels tab opens it as a window
 * (`NewCarouselDialog`); Content's Add opens it as a popover under the button,
 * as Create video's is (`NewCarouselPopover`; Tyler, 27 Nov 2026: "I can
 * create a video, now I want to be able to create a carousels").
 */
export function NewCarouselDialog({
  open,
  carouselProjectId,
  onClose,
  onCreated,
}: {
  open: boolean
  /** The project the new carousel goes in. */
  carouselProjectId: string
  onClose: () => void
  onCreated: (carousel: CarouselItem) => void
}) {
  // Mounted only while open, so every opening starts from a clean form.
  return open ? (
    <NewCarouselForm frame="dialog" carouselProjectId={carouselProjectId} onClose={onClose} onCreated={onCreated} />
  ) : null
}

/**
 * New carousel as a popover under the button it is given, which only places
 * it (`children`), as Create video's popover sits under Add.
 */
export function NewCarouselPopover({
  carouselProjectId,
  startTopic,
  open,
  onOpenChange,
  align = "end",
  onCreated,
  children,
}: {
  carouselProjectId: string
  /** What Write it with AI's topic starts as: the project's description. */
  startTopic?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  align?: "start" | "end"
  onCreated: (carousel: CarouselItem) => Promise<void> | void
  children: React.ReactNode
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      {/* A box of its own to sit under, since a menu's button may draw no element it can measure. */}
      <PopoverAnchor className="inline-flex">{children}</PopoverAnchor>
      {/* As wide as New project's and Create video's popovers (Tyler, 28 Nov 2026: "reduce popover width"). */}
      <PopoverContent side="bottom" align={align} className="w-80 max-w-[calc(100vw-1rem)]">
        {/* Mounted only while open, so each opening starts blank. */}
        {open ? (
          <NewCarouselForm
            frame="popover"
            carouselProjectId={carouselProjectId}
            startTopic={startTopic}
            onClose={() => onOpenChange(false)}
            onCreated={onCreated}
          />
        ) : null}
      </PopoverContent>
    </Popover>
  )
}

function NewCarouselForm({
  frame,
  carouselProjectId,
  startTopic = "",
  onClose,
  onCreated,
}: {
  frame: "dialog" | "popover"
  carouselProjectId: string
  startTopic?: string
  onClose: () => void
  onCreated: (carousel: CarouselItem) => Promise<void> | void
}) {
  // How you start, and a half-typed topic, come back on the next opening (coming-back.md).
  const owner = useKeptOwner()
  const [start, setStart] = useKept<Start>(keptKey("new-carousel-start", owner), "blank", oneOf(["blank", "template", "ai"]))
  const [name, setName] = React.useState("")
  const [templates, setTemplates] = React.useState<CarouselItem[] | null>(null)
  const [templatesError, setTemplatesError] = React.useState<string | null>(null)
  const [templatesTry, setTemplatesTry] = React.useState(0)
  const [templateId, setTemplateId] = React.useState<string | null>(null)
  const [source, setSource] = useKept<CarouselSourceKind>(
    keptKey("new-carousel-source", owner),
    "topic",
    oneOf(CAROUSEL_SOURCE_KINDS)
  )
  // A topic handed in wins over a kept one, and is not kept over it until typed into.
  const [keptWords, setWords, forgetWords] = useKept(keptKey("new-carousel-words", owner), "", isString)
  const [typed, setTyped] = React.useState(false)
  const words = startTopic && !typed ? startTopic.slice(0, 300) : keptWords
  const [link, setLink] = React.useState("")
  const [videos, setVideos] = React.useState<{ id: string; name: string }[] | null>(null)
  const [videosError, setVideosError] = React.useState<string | null>(null)
  const [videosTry, setVideosTry] = React.useState(0)
  const [videoId, setVideoId] = React.useState<string | null>(null)
  const [slideCount, setSlideCount] = React.useState<number>(
    CAROUSEL_SLIDE_COUNT.start
  )
  const [format, setFormat] = React.useState<CarouselFormat>("4:5")
  const [saving, setSaving] = React.useState(false)
  const nameRef = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => {
    let active = true
    listCarouselTemplates(carouselProjectId)
      .then((loaded) => {
        if (active) setTemplates(loaded)
      })
      .catch((error) => {
        if (!active) return
        setTemplatesError(getCarouselErrorMessage(error))
      })
    return () => {
      active = false
    }
  }, [carouselProjectId, templatesTry])

  // The project's own videos, for the Video select: a carousel is written from
  // its own project's script (Tyler, 27 Nov 2026: "Merge Carousels into projects").
  const wantVideos = start === "ai" && source === "video"
  React.useEffect(() => {
    if (!wantVideos || videos) return
    let active = true
    listVideos({ projectId: carouselProjectId })
      .then((loaded) => {
        if (active) setVideos(loaded.videos.map((video) => ({ id: video.id, name: video.name })))
      })
      .catch((error) => {
        if (active) setVideosError(getCarouselErrorMessage(error))
      })
    return () => {
      active = false
    }
  }, [carouselProjectId, videos, videosTry, wantVideos])

  function aiSource(): CarouselSource | null {
    if (source === "video") return videoId ? { kind: "video", videoId } : null
    if (source === "link") return link.trim() ? { kind: "link", url: link.trim() } : null
    return words.trim() ? { kind: source, text: words.trim() } : null
  }

  async function handleCreate() {
    if (start !== "ai" && !name.trim()) {
      showErrorToast("A carousel needs a name.")
      nameRef.current?.focus()
      return
    }
    if (start === "template" && !templateId) {
      showErrorToast("Pick a template to start from.")
      return
    }
    const fromAi = start === "ai" ? aiSource() : null
    if (start === "ai" && !fromAi) {
      showErrorToast(
        source === "video"
          ? "Pick the video whose script to work from."
          : source === "link"
            ? "Paste the address of the page to work from."
            : "Write what the carousel is about first."
      )
      return
    }
    setSaving(true)
    try {
      const created =
        start === "template" && templateId
          ? await createFromTemplate(carouselProjectId, templateId, name)
          : fromAi
            ? await writeCarouselWithAi(carouselProjectId, fromAi, slideCount, format)
            : await createCarousel(carouselProjectId, name, format)
      dismissErrorToast()
      forgetWords()
      await onCreated(created)
      onClose()
    } catch (error) {
      showErrorToast(getCarouselErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  const hasTemplates = Boolean(templates?.length)
  const dirty = Boolean(name.trim() || (words.trim() && words !== startTopic.slice(0, 300)) || link.trim() || videoId)

  const popover = frame === "popover"
  // In a popover the tabs share its width: at their own widths the three of "Start from" are wider than it.
  const tabsClass = popover ? "w-full" : undefined
  // In the narrow popover every tab gives way rather than pushing the fields past its edge.
  const triggerClass = popover ? "min-w-0 flex-1 px-1.5" : undefined
  const fields = (
    <>
              <Section popover={popover} title="Start from">
                  <Tabs value={start} onValueChange={(value) => setStart(value as Start)}>
                    <TabsList className={tabsClass}>
                      <TabsTrigger value="blank" className={triggerClass}>Blank</TabsTrigger>
                      {/* There from the start, greyed while the templates load, so
                          the tabs never jump; gone only once there are none. */}
                      {templates === null && !templatesError ? (
                        <DisabledReason disabled reason="Your templates are still loading.">
                          <TabsTrigger value="template" className={triggerClass} disabled>
                            A template
                          </TabsTrigger>
                        </DisabledReason>
                      ) : hasTemplates || templatesError ? (
                        <TabsTrigger value="template" className={triggerClass}>A template</TabsTrigger>
                      ) : null}
                      <TabsTrigger value="ai" className={triggerClass}>Write it with AI</TabsTrigger>
                    </TabsList>
                  </Tabs>

                  {start !== "ai" ? (
                    <div className="grid gap-2">
                      <FieldLabel htmlFor="new-carousel-name">Carousel name</FieldLabel>
                      <Input
                        id="new-carousel-name"
                        ref={nameRef}
                        autoFocus={popover}
                        value={name}
                        maxLength={200}
                        placeholder="Five ways to improve your hook"
                        onChange={(event) => setName(event.target.value)}
                      />
                    </div>
                  ) : null}

                  {start === "blank" ? (
                    <div className="grid gap-2">
                      <FieldLabel>Shape</FieldLabel>
                      <Tabs value={format} onValueChange={(value) => setFormat(value as CarouselFormat)}>
                        <TabsList className={tabsClass}>
                          {CAROUSEL_FORMATS.map((option) => (
                            <TabsTrigger key={option} value={option} className={triggerClass}>
                              {option}
                            </TabsTrigger>
                          ))}
                        </TabsList>
                      </Tabs>
                    </div>
                  ) : null}

                  {start === "template" ? (
                    templates === null && templatesError ? (
                      <ErrorRow
                        message={templatesError}
                        onRetry={() => {
                          setTemplatesError(null)
                          setTemplatesTry((count) => count + 1)
                        }}
                      />
                    ) : templates === null ? (
                      <LoadingRow label="Reading the templates" />
                    ) : (
                      <div role="radiogroup" aria-label="Template" className="grid gap-2">
                        {templates.map((template, index) => {
                          // This project's templates come first, under their own heading.
                          const ours = template.carousel_project_id === carouselProjectId
                          const before = templates[index - 1]
                          const heading =
                            index === 0
                              ? ours
                                ? "In this project"
                                : "Your templates"
                              : !ours && before?.carousel_project_id === carouselProjectId
                                ? "Other projects"
                                : null
                          const on = templateId === template.id
                          return (
                            <React.Fragment key={template.id}>
                            {heading ? (
                              <span className="pt-1 text-xs font-medium text-muted-foreground">{heading}</span>
                            ) : null}
                            <button
                              type="button"
                              role="radio"
                              aria-checked={on}
                              onClick={() => setTemplateId(template.id)}
                              className={cn(
                                "flex items-center gap-3 rounded-md border p-2 text-left text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                                on && "border-primary bg-muted"
                              )}
                            >
                              <span className="grid size-9 flex-none place-items-center overflow-hidden rounded bg-muted">
                                {template.thumbnail_url ? (
                                  <img
                                    src={template.thumbnail_url}
                                    alt=""
                                    className="size-full object-cover"
                                  />
                                ) : null}
                              </span>
                              <span className="min-w-0 flex-1 truncate font-medium">
                                {template.name}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {template.slide_count} {plural(template.slide_count, "slide")} ·{" "}
                                {template.format}
                              </span>
                            </button>
                            </React.Fragment>
                          )
                        })}
                      </div>
                    )
                  ) : null}
              </Section>

              {start === "ai" ? (
                <Section popover={popover} title="What to write from">
                    <Tabs
                      value={source}
                      onValueChange={(value) => setSource(value as CarouselSourceKind)}
                    >
                      <TabsList className={tabsClass}>
                        {SOURCES.map((option) => (
                          <TabsTrigger key={option.id} value={option.id} className={triggerClass}>
                            {popover ? option.short : option.label}
                          </TabsTrigger>
                        ))}
                      </TabsList>
                    </Tabs>
                    {source === "topic" ? (
                      <div className="grid gap-2">
                        <FieldLabel htmlFor="new-carousel-topic">Topic</FieldLabel>
                        <Input
                          id="new-carousel-topic"
                          value={words}
                          maxLength={300}
                          placeholder="5 mistakes new runners make"
                          onChange={(event) => {
                            setTyped(true)
                            setWords(event.target.value)
                          }}
                        />
                      </div>
                    ) : source === "notes" ? (
                      <div className="grid gap-2">
                        <FieldLabel htmlFor="new-carousel-notes">Notes</FieldLabel>
                        <Textarea
                          id="new-carousel-notes"
                          value={words}
                          rows={1}
                          maxLength={20_000}
                          placeholder="Paste a paragraph or your notes"
                          onChange={(event) => {
                            setTyped(true)
                            setWords(event.target.value)
                          }}
                        />
                        <LengthCounter length={words.length} max={20_000} />
                      </div>
                    ) : source === "video" ? (
                      <div className="grid gap-2">
                        <FieldLabel
                          htmlFor="new-carousel-video"
                          hint="One of this project's videos: the words of its voiceovers, or the words on its timeline when it has none. The carousel remembers the video it was made from."
                        >
                          Video
                        </FieldLabel>
                        {videos === null && videosError ? (
                          <ErrorRow
                            message={videosError}
                            onRetry={() => {
                              setVideosError(null)
                              setVideosTry((count) => count + 1)
                            }}
                          />
                        ) : videos === null ? (
                          <LoadingRow label="Loading videos" />
                        ) : !videos.length ? (
                          <p className="text-sm text-muted-foreground">No videos in this project yet.</p>
                        ) : (
                          <Select value={videoId ?? undefined} onValueChange={setVideoId}>
                            <SelectTrigger id="new-carousel-video" className="w-full">
                              <SelectValue placeholder="Pick a video" />
                            </SelectTrigger>
                            <SelectContent>
                              {videos.map((video) => (
                                <SelectItem key={video.id} value={video.id}>
                                  {video.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      </div>
                    ) : (
                      <div className="grid gap-2">
                        <FieldLabel
                          htmlFor="new-carousel-link"
                          hint="A public https page, such as an article. Its words are read once to write the slides."
                        >
                          Web link
                        </FieldLabel>
                        <Input
                          id="new-carousel-link"
                          type="url"
                          value={link}
                          maxLength={2_048}
                          placeholder="https://"
                          onChange={(event) => setLink(event.target.value)}
                        />
                      </div>
                    )}
                </Section>
              ) : null}

              {start === "ai" ? (
                <Section popover={popover} title="Slides" columns>
                    <NumberField
                      id="new-carousel-slides"
                      label="How many slides"
                      value={slideCount}
                      min={CAROUSEL_SLIDE_COUNT.min}
                      max={CAROUSEL_SLIDE_COUNT.max}
                      onChange={setSlideCount}
                    />
                    <div className="grid gap-2">
                      <FieldLabel>Shape</FieldLabel>
                      <Tabs
                        value={format}
                        onValueChange={(value) => setFormat(value as CarouselFormat)}
                      >
                        <TabsList className={tabsClass}>
                          {CAROUSEL_FORMATS.map((option) => (
                            <TabsTrigger key={option} value={option} className={triggerClass}>
                              {option}
                            </TabsTrigger>
                          ))}
                        </TabsList>
                      </Tabs>
                    </div>
                </Section>
              ) : null}
    </>
  )
  const submitButton = (
              <Button type="submit" disabled={saving} className={frame === "popover" ? "w-full" : undefined}>
                {saving ? (
                  <Loader2Icon className="animate-spin" />
                ) : start === "ai" ? (
                  <SparklesIcon />
                ) : null}
                {start === "ai" ? (
                  <SteadyLabel busy={saving} idle="Write carousel" working="Writing…" />
                ) : (
                  "Create carousel"
                )}
              </Button>
  )

  if (popover) {
    return (
      // It scrolls, which clips whatever passes its edge, so 4px of room inside keeps a focused field's ring
      // whole (Tyler, 28 Nov 2026: "fix the field cut off").
      <form
        className="-m-1 grid max-h-[70vh] grid-cols-[minmax(0,1fr)] gap-4 overflow-y-auto p-1"
        onSubmit={(event) => {
          event.preventDefault()
          void handleCreate()
        }}
      >
        {fields}
        {submitButton}
      </form>
    )
  }

  return (
    <FormDialog
      open
      dirty={dirty}
      busy={saving}
      onClose={() => {
        // Past the "throw away" question, the kept topic goes too.
        forgetWords()
        onClose()
      }}
    >
      {(requestClose) => (
        <DialogContent
          variant="admin"
          className="sm:max-w-lg"
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            nameRef.current?.focus()
          }}
        >
          <DialogHeader>
            <DialogTitle>New carousel</DialogTitle>
            <DialogDescription>
              Start blank, from one of your templates, or have AI write the slides.
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(event) => {
              event.preventDefault()
              void handleCreate()
            }}
          >
            <DialogBody>{fields}</DialogBody>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={requestClose}
              >
                Cancel
              </Button>
              {submitButton}
            </DialogFooter>
          </form>
        </DialogContent>
      )}
    </FormDialog>
  )
}

/** A group of fields: a card with its title in the window, a plain group in the popover. */
function Section({ popover, title, columns = false, children }: { popover: boolean; title: string; columns?: boolean; children: React.ReactNode }) {
  return popover ? (
    <div className="grid gap-4">{children}</div>
  ) : (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className={cn("grid gap-4", columns && "sm:grid-cols-2")}>{children}</CardContent>
    </Card>
  )
}
