import * as React from "react"
import { ClockIcon, LayoutTemplateIcon, Loader2Icon, PenLineIcon, ScrollTextIcon, TimerIcon, TypeIcon, VideoIcon } from "lucide-react"

import { CopyLabel } from "@/components/content-app/copy-label"
import { useCopiedFlash } from "@/components/content-app/use-copied-flash"
import { RecordFrame } from "@/components/crm/record-frame"
import { PropertyDate, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
import { RecordTabs } from "@/components/shared/record-tabs"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Textarea } from "@/components/ui/textarea"
import { useWrittenFor, WrittenFor } from "@/components/viral/written-for"
import { getViralErrorMessage } from "@/lib/api/viral/viral"
import { loadFormatScripts, renameFormatFn, writeFromFormatFn, type FormatScript, type ViralFormat } from "@/lib/api/viral/viral-library"
import { listTimeText } from "@/lib/content-app/list-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { showErrorToast } from "@/lib/toast/error-toast"
import { scriptText } from "@/lib/viral/analysis"
import { FORMAT_IDEA_MAX, FORMAT_NAME_MAX, formatSeconds, secondsWords } from "@/lib/viral/formats"
import { segmentRoleLabels } from "@/lib/viral/viral-breakdown"
import type { WriterPrice } from "@/lib/viral/writers"

/**
 * One saved format on Library → Formats (`workspace/docs/library.md`, task
 * part 18): its Details with its parts in order as a tab, then Scripts, where
 * one is written for an idea line in one of the person's projects beside those
 * already written from it. It is renamed in Details, and Delete is in the ⋮.
 */
export function LibraryFormatPanel({
  format,
  projects,
  writeForId,
  price,
  actions,
  onChanged,
}: {
  format: ViralFormat
  /** The person's own projects, samples left out: the ones a script can be written for. */
  projects: { id: string; name: string }[]
  /** The project a saved view holds, or the first one. */
  writeForId: string | null
  /** What one script costs, and who writes it (the ⋮ of Projects, under AI writer). */
  price: WriterPrice
  /** What the list does to a format too: Delete. */
  actions: RecordAction[]
  onChanged: (format: ViralFormat) => void
}) {
  const { project, pick } = useWrittenFor(projects, writeForId)
  const [idea, setIdea] = React.useState("")
  const read = useLoad(() => loadFormatScripts(format.id), getViralErrorMessage, { keys: [format.id] })
  // Written just now, above the ones read.
  const [written, setWritten] = React.useState<FormatScript[]>([])
  const [landed, setLanded] = React.useState(false)
  const scripts = read.data ? [...written, ...read.data.filter((old) => !written.some((one) => one.id === old.id))] : null
  const [run, busy] = useAsyncAction(getViralErrorMessage)

  async function rename(name: string) {
    try {
      onChanged(await renameFormatFn(format.id, name))
    } catch (error) {
      showErrorToast(getViralErrorMessage(error))
    }
  }

  function write() {
    if (!project) return showErrorToast("Make a project of your own first, so the script has a topic to be written for.")
    if (!idea.trim()) return showErrorToast("Say what this video is about first.")
    setLanded(false)
    void run(async () => {
      const script = await writeFromFormatFn({ formatId: format.id, projectId: project.id, idea })
      setWritten((was) => [script, ...was])
      setIdea("")
      setLanded(true)
    })
  }

  return (
    <RecordFrame
      avatar={<LayoutTemplateIcon />}
      title={format.name}
      hideLabel="Hide the format"
      body={
        <>
          <RecordDetails
            storageId="viral-format-details"
            tabs={[
              {
                key: "general",
                name: "General",
                lines: (
                  <PropertyRows>
                    <PropertyTextRow
                      icon={<TypeIcon />}
                      label="Name"
                      value={format.name}
                      maxLength={FORMAT_NAME_MAX}
                      onCommit={(name) => {
                        if (!name) {
                          showErrorToast("A format needs a name.")
                          return false
                        }
                        void rename(name)
                      }}
                    />
                    <PropertyFact icon={<TimerIcon />} label="Length" value={`About ${secondsWords(formatSeconds(format))}`} />
                    <PropertyFact icon={<VideoIcon />} label="Saved from" value={format.sourceTitle || "None"} tone={format.sourceTitle ? "plain" : "empty"} />
                    <PropertyFact icon={<ClockIcon />} label="Saved" value={<PropertyDate value={format.createdAt} />} />
                  </PropertyRows>
                ),
              },
              {
                key: "parts",
                name: "Parts",
                lines: (
                  <ol className="grid gap-2 text-sm break-words">
                    {format.parts.map((part, index) => (
                      <li key={index} className="grid gap-0.5">
                        <span className="text-xs font-medium text-muted-foreground">
                          {segmentRoleLabels[part.role]} · about {secondsWords(part.seconds)}
                        </span>
                        {part.summary ? <span>{part.summary}</span> : null}
                      </li>
                    ))}
                  </ol>
                ),
              },
            ]}
          />

          <RecordTabs
            icon={<ScrollTextIcon />}
            storageId="viral-format-scripts"
            title="Scripts"
            tabs={[
              {
                key: "write",
                name: "Write",
                lines: (
                  <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
                    <p className="text-xs text-muted-foreground">Written by {price.writer}.</p>
                    <WrittenFor id={`format-project-${format.id}`} projects={projects} project={project} onPick={pick} what="the script is" />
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
                      <Button type="button" className="h-auto min-h-8 max-w-full py-1.5 whitespace-normal" onClick={write} disabled={busy}>
                        {busy ? <Loader2Icon className="animate-spin" /> : <PenLineIcon />}
                        {/* The price on the button, where it is never cut short (`price-before-you-press.md`). */}
                        Write · about {price.cents}¢
                      </Button>
                    </div>
                  </div>
                ),
              },
              {
                key: "saved",
                name: "Saved",
                // A script just written shows.
                openWhen: landed,
                lines: read.error ? (
                  <ErrorRow message={read.error} onRetry={read.retry} />
                ) : !scripts ? (
                  <LoadingRow label="Reading the scripts" />
                ) : scripts.length ? (
                  <ul className="grid gap-4 text-sm break-words">
                    {scripts.map((script) => (
                      <ScriptRow key={script.id} script={script} />
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">Nothing written from this format yet.</p>
                ),
              },
            ]}
          />
        </>
      }
      footer={<RecordFooter kind="content-format" defaults={[]} label="More for this format" actions={actions} />}
    />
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
        {[script.projectName, listTimeText(script.createdAt)].filter(Boolean).join(" · ")}
      </p>
      {script.script.map((part, index) => (
        <div key={index} className="grid gap-0.5">
          <p className="text-xs font-medium text-muted-foreground">
            {segmentRoleLabels[part.role]} · about {secondsWords(part.seconds)}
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
