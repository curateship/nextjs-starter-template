import * as React from "react"
import { CheckIcon, RefreshCwIcon, Trash2Icon } from "lucide-react"

import { MediaPicker } from "@/components/media/media-picker"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Hint } from "@/components/video-assets/hint"
import { RecordMenuBody } from "@/components/content-app/record-menu"
import { PickGroup, PickMenuRow, PickRow } from "@/components/shared/notes/pick-rows"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { useProjectGuest } from "@/components/video-editor/project-guest"
import {
  AI_TRIES,
  useThumbnails,
  type AiTries,
} from "@/components/video-thumbnails/thumbnail-store"
import { aiUnitCostCents } from "@/lib/ai/ai-models"
import { checkThumbnailNow, copyThumbnailStyle } from "@/lib/api/video/thumbnail-ai"
import { pictureFromLibrary, removeTemplate, saveAsTemplate, updateTemplate } from "@/lib/api/video/thumbnails"
import { withEstimate } from "@/lib/video/ai-estimates"
import { ACTOR_IMAGE_MODELS, type ImageModelId } from "@/lib/video/asset-factories"
import { formatCents } from "@/lib/video/project-spend"
import { checkCostCents, copyStyleCostCents } from "@/lib/video/thumbnail-ai"
import type { ThumbnailShape } from "@/lib/video/thumbnails"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const CHECK_LABELS = { text: "Words read small", face: "Face big enough", colour: "Colours stand out" } as const

/**
 * The ⋮ in the Thumbnail panel's header (thumbnails.md), drawn as the record
 * ⋮ every ⋮ in Content shares (`record-menu.md`): the Thumbnail group's How
 * many to make and Picture model, each picked at one press, then Check it,
 * Templates and Copy a style, each a row that opens its own box. For video
 * left it for the left panel's first card on 9 Dec 2026.
 */
export function ThumbnailMenu() {
  const { tries, setTries, model, setModel, open, templates, list } = useThumbnails()
  const [menuOpen, setMenuOpen] = React.useState(false)
  const check = open?.check
  const checkValue = !open
    ? ""
    : !check
      ? "Not checked yet"
      : check.version !== open.version
        ? "Out of date"
        : `${Math.round(check.marks.reduce((sum, mark) => sum + mark.mark, 0) / check.marks.length)} out of 10`
  const mine = templates.filter((template) => template.mine).length
  const each = aiUnitCostCents(model, 1)

  const general = (
    <RecordMenuBody>
      <PickGroup
        title="Thumbnail"
        after={
          <div className="grid gap-1 px-0.5 pb-2 text-xs text-muted-foreground">
            <p>
              Every AI button, such as Improve or Make it, makes {tries} new {tries === 1 ? "thumbnail" : "thumbnails"} to pick from, at {formatCents(each)} each.
            </p>
          </div>
        }
      >
        {/* Remembered in this browser, starting on 4 (part 18). */}
        <PickMenuRow
          label="How many to make"
          value={String(tries)}
          options={AI_TRIES.map((count) => ({ value: String(count), label: String(count) }))}
          selected={String(tries)}
          onPick={(next) => setTries(Number(next) as AiTries)}
        />
        <PickMenuRow
          label="Image model"
          value={ACTOR_IMAGE_MODELS.find((item) => item.id === model)?.label ?? ""}
          options={ACTOR_IMAGE_MODELS.map((item) => ({ value: item.id, label: `${item.label} · ${formatCents(aiUnitCostCents(item.id, 1))}` }))}
          selected={model}
          onPick={(next) => setModel(next as ImageModelId)}
        />
        {open ? (
          <PickRow label="Check it" value={checkValue}>
            <CheckField />
          </PickRow>
        ) : null}
        {list ? (
          <PickRow label="Templates" value={mine ? `${mine} of yours` : "None of yours"}>
            <TemplatesField />
          </PickRow>
        ) : null}
        {list ? (
          <PickRow label="Copy a style" value="">
            <CopyStyleField />
          </PickRow>
        ) : null}
      </PickGroup>
    </RecordMenuBody>
  )

  return (
    <TabbedMenu
      label="Thumbnail settings"
      // Opens rightward, over the board, because the panel is on the left.
      align="start"
      width="20.4rem"
      open={menuOpen}
      onOpenChange={setMenuOpen}
      // The first tab of a ⋮ is Settings, never General (the UI standard, "The left ⋮").
      tabs={[{ value: "general", label: "Settings", content: general }]}
    />
  )
}

