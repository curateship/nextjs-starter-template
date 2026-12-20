import * as React from "react"
import {
  LayoutTemplateIcon,
  Loader2Icon,
  PenLineIcon,
  Trash2Icon,
  ListOrderedIcon,
  ScrollTextIcon,
} from "lucide-react"

import { CopyLabel } from "@/components/content-app/copy-label"
import { useCopiedFlash } from "@/components/content-app/use-copied-flash"
import { RecordFrame } from "@/components/crm/record-frame"
import { PickGroup, PickRow } from "@/components/shared/notes/pick-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { RecordMenu } from "@/components/viral/dashboard/section-parts"
import { SavingInput } from "@/components/viral/saving-fields"
import { getViralErrorMessage } from "@/lib/api/viral/viral"
import {
  deleteFormatFn,
  loadFormatScripts,
  renameFormatFn,
  writeFromFormatFn,
  type FormatScript,
  type ViralFormat,
} from "@/lib/api/viral/viral-library"
import { formatShortDay } from "@/lib/viral/viral-view"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { scriptText } from "@/lib/viral/analysis"
import { FORMAT_IDEA_MAX, FORMAT_NAME_MAX } from "@/lib/viral/formats"
import { segmentRoleLabels } from "@/lib/viral/viral-breakdown"
import type { WriterPrice } from "@/lib/viral/writers"

type Scripts = { state: "loading" } | { state: "ready"; scripts: FormatScript[] } | { state: "failed"; error: string }

/**
 * One saved format on Library → Formats (`workspace/docs/library.md`, task
 * part 18): its parts in order, Write a script for an idea line in one of the
 * person's projects, and the scripts already written from it. The ⋮ renames
 * it and deletes it.
 */
