import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { createProjectVideo } from "@/lib/api/video/project-videos"
import { getProjectErrorMessage } from "@/lib/api/video/projects"
import { listTemplates, saveVideoTemplateCard, type TemplateItem } from "@/lib/api/video/templates"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { platformFor } from "@/lib/video/brief"
import { VIDEO_NAME_MAX } from "@/lib/video/project-videos"
import { ASPECT_RATIOS, type AspectRatio } from "@/lib/video/timeline-schema"

/**
 * The window under a New video button. A video starts with a name you type
 * and a shape, never a made-up name (Tyler, 1 Nov 2026: "Click add should not
 * automatically add a video with a random name"). It always starts as Draft;
 * the status choice came off on 5 Nov 2026 (Tyler: "remove the status tabs,
 * new videos are alwayhs draft first").
 *
 * It can start from scratch or from a template (Tyler, 5 Nov 2026: "If I
 * create a new video, I can select a template or start from scratch"). A
 * template sets the shape from its platform, and the video opens on the
 * Templates panel with that template picked (templates.md).
 *
 * The shape and Start from open on what this browser last picked (Tyler, 17
 * Dec 2026: "when i create a new video. it doesnt remember the shape. make it
 * remember", then "shape and template"). The first time, the shape is the one
 * handed in and Start from is From scratch.
 */
export function NewVideoPopover({
  projectId,
  aspect,
  side = "right",
  align = "start",
  tooltip,
  withTemplates = false,
  onCreated,
  open: openGiven,
  onOpenChange,
  anchorOnly = false,
  children,
}: {
  projectId: string
  /** The shape it opens on until this browser has picked one: the open video's, so a series matches. */
  aspect: AspectRatio
  side?: "right" | "bottom"
  /** Which of its edges lines up with the button's: "end" opens it leftwards, for a button at the right of a header. */
  align?: "start" | "end"
  /** A hover label, for a button that is only an icon. */
  tooltip?: string
  /** Offers templates. Not for a guest sent from Project, who uses no AI. */
  withTemplates?: boolean
  /** The new video, and the panel to open it on when it started from a template. */
  onCreated: (videoId: string, panel?: "templates") => Promise<void> | void
  /** Opened from outside, as from a menu row; left out, its own button opens it. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** `children` only places it, as a menu's button does, and opens nothing itself. */
  anchorOnly?: boolean
  /** The button that opens it, or with `anchorOnly` what it sits under. */
  children: React.ReactNode
}) {
  const [openHere, setOpenHere] = React.useState(false)
  const open = openGiven ?? openHere
  const setOpen = (next: boolean) => {
    setOpenHere(next)
    onOpenChange?.(next)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {anchorOnly ? (
        // A box of its own to sit under, since a menu's button may draw no element it can measure.
        <PopoverAnchor className="inline-flex">{children}</PopoverAnchor>
      ) : tooltip ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>{children}</PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent>{tooltip}</TooltipContent>
        </Tooltip>
      ) : (
        <PopoverTrigger asChild>{children}</PopoverTrigger>
      )}
      <PopoverContent side={side} align={align} className="studio-root w-72 p-3">
        {/* Mounted only while open, so each opening starts blank. */}
        {open ? (
          <NewVideoForm
            projectId={projectId}
            aspect={aspect}
            withTemplates={withTemplates}
            onCreated={async (id, panel) => {
              await onCreated(id, panel)
              setOpen(false)
            }}
          />
        ) : null}
      </PopoverContent>
    </Popover>
  )
}

const FROM_SCRATCH = "scratch"
/** This browser's last picks in the window. */
const NEW_VIDEO_ASPECT_KEY = "new-video-aspect"
const NEW_VIDEO_TEMPLATE_KEY = "new-video-template"

function NewVideoForm({
  projectId,
  aspect: startAspect,
  withTemplates,
  onCreated,
}: {
  projectId: string
  aspect: AspectRatio
  withTemplates: boolean
  onCreated: (videoId: string, panel?: "templates") => Promise<void>
}) {
  const [name, setName] = React.useState("")
  const [aspect, setAspect] = useRememberedChoice<AspectRatio>(NEW_VIDEO_ASPECT_KEY, startAspect, ASPECT_RATIOS)
  const [templates, setTemplates] = React.useState<TemplateItem[] | null>(null)
  // A remembered template counts once the list has loaded and still has it; a deleted one leaves From scratch.
  const templateChoices = React.useMemo(() => [FROM_SCRATCH, ...(templates ?? []).map((one) => one.id)], [templates])
  const [pickedTemplate, setTemplateId] = useRememberedChoice(NEW_VIDEO_TEMPLATE_KEY, FROM_SCRATCH, templateChoices)
  // A guest is offered no templates, whatever this browser picked before.
  const templateId = withTemplates ? pickedTemplate : FROM_SCRATCH

  React.useEffect(() => {
    if (!withTemplates) return
    let active = true
    listTemplates()
      .then((loaded) => {
        if (active) setTemplates(loaded.templates)
      })
      .catch(() => {
        if (active) setTemplates([])
      })
    return () => {
      active = false
    }
  }, [withTemplates])
  const [error, setError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  const nameRef = React.useRef<HTMLInputElement>(null)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!name.trim()) {
      setError("Give the video a name.")
      nameRef.current?.focus()
      return
    }
    setBusy(true)
    setError(null)
    try {
      const made = await createProjectVideo(projectId, { name: name.trim(), aspect })
      if (templateId === FROM_SCRATCH) {
        await onCreated(made.id)
        return
      }
      await saveVideoTemplateCard({ videoId: made.id, templateId })
      await onCreated(made.id, "templates")
    } catch (caught) {
      setError(getProjectErrorMessage(caught))
      setBusy(false)
    }
  }

  return (
    <form className="grid gap-4" onSubmit={(event) => void submit(event)}>
      <div className="grid gap-2">
        <Label htmlFor="new-video-name">Name</Label>
        <Input
          ref={nameRef}
          id="new-video-name"
          autoFocus
          value={name}
          maxLength={VIDEO_NAME_MAX}
          placeholder="What is this video about?"
          aria-invalid={error ? true : undefined}
          onChange={(event) => {
            setName(event.target.value)
            if (error) setError(null)
          }}
        />
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </div>
      {withTemplates ? (
        <div className="grid gap-2">
          <Label htmlFor="new-video-template">Start from</Label>
          <Select
            value={templateId}
            onValueChange={(next) => {
              setTemplateId(next)
              const picked = templates?.find((one) => one.id === next)
              if (picked) setAspect(platformFor(picked.fields.platform).short ? "9:16" : "16:9")
            }}
          >
            <SelectTrigger id="new-video-template" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={FROM_SCRATCH}>From scratch</SelectItem>
              {templates?.map((one) => (
                <SelectItem key={one.id} value={one.id}>
                  {one.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      <div className="grid gap-2">
        <Label>Shape</Label>
        <Tabs value={aspect} onValueChange={(next) => setAspect(next as AspectRatio)}>
          <TabsList aria-label="Shape" className="w-full">
            {ASPECT_RATIOS.map((option) => (
              <TabsTrigger key={option} value={option} className="flex-1">
                {option}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
      <Button type="submit" disabled={busy}>
        {busy ? <Loader2Icon className="animate-spin" /> : null}
        Create video
      </Button>
    </form>
  )
}