/** A mark out of 10 for three things, with one fix each (part 21). */
function CheckField() {
  const { open, run, busy, replaceRow } = useThumbnails()
  if (!open) return null
  const check = open.check
  const stale = !!check && check.version !== open.version
  return (
    <div className="grid gap-2">
      <Button
        type="button"
        variant="outline"
        disabled={busy !== null}
        onClick={() =>
          void run("Checking…", async () => {
            replaceRow({ ...open, check: await checkThumbnailNow(open.id) })
          })
        }
      >
        <CheckIcon />
        {withEstimate(check ? "Check again" : "Check it", checkCostCents())}
      </Button>
      {stale ? <p className="text-xs text-muted-foreground">The thumbnail changed since this check.</p> : null}
      {check?.marks.map((mark) => (
        <div key={mark.thing} className={cn("grid gap-0.5", stale && "opacity-60")}>
          <p className="flex justify-between">
            <span>{CHECK_LABELS[mark.thing]}</span>
            <span className="font-semibold tabular-nums">{mark.mark} out of 10</span>
          </p>
          <p className="text-xs text-muted-foreground">{mark.fix}</p>
        </div>
      ))}
    </div>
  )
}

/** Save the open one's layout for everyone on the site, and delete your own (part 10). */
function TemplatesField() {
  const { projectId, noProject, open, run, busy, templates, setTemplates } = useThumbnails()
  const [name, setName] = React.useState("")
  // Off to start with: a new template is for everyone on the site (Tyler, 9 Dec 2026).
  const [onlyThisProject, setOnlyThisProject] = React.useState(false)
  const [deleting, setDeleting] = React.useState<{ id: string; name: string } | null>(null)
  const [updating, setUpdating] = React.useState<{ id: string; name: string } | null>(null)
  // Yours, and for a site admin everyone's.
  const changeable = templates.filter((template) => template.can_change)
  return (
    <div className="grid gap-2">
      {open ? (
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (!name.trim()) {
              showErrorToast("Name the template first.")
              return
            }
            void run("Saving the template…", async () => {
              const saved = await saveAsTemplate(open.id, name.trim(), onlyThisProject)
              setTemplates(saved.project_id ? [saved, ...templates] : [...templates.filter((one) => one.project_id), saved, ...templates.filter((one) => !one.project_id)])
              setName("")
            })
          }}
        >
          <div className="flex gap-2">
            <Label htmlFor="template-name" className="sr-only">
              Template name
            </Label>
            <Input id="template-name" value={name} maxLength={120} placeholder="Name this one" onChange={(event) => setName(event.target.value)} />
            <Button type="submit" variant="outline" disabled={busy !== null}>
              Save
            </Button>
          </div>
          {/* No project can't keep one to itself (Templates kept to a project). */}
          {noProject ? null : (
            <Label htmlFor="template-only-project" className="flex items-center gap-2 font-normal">
              <Checkbox id="template-only-project" checked={onlyThisProject} onCheckedChange={(next) => setOnlyThisProject(next === true)} />
              Only this project
            </Label>
          )}
        </form>
      ) : null}
      <p className="text-xs text-muted-foreground">
        {onlyThisProject ? "Only this project can start from it." : "Everyone on the site can start from a template."} Images become empty spots.
      </p>
      {changeable.map((template) => (
        <div key={template.id} className="flex items-center gap-1">
          <span className="min-w-0 flex-1 truncate">{template.name}</span>
          {open ? (
            <Hint label="Save the open thumbnail over it">
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                aria-label={`Update the template ${template.name}`}
                onClick={() => setUpdating({ id: template.id, name: template.name })}
              >
                <RefreshCwIcon />
              </Button>
            </Hint>
          ) : null}
          <Hint label="Delete the template">
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              aria-label={`Delete the template ${template.name}`}
              onClick={() => setDeleting({ id: template.id, name: template.name })}
            >
              <Trash2Icon />
            </Button>
          </Hint>
        </div>
      ))}
      <ConfirmDialog
        open={updating !== null}
        onOpenChange={(next) => {
          if (!next) setUpdating(null)
        }}
        title={`Update ${updating?.name ?? "the template"}?`}
        description="The open thumbnail takes its place as the starting point. Thumbnails already made from it stay as they are."
        confirmLabel="Update"
        destructive={false}
        loading={busy !== null}
        onConfirm={() => {
          const target = updating
          if (!target || !open) return
          void run("Updating the template…", async () => {
            const updated = await updateTemplate(open.id, target.id)
            setTemplates(templates.map((one) => (one.id === updated.id ? updated : one)))
          }).finally(() => setUpdating(null))
        }}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(next) => {
          if (!next) setDeleting(null)
        }}
        title={`Delete ${deleting?.name ?? "the template"}?`}
        description="Everyone who could start from it loses it. Thumbnails already made from it stay as they are. This can't be undone."
        confirmLabel="Delete template"
        loading={busy !== null}
        onConfirm={() => {
          const target = deleting
          if (!target) return
          void run("Deleting the template…", async () => {
            await removeTemplate(projectId, target.id)
            setTemplates(templates.filter((one) => one.id !== target.id))
          }).finally(() => setDeleting(null))
        }}
      />
    </div>
  )
}

