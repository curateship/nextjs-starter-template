import * as React from "react"
import { isBoolean, keptKey, oneOf, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import { CheckIcon, DownloadIcon, Loader2Icon, TriangleAlertIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
} from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { exportsChanged } from "@/components/video-editor/exports-changed"
import { isExportActive } from "@/components/video-editor/use-project-exports"
import { RunningExportCard } from "@/components/video-editor/running-export-card"
import {
  cancelExports,
  getExportErrorMessage,
  startExport,
  stopExport,
  type RenderJobSummary,
} from "@/lib/api/video/exports"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { formatFileSize } from "@/lib/format/format-bytes"
import {
  DEFAULT_RENDER_QUALITY,
  estimateExportSeconds,
  EXPORT_SHAPES,
  EXPORT_TITLE_MAX,
  exportEstimateSentence,
  NO_SHAPE_MESSAGE,
  RENDER_QUALITIES,
  RENDER_QUALITY_IDS,
  type RenderFrameRate,
  type RenderQuality,
} from "@/lib/video/render"
import {
  estimateExportBytes,
  exportSizeWords,
  type FootageSize,
} from "@/lib/video/export-size"
import type { AspectRatio, ProjectTimeline } from "@/lib/video/timeline-schema"
import { cn } from "@/lib/utils"
import { formatClock } from "@/lib/video/timeline-utils"
import { previewWarnings } from "@/lib/video/clip-preview"

/**
 * Making the file, in a popover hung from the header's Export button (Tyler,
 * 3 Dec 2026: "Instead of modal. Open export in popover instead").
 *
 * Rendering happens on the server, so closing the popover does not stop it —
 * the editor keeps an eye on it and says when it is done. Opening it again
 * picks the same jobs back up, because what is running is a row in the
 * database rather than something held in this page. The quality picked
 * stays while the editor is open, because this component stays mounted and
 * only the popover's content comes and goes.
 *
 * One press can make the project in several shapes, one file each. A shape
 * that is already on its way is refused by the server, so the button stays
 * pressable while others render.
 */
export function ExportPopover({
  open,
  onOpenChange,
  children,
  anchorClassName = "inline-flex",
  videoId,
  videoName,
  projectAspect,
  projectMs,
  frameRate,
  tracks = [],
  footageSizes = new Map(),
  offer4k = false,
  originalsDeleted = false,
  jobs,
  onJobsChange,
  hasIntroOutro = false,
  picture = null,
  checks = null,
  beforeStart,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The Export button, which the popover hangs from and which opens and shuts it. */
  /** The box round what it hangs from. */
  anchorClassName?: string
  children: React.ReactNode
  videoId: string
  videoName: string
  /** The shape the project is edited in, ticked each time the window opens. */
  projectAspect: AspectRatio
  /** How long the project runs, which the time estimate is worked from. */
  projectMs: number
  /**
   * The video's frame rate, from its footage or the Frame rate card
   * (frame-rate.md). The window no longer picks it.
   */
  frameRate: RenderFrameRate
  /** The clips and their smooth copies, which each file's size is guessed from. */
  tracks?: ProjectTimeline["tracks"]
  footageSizes?: ReadonlyMap<string, FootageSize>
  /** A clip was filmed in 4K, so the 4K row shows (4k-export.md). */
  offer4k?: boolean
  /**
   * Free up space deleted an original on the timeline, so Best and 4K, which
   * are drawn from the originals, say "Original deleted" and can't be picked
   * (free-up-space.md, Part 13).
   */
  originalsDeleted?: boolean
  /** The newest export in each shape, watched by the editor. */
  jobs: RenderJobSummary[]
  onJobsChange: (jobs: RenderJobSummary[]) => void
  /** The project has an intro or an outro, so the window offers to leave them off. */
  hasIntroOutro?: boolean
  /**
   * The video's main thumbnail, which a running export's card shows until the
   * export has a cover (Polish/10 Part 2). Passed in, because the window also
   * opens from Content, outside the editor.
   */
  picture?: string | null
  /**
   * What the editor checks before an export, such as gaps with nothing
   * playing (export-checks.tsx). The popover opened from Content has none.
   */
  checks?: React.ReactNode
  /**
   * Sends the editor's waiting save first, since the export is drawn from the
   * saved video. A sentence back says why it could not, and nothing starts.
   * Opened from Content, with no editor behind it, there is nothing to send.
   */
  beforeStart?: () => Promise<string | null>
}) {
  // The quality and switches picked for this video come back (coming-back.md); a new video starts on 4K, which is Best when no clip was
  // filmed in 4K (Tyler, 24 Dec 2026: "Make the default export to 4k").
  const owner = useKeptOwner()
  const [picked, setQuality] = useKept<RenderQuality>(
    keptKey("export-quality", owner, videoId),
    "4k",
    oneOf(RENDER_QUALITY_IDS)
  )
  // 4K with no 4K clip on the timeline, or its size not read yet, is Best.
  // Once an original is deleted, Best or 4K picked is Good.
  const fullSizeGone = (id: RenderQuality) => originalsDeleted && (id === "high" || id === "4k")
  const quality = fullSizeGone(picked) ? "medium" : picked === "4k" && !offer4k ? DEFAULT_RENDER_QUALITY : picked
  const [normalize, setNormalize] = useKept(keptKey("export-even-sound", owner, videoId), true, isBoolean)
  const [introOutro, setIntroOutro] = useKept(keptKey("export-intro-outro", owner, videoId), true, isBoolean)
  const [busy, setBusy] = React.useState(false)
  const anchorRef = React.useRef<HTMLDivElement>(null)
  const nameRef = React.useRef<HTMLInputElement>(null)
  const firstRef = React.useRef<HTMLDivElement>(null)
  const [name, setName] = React.useState(videoName)
  const previewProblems = React.useMemo(() => (open ? previewWarnings(tracks) : []), [open, tracks])
  const [shapes, setShapes] = React.useState<AspectRatio[]>([projectAspect])
  const [shapesInvalid, setShapesInvalid] = React.useState(false)

  // Opening starts from what the last export was called, or the project's own
  // name. Typing over it names only the next one — the project keeps its name.
  // The project's own shape is ticked afresh every time.
  const [wasOpen, setWasOpen] = React.useState(open)
  // The exports drawn above the choices: any that waited or ran since the window opened. One that ends stays there
  // until the window is shut, so the choices never jump under the mouse (Polish/21 Part 4).
  const activeIds = jobs.filter(isExportActive).map((job) => job.id)
  const [firstIds, setFirstIds] = React.useState(activeIds)
  if (wasOpen === open && activeIds.some((id) => !firstIds.includes(id))) {
    setFirstIds([...new Set([...firstIds, ...activeIds])])
  }
  if (wasOpen !== open) {
    setWasOpen(open)
    setFirstIds(activeIds)
    if (open) {
      const newest = jobs.reduce<RenderJobSummary | null>(
        (latest, job) =>
          !latest || job.created_at > latest.created_at ? job : latest,
        null
      )
      setName(newest?.title ?? videoName)
      setShapes([projectAspect])
      setShapesInvalid(false)
    }
  }

  // Each quality row ends with its file's guessed size, for every shape
  // ticked together (export-size-estimate.md). None while a clip's smooth
  // copy is still being made.
  const qualityRows = RENDER_QUALITIES.filter(
    (option) => option.id !== "4k" || offer4k
  ).map((option) => {
    if (fullSizeGone(option.id)) return { ...option, note: "Original deleted", disabled: true }
    const bytes = shapes.length
      ? estimateExportBytes({
          tracks,
          startMs: 0,
          endMs: projectMs,
          quality: option.id,
          aspects: shapes,
          footage: footageSizes,
          pastExports: jobs,
        })
      : null
    return bytes === null
      ? option
      : { ...option, note: `${option.note} · ${exportSizeWords(bytes)}` }
  })

  const activeCount = activeIds.length
  const firstJobs = jobs.filter((job) => firstIds.includes(job.id))
  const otherJobs = jobs.filter((job) => !firstIds.includes(job.id))
  // Once every ticked shape has a finished export, pressing again makes it anew. A shape never exported, or
  // whose every try failed or was stopped, makes the whole press a first export (Polish/07 Part 15).
  const verb =
    shapes.length > 0 &&
    shapes.every((shape) => jobs.some((job) => job.aspect === shape && job.status === "ready"))
      ? "Re-export"
      : "Export"
  const estimate = exportEstimateSentence(
    estimateExportSeconds({
      projectMs,
      quality,
      frameRate,
      aspects: shapes,
      normalizeLoudness: normalize,
    }),
    shapes.length
  )

  function toggleShape(aspect: AspectRatio) {
    setShapesInvalid(false)
    setShapes((current) =>
      current.includes(aspect)
        ? current.filter((shape) => shape !== aspect)
        : [...current, aspect]
    )
  }

  async function handleStart() {
    if (!shapes.length) {
      setShapesInvalid(true)
      showErrorToast(NO_SHAPE_MESSAGE)
      return
    }
    setBusy(true)
    try {
      const refusal = (await beforeStart?.()) ?? null
      if (refusal) {
        showErrorToast(refusal)
        return
      }
      const started = await startExport(
        videoId,
        shapes,
        quality,
        frameRate,
        normalize,
        name,
        introOutro
      )
      dismissErrorToast()
      onJobsChange(started)
      exportsChanged(videoId)
      // Its card lands above the choices, which may be scrolled out of sight by the time Export is clicked.
      requestAnimationFrame(() => firstRef.current?.scrollIntoView({ block: "nearest" }))
    } catch (error) {
      showErrorToast(getExportErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const [stoppingId, setStoppingId] = React.useState<string | null>(null)
  async function handleStopOne(job: RenderJobSummary) {
    setStoppingId(job.id)
    try {
      await stopExport(job.id)
      onJobsChange(jobs.map((one) => (one.id === job.id ? { ...one, status: "cancelled" } : one)))
      exportsChanged(videoId)
    } catch (error) {
      showErrorToast(getExportErrorMessage(error))
    } finally {
      setStoppingId(null)
    }
  }

  async function handleCancel() {
    setBusy(true)
    try {
      onJobsChange(await cancelExports(videoId))
      exportsChanged(videoId)
    } catch (error) {
      showErrorToast(getExportErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  function drawJob(job: RenderJobSummary) {
    if (isExportActive(job)) {
      return (
        <RunningExportCard
          key={job.id}
          job={job}
          name={job.title ?? videoName}
          picture={picture}
          stopping={busy || stoppingId === job.id}
          onStop={() => void handleStopOne(job)}
        />
      )
    }
    return (
      <div key={job.id} className="grid gap-2">
        <span className="text-sm font-medium">
          {job.aspect}
          {job.range ? (
            <span className="font-normal text-muted-foreground">
              {" "}
              · {formatClock(job.range.start_ms)} to {formatClock(job.range.end_ms)}
            </span>
          ) : null}
        </span>
        <ExportProgress job={job} />
        {job.status === "ready" ? (
          <Button asChild variant="outline">
            <a href={`/api/v1/video/exports/${job.id}/file?filename=${encodeURIComponent(job.title ?? videoName)}`} download>
              <DownloadIcon />
              Download the {job.aspect} file
            </a>
          </Button>
        ) : null}
      </div>
    )
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverAnchor ref={anchorRef} className={anchorClassName}>
        {children}
      </PopoverAnchor>
      <PopoverContent
        align="end"
        sideOffset={4}
        collisionPadding={8}
        aria-label="Export this video"
        // In the name box, its words picked, whatever warnings stand above it.
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          nameRef.current?.focus({ preventScroll: true })
          nameRef.current?.select()
        }}
        onInteractOutside={(event) => {
          // The Export button opens and shuts it itself, and a toast or a
          // list opened from inside keeps it open.
          const target = event.target
          if (
            target instanceof Node &&
            (anchorRef.current?.contains(target) ||
              (target instanceof Element &&
                target.closest("[data-radix-popper-content-wrapper], [data-sonner-toaster]")))
          ) {
            event.preventDefault()
          }
        }}
        className="studio-root w-[min(26rem,calc(100vw-1rem))] gap-0 overflow-hidden p-0"
      >
        {/* Never taller than the room the window has left, so the button at its foot stays on screen when it
            hangs from a button lower down, such as the Export on a draft's panel on Content (draft-panel.md). */}
        <ScrollArea viewportClassName="max-h-[min(75vh,44rem,calc(var(--radix-popover-content-available-height)-2px))]">
          <div className="grid gap-5 p-4 pb-0">
            <PopoverHeader>
              <PopoverTitle>Export this video</PopoverTitle>
            </PopoverHeader>

            {/* Warnings come first, before the choices: at the foot they sat out of sight behind the Export button
                (Tyler, 19 Dec 2026, picking "The Export window shows its warnings first"; review-list.md). */}
            {checks}

            {/* The Clip preview's rules it breaks, which never stop the export (clip-preview.md). */}
            {previewProblems.length ? (
              <Section title="The preview at the start">
                <ul className="grid gap-2 text-sm">
                  {previewProblems.map((warning) => (
                    <li key={warning.text} className="flex items-start gap-2">
                      <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-(--warn)" aria-hidden />
                      <span>{warning.text}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-sm text-muted-foreground">The export can still go ahead.</p>
              </Section>
            ) : null}

            {firstJobs.length ? (
              <div ref={firstRef}>
                <KeepsItsHeight>
                  <Section title={firstJobs.length > 1 ? "These exports" : "This export"}>{firstJobs.map(drawJob)}</Section>
                </KeepsItsHeight>
              </div>
            ) : null}

            <Section title="What to call it">
              <Input
                ref={nameRef}
                id="export-name"
                aria-label="What to call this export"
                value={name}
                maxLength={EXPORT_TITLE_MAX}
                placeholder={videoName}
                onChange={(event) => setName(event.target.value)}
              />
            </Section>

            <Section title="Which shapes">
              <div className="grid gap-3">
                {EXPORT_SHAPES.map((shape) => {
                  const id = `export-shape-${shape.id.replace(":", "x")}`
                  return (
                    <div key={shape.id} className="flex items-center gap-3">
                      <Checkbox
                        id={id}
                        checked={shapes.includes(shape.id)}
                        aria-invalid={shapesInvalid || undefined}
                        onCheckedChange={() => toggleShape(shape.id)}
                      />
                      <Label htmlFor={id} className="grid gap-0.5 font-normal">
                        <span className="font-medium">
                          {shape.label}
                          {shape.id === projectAspect ? " · this video" : ""}
                        </span>
                        <span className="text-sm text-muted-foreground">
                          {shape.note}
                        </span>
                      </Label>
                    </div>
                  )
                })}
              </div>
            </Section>

            <Section title="How good a file">
              <ChoiceRows
                label="How good a file"
                options={qualityRows}
                value={quality}
                onChange={setQuality}
              />
              <div className="flex items-center justify-between gap-4">
                <span className="grid gap-0.5">
                  <Label htmlFor="export-normalize">Even out the sound</Label>
                  <span className="text-sm text-muted-foreground">
                    Brings the whole thing to the loudness the apps play videos
                    at.
                  </span>
                </span>
                <Switch
                  id="export-normalize"
                  checked={normalize}
                  onCheckedChange={setNormalize}
                />
              </div>
              {hasIntroOutro ? (
                <div className="flex items-center justify-between gap-4">
                  <span className="grid gap-0.5">
                    <Label htmlFor="export-intro-outro">Add the intro and outro</Label>
                    <span className="text-sm text-muted-foreground">
                      The ones set in Project settings.
                    </span>
                  </span>
                  <Switch
                    id="export-intro-outro"
                    checked={introOutro}
                    onCheckedChange={setIntroOutro}
                  />
                </div>
              ) : null}
              {estimate ? (
                <p className="text-sm text-muted-foreground">{estimate}</p>
              ) : null}
            </Section>

            {otherJobs.length ? (
              <Section title={jobs.length > 1 ? "The latest in each shape" : "This export"}>{otherJobs.map(drawJob)}</Section>
            ) : null}

            {/* Held at the popover's foot while the rest scrolls under it,
                with no line above it, as Promote's New post does. */}
            <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap justify-end gap-2 bg-popover px-4 py-3">
              {/* One export stops from its own card; several stop at once here. */}
              {activeCount > 1 ? (
                <Button
                  type="button"
                  variant="outline"
                  className="mr-auto"
                  disabled={busy}
                  onClick={() => void handleCancel()}
                >
                  Stop all {activeCount} exports
                </Button>
              ) : null}
              <Button
                type="button"
                disabled={busy}
                onClick={() => void handleStart()}
              >
                {busy ? <Loader2Icon className="animate-spin" /> : null}
                {shapes.length > 1 ? `${verb} ${shapes.length} shapes` : verb}
              </Button>
            </div>
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  )
}

/**
 * Holds the tallest height its contents have had until the window is shut. A finished export's row is shorter than its
 * card was, and without this the choices under it would move up under the mouse (Polish/21 Part 4).
 */
function KeepsItsHeight({ children }: { children: React.ReactNode }) {
  const outer = React.useRef<HTMLDivElement>(null)
  const inner = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    if (typeof ResizeObserver !== "function") return
    let tallest = 0
    const observer = new ResizeObserver(() => {
      tallest = Math.max(tallest, inner.current?.offsetHeight ?? 0)
      if (outer.current) outer.current.style.minHeight = `${tallest}px`
    })
    if (inner.current) observer.observe(inner.current)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={outer}>
      <div ref={inner}>{children}</div>
    </div>
  )
}

/** One part of the popover: a heading, then its fields. */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-3" aria-label={title}>
      <h3 className="font-medium">{title}</h3>
      {children}
    </section>
  )
}

/** A short list of choices, one row each, of which exactly one is picked. */
function ChoiceRows<Id extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { id: Id; label: string; note: string; disabled?: boolean }[]
  value: Id
  onChange: (id: Id) => void
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-2">
      {options.map((option) => {
        const on = value === option.id
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={option.disabled}
            onClick={() => onChange(option.id)}
            className={cn(
              "flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
              on ? "border-foreground bg-muted" : "enabled:hover:border-foreground/25"
            )}
          >
            <span className="font-medium">{option.label}</span>
            <span className="text-sm text-muted-foreground">{option.note}</span>
          </button>
        )
      })}
    </div>
  )
}

/** How a finished, failed or stopped export ended; a waiting or running one is a RunningExportCard. */
function ExportProgress({ job }: { job: RenderJobSummary }) {
  if (job.status === "ready") {
    return (
      <p className="flex items-center gap-2 text-sm">
        <CheckIcon className="size-4" />
        Ready
        {job.file_size ? (
          <span className="text-muted-foreground">
            · {formatFileSize(job.file_size)}
          </span>
        ) : null}
        {job.width && job.height ? (
          <span className="text-muted-foreground">
            · {job.width}×{job.height}
          </span>
        ) : null}
      </p>
    )
  }
  if (job.status === "error") {
    return (
      <p className="text-sm text-destructive">
        {job.error_message ?? "It could not be made."}
      </p>
    )
  }
  if (job.status === "cancelled") {
    return (
      <p className="text-sm text-muted-foreground">
        You stopped this export, so no file was made.
      </p>
    )
  }
  return null
}
