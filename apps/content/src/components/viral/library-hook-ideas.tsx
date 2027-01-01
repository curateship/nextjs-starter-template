import * as React from "react"
import {
  Loader2Icon,
  PenLineIcon,
  SparklesIcon,
} from "lucide-react"

import { CopyIconButton } from "@/components/content-app/copy-icon-button"
import { PanelCard } from "@/components/shared/panel-card"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { useWrittenFor, WrittenFor } from "@/components/viral/written-for"
import { getViralErrorMessage } from "@/lib/api/viral/viral"
import { loadHookIdeas, writeHookIdeasFn, type HookIdeas, type LibraryHook } from "@/lib/api/viral/viral-library"
import { listTimeText } from "@/lib/content-app/list-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { showErrorToast } from "@/lib/toast/error-toast"
import { HOOK_IDEAS_COUNT } from "@/lib/viral/library"
import { type WriterPrice } from "@/lib/viral/writers"

/**
 * Write hooks like this on a hook's right panel (`workspace/docs/library.md`,
 * more-features task part 6). Tyler, 6 Nov 2026: "Kept under the hook". The
 * project picker follows the project picked on the left, as a format's
 * does; each press keeps five hooks under this one, newest first, each with
 * Copy.
 */
export function HookIdeasCards({
  hook,
  projects,
  writeForId,
  price,
}: {
  hook: Pick<LibraryHook, "kind" | "id">
  /** The person's own projects, samples left out: the ones hooks can be written for. */
  projects: { id: string; name: string }[]
  /** The project picked on the left, or the first one. */
  writeForId: string | null
  /** What one press costs, and who writes it (the ⋮ of Projects, under AI writer). */
  price: WriterPrice
}) {
  const { project: pickedProject, pick } = useWrittenFor(projects, writeForId)
  const { kind, id } = hook

  const read = useLoad(() => loadHookIdeas({ kind, id }), getViralErrorMessage, { keys: [kind, id] })
  // Written just now, above the ones read.
  const [written, setWritten] = React.useState<HookIdeas[]>([])
  const ideas = read.data ? [...written, ...read.data.filter((old) => !written.some((one) => one.id === old.id))] : null
  const [run, busy] = useAsyncAction(getViralErrorMessage)

  async function write() {
    if (!pickedProject) {
      showErrorToast("Make a project of your own first, so the hooks have a topic to be written for.")
      return
    }
    await run(async () => {
      const next = await writeHookIdeasFn({ kind, id }, pickedProject.id)
      setWritten((was) => [next, ...was])
    })
  }

  // The price sits on the button, where it is never cut short (`price-before-you-press.md`). The AI's name is a
  // line of its own, as on a format's Write a script: beside the title it read "Gemin..." (Tyler, 19 Dec 2026).
  const cost = `about ${price.cents}¢`

  return (
    <>
      <PanelCard
        icon={<SparklesIcon />}
        storageId="viral-library-hook-write"
        // "More like this" on screen: the feature's full name, Write hooks like this, was cut short beside the
        // AI's name in a narrow panel (polish batch 9, 30 Nov 2026).
        title="More like this"
      >
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          <p className="text-xs text-muted-foreground">Written by {price.writer}.</p>
          <WrittenFor id={`hook-ideas-project-${id}`} projects={projects} project={pickedProject} onPick={pick} what="the hooks are" />
          <div>
            {/* Wraps rather than running past a narrow panel's edge. */}
            <Button type="button" className="h-auto min-h-8 max-w-full py-1.5 whitespace-normal" onClick={() => void write()} disabled={busy}>
              {busy ? <Loader2Icon className="animate-spin" /> : <PenLineIcon />}
              Write {HOOK_IDEAS_COUNT} hooks · {cost}
            </Button>
          </div>
        </div>
      </PanelCard>

      <PanelCard icon={<PenLineIcon />} storageId="viral-library-hook-written" title="Hooks written">
        {read.error ? (
          <ErrorRow message={read.error} onRetry={read.retry} />
        ) : !ideas ? (
          <LoadingRow label="Reading the hooks written" />
        ) : ideas.length ? (
          <ul className="grid gap-4 text-sm break-words">
            {ideas.map((batch) => (
              <li key={batch.id} className="grid gap-2 border-b pb-4 last:border-b-0 last:pb-0">
                <p className="text-xs text-muted-foreground">
                  {[batch.projectName, listTimeText(batch.createdAt)].filter(Boolean).join(" · ")}
                </p>
                <ul className="grid gap-1.5">
                  {batch.hooks.map((line, index) => (
                    <WrittenHook key={index} line={line} />
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Nothing written from this hook yet.</p>
        )}
      </PanelCard>
    </>
  )
}

function WrittenHook({ line }: { line: string }) {
  return (
    <li className="flex items-start gap-2">
      <p className="min-w-0 flex-1 pt-1">"{line}"</p>
      <CopyIconButton
        text={line}
        label="Copy the hook"
        name={`Copy "${line}"`}
        failed="The hook could not be copied. Select the words and copy them instead."
      />
    </li>
  )
}