export function LibraryFormatPanel({
  format,
  projects,
  writeForId,
  price,
  onChanged,
  onDeleted,
}: {
  format: ViralFormat
  /** The person's own projects, samples left out: the ones a script can be written for. */
  projects: { id: string; name: string }[]
  /** The project picked on the left, or the first one. */
  writeForId: string | null
  /** What one script costs, and who writes it (Settings → AI writer). */
  price: WriterPrice
  onChanged: (format: ViralFormat) => void
  onDeleted: (format: ViralFormat) => void
}) {
  const [deleting, setDeleting] = React.useState(false)
  const [busy, setBusy] = React.useState<"write" | "delete" | null>(null)
  const [projectId, setProjectId] = React.useState(writeForId ?? "")
  // Picking another project on the left while this format is open moves
  // "Written for" to it, since that pick is what Write a script writes for.
  const [writeForFrom, setWriteForFrom] = React.useState(writeForId)
  if (writeForFrom !== writeForId) {
    setWriteForFrom(writeForId)
    setProjectId(writeForId ?? "")
  }
  const [idea, setIdea] = React.useState("")
  const [scripts, setScripts] = React.useState<Scripts>({ state: "loading" })
  const [reloads, setReloads] = React.useState(0)
  const pickedProject = projects.find((project) => project.id === projectId) ?? null

  React.useEffect(() => {
    let live = true
    loadFormatScripts(format.id)
      .then((list) => {
        if (live) setScripts({ state: "ready", scripts: list })
      })
      .catch((error) => {
        if (live) setScripts({ state: "failed", error: getViralErrorMessage(error) })
      })
    return () => {
      live = false
    }
  }, [format.id, reloads])

  async function rename(name: string) {
    try {
      onChanged(await renameFormatFn(format.id, name))
      return true
    } catch (error) {
      showErrorToast(getViralErrorMessage(error))
      return false
    }
  }

  async function write() {
    if (!pickedProject) {
      showErrorToast("Make a project of your own first, so the script has a topic to be written for.")
      return
    }
    if (!idea.trim()) {
      showErrorToast("Say what this video is about first.")
      return
    }
    setBusy("write")
    dismissErrorToast()
    try {
      const script = await writeFromFormatFn({ formatId: format.id, projectId: pickedProject.id, idea })
      setScripts((was) => (was.state === "ready" ? { state: "ready", scripts: [script, ...was.scripts] } : was))
      setIdea("")
    } catch (error) {
      showErrorToast(getViralErrorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  async function remove() {
    setBusy("delete")
    try {
      await deleteFormatFn(format.id)
      setDeleting(false)
      onDeleted(format)
    } catch (error) {
      showErrorToast(getViralErrorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  const total = format.parts.reduce((sum, part) => sum + part.seconds, 0)

  return (
    <>
      <RecordFrame
        avatar={<LayoutTemplateIcon />}
        title={format.name}
        line={format.sourceTitle ? `From "${format.sourceTitle}"` : null}
        hideLabel="Hide the format"
        // A card's heading wraps, as a tool's does in the editor: "More like this" was cut at 1280.
        bodyClassName="gap-3.75 [&_[data-panel-card-heading]_.truncate]:whitespace-normal"
        actions={
          <RecordMenu
            label="Format menu"
            groups={
              <PickGroup title="Format">
                <PickRow label="Name" value={format.name}>
                  <Label htmlFor={`format-name-${format.id}`}>Name</Label>
                  <SavingInput id={`format-name-${format.id}`} value={format.name} maxLength={FORMAT_NAME_MAX} onSave={rename} />
                </PickRow>
              </PickGroup>
            }
            actions={[{ label: "Delete format", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => setDeleting(true) }]}
          />
        }
        body={
          <>
          <PanelCard icon={<ListOrderedIcon />} storageId="viral-format-parts" title="Parts">
            <p className="text-xs text-muted-foreground">About {total}s in all</p>
            <ol className="grid gap-2 text-sm break-words">
              {format.parts.map((part, index) => (
                <li key={index} className="grid gap-0.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    {segmentRoleLabels[part.role]} · about {part.seconds}s
                  </span>
                  {part.summary ? <span>{part.summary}</span> : null}
                </li>
              ))}
            </ol>
            {format.sourceTitle ? (
              <p className="mt-3 text-xs text-muted-foreground">Saved from "{format.sourceTitle}"</p>
            ) : null}
          </PanelCard>

          <PanelCard icon={<PenLineIcon />} storageId="viral-format-write" title="Write a script">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
              <p className="text-xs text-muted-foreground">Written by {price.writer}.</p>
              <div className="grid gap-2">
                <Label htmlFor={`format-project-${format.id}`}>Written for</Label>
                {projects.length ? (
                  <Select value={pickedProject?.id ?? ""} onValueChange={setProjectId}>
                    <SelectTrigger id={`format-project-${format.id}`} className="w-full">
                      <SelectValue placeholder="Pick a project" />
                    </SelectTrigger>
                    <SelectContent>
                      {projects.map((project) => (
                        <SelectItem key={project.id} value={project.id}>
                          {project.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <p className="text-sm text-muted-foreground">Make a project of your own first. Its topic is what the script is written for.</p>
                )}
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`format-idea-${format.id}`}>The idea</Label>
                <Textarea
                  id={`format-idea-${format.id}`}
                  rows={1}
                  value={idea}
                  maxLength={FORMAT_IDEA_MAX}
                  placeholder="Three lunches dads can prep in ten minutes"
                  onChange={(event) => setIdea(event.target.value)}
                />
              </div>
              <div>
                <Button type="button" className="h-auto min-h-8 max-w-full py-1.5 whitespace-normal" onClick={() => void write()} disabled={busy === "write"}>
                  {busy === "write" ? <Loader2Icon className="animate-spin" /> : <PenLineIcon />}
                  {/* The price on the button, where it is never cut short (`price-before-you-press.md`). */}
                  Write · about {price.cents}¢
                </Button>
              </div>
            </div>
          </PanelCard>

          <PanelCard icon={<ScrollTextIcon />} storageId="viral-format-scripts" title="Scripts">
            {scripts.state === "loading" ? (
              <LoadingRow label="Reading the scripts" />
            ) : scripts.state === "failed" ? (
              <ErrorRow message={scripts.error} onRetry={() => setReloads((count) => count + 1)} />
            ) : scripts.scripts.length ? (
              <ul className="grid gap-4 text-sm break-words">
                {scripts.scripts.map((script) => (
                  <ScriptRow key={script.id} script={script} />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Nothing written from this format yet.</p>
            )}
          </PanelCard>
                  </>
        }
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete this format?"
        description={`"${format.name}" goes, with every script written from it.`}
        confirmLabel="Delete format"
        loading={busy === "delete"}
        onConfirm={() => void remove()}
      />
    </>
  )
}

function ScriptRow({ script }: { script: FormatScript }) {
  const { copied, flash } = useCopiedFlash()
  async function copy() {
    try {
      await navigator.clipboard.writeText(scriptText(script.script, segmentRoleLabels))
      flash()
    } catch {
      showErrorToast("The script could not be copied. Select the words and copy them instead.")
    }
  }
  return (
    <li className="grid gap-2 border-b pb-4 last:border-b-0 last:pb-0">
      <p className="font-medium">{script.idea}</p>
      <p className="text-xs text-muted-foreground">
        {[script.projectName, formatShortDay(script.createdAt)].filter(Boolean).join(" · ")}
      </p>
      {script.script.map((part, index) => (
        <div key={index} className="grid gap-0.5">
          <p className="text-xs font-medium text-muted-foreground">
            {segmentRoleLabels[part.role]} · about {part.seconds}s
          </p>
          <p className="whitespace-pre-wrap">{part.words}</p>
        </div>
      ))}
      <div>
        <Button type="button" variant="outline" size="sm" onClick={() => void copy()}>
          <CopyLabel label="Copy" copied={copied} />
        </Button>
      </div>
    </li>
  )
}