/** A template copied from a YouTube link or a picture (part 22). */
function CopyStyleField() {
  const { projectId, video, run, busy, open, templates, setTemplates } = useThumbnails()
  const [link, setLink] = React.useState("")
  const guest = useProjectGuest() !== null
  const [picking, setPicking] = React.useState(false)
  // Where the copied style went, said in place once it is made (Polish/13 Part 33).
  const [made, setMade] = React.useState<string | null>(null)
  const shape: ThumbnailShape = open?.shape ?? "wide"

  function copy(source: () => Promise<{ link?: string; mediaId?: string }>) {
    setMade(null)
    return run("Reading its layout…", async () => {
      const template = await copyThumbnailStyle({ projectId, videoId: video?.id ?? null, shape, ...(await source()) })
      setTemplates([template, ...templates])
      setMade(template.name)
    })
  }

  return (
    <div className="grid gap-2">
      <form
        className="grid gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (!link.trim()) {
            showErrorToast("Paste a YouTube link first.")
            return
          }
          void copy(async () => ({ link: link.trim() }))
        }}
      >
        <Label htmlFor="copy-style-link">YouTube link</Label>
        <Input id="copy-style-link" value={link} placeholder="https://youtube.com/watch?v=…" onChange={(event) => setLink(event.target.value)} />
        <Button type="submit" variant="outline" disabled={busy !== null}>
          {withEstimate("Copy the style", copyStyleCostCents())}
        </Button>
      </form>
      {guest ? null : (
      <Button type="button" variant="ghost" disabled={busy !== null} onClick={() => setPicking(true)}>
        Or copy it from an image
      </Button>
      )}
      <p className="text-xs text-muted-foreground">Takes the layout and colours, never the image itself.</p>
      {made ? (
        <p role="status" className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
          Saved as the template &ldquo;{made}&rdquo;, in + → From a template.
        </p>
      ) : null}
      <MediaPicker
        open={picking}
        onOpenChange={setPicking}
        showVideos={false}
        onSelectMedia={(url) => {
          setPicking(false)
          void copy(async () => ({ mediaId: (await pictureFromLibrary(projectId, url)).mediaId }))
        }}
      />
    </div>
  )
}
