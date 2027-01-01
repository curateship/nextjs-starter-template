import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { CheckIcon, ClapperboardIcon, CopyIcon, CopyPlusIcon, ExternalLinkIcon, GalleryHorizontalIcon, LinkIcon, RefreshCwIcon, SendIcon, type LucideIcon } from "lucide-react"

import { useVaultProject } from "@/components/content-app/ig-research/vault-project"
import { ProjectChoice } from "@/components/content-app/record-picture"
import { useCopiedFlash } from "@/components/content-app/use-copied-flash"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import { MenuAction } from "@/components/shared/folding-menu"
import type { ActionView, RecordAction } from "@/components/shared/record-footer"
import { ErrorRow } from "@/components/ui/error-row"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useWriter } from "@/components/video-templates/template-store"
import { getMakeCarouselErrorMessage, makeCarouselFromWords } from "@/lib/api/content-app/carousels"
import { getViralErrorMessage } from "@/lib/api/viral/viral"
import { copyVideoToProjectFn } from "@/lib/api/viral/viral-copy"
import { loadViralProjects } from "@/lib/api/viral/viral-projects"
import { copyVaultItemFn, type VaultItem } from "@/lib/api/viral/viral-vault"
import { loadVideoProjects, refreshVideoSend, sendToVideoFn, type VideoProjectOption } from "@/lib/api/viral/viral-video-link"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { showErrorToast } from "@/lib/toast/error-toast"
import { withEstimate, writerCostCents } from "@/lib/video/ai-estimates"

/**
 * What can be done with a found video, a Vault idea or a hook, for the footer
 * of its record (`workspace/docs/vault.md`): Make a draft, Make a carousel,
 * Copy to another project, Copy link and Copy. Post for a project is beside
 * its own form (`promo-posts.tsx`).
 */

/** The editor is asked how a draft is copying at most this often (`workspace/docs/send-to-video.md`). */
const SEND_POLL_MS = 20_000

/**
 * Make a draft: its dropdown lists the projects, the one last used first. An
 * idea made into a draft before is asked about, Replace the draft or A new
 * draft. While the editor copies the original the button says so, and it is
 * asked again every 20 seconds. Once a draft is there, Open draft comes first.
 *
 * `save` is for a video that is not in the vault yet: a draft is made from a
 * vault idea, so it is saved there before the projects show.
 */
export function useDraftActions({
  item,
  projectId,
  onChanged,
  save,
}: {
  item: VaultItem | null
  /** For the project it made a draft in last. */
  projectId: string
  onChanged: (item: VaultItem) => void
  save?: () => Promise<VaultItem | null>
}): RecordAction[] {
  const changed = React.useRef(onChanged)
  /** The idea the dropdown is about: the record's own, or the one just saved. */
  const from = React.useRef(item)
  React.useEffect(() => {
    changed.current = onChanged
    from.current = item
  })

  const sendId = item?.send?.id ?? null
  const copying = item?.send?.status === "sending" || item?.send?.status === "copying"
  React.useEffect(() => {
    if (!sendId || !copying) return
    const timer = setInterval(() => {
      refreshVideoSend(sendId)
        .then((next) => changed.current(next))
        .catch(() => undefined)
    }, SEND_POLL_MS)
    return () => clearInterval(timer)
  }, [copying, sendId])

  const draftUrl = copying ? null : (item?.sentEditUrl ?? null)
  return [
    ...(draftUrl
      ? [{ tick: "open-draft", label: "Open draft", short: "Draft", icon: ClapperboardIcon, primary: true, act: () => void window.open(draftUrl, "_blank", "noopener,noreferrer") }]
      : []),
    {
      tick: "draft",
      label: copying ? "Making the draft…" : item?.sentAt ? "Make another draft" : "Make a draft",
      short: copying ? "Making…" : draftUrl ? "Another" : "Draft",
      icon: SendIcon,
      primary: !draftUrl,
      busy: copying,
      before: async () => {
        if (!from.current && save) from.current = await save()
        return from.current !== null
      },
      view: (dropdown) => (from.current ? <DraftView {...dropdown} item={from.current} projectId={projectId} onSent={(next) => changed.current(next)} /> : null),
    },
  ]
}

/** Why the last draft failed, for the record's dot. */
export const draftFailure = (item: VaultItem | null) =>
  item?.send?.status === "failed" ? `The last draft failed: ${item.send.error ?? "The editor gave no reason."}` : null

function DraftView({ back, onLeave, onClose, item, projectId, onSent }: ActionView & { item: VaultItem; projectId: string; onSent: (item: VaultItem) => void }) {
  const read = useLoad(() => loadVideoProjects(projectId), getViralErrorMessage)
  const [asking, setAsking] = React.useState<VideoProjectOption | null>(null)
  const [run, busy] = useAsyncAction(getViralErrorMessage)
  const send = (project: VideoProjectOption, mode: "new" | "replace" | null) =>
    void run(async () => {
      onSent(await sendToVideoFn({ itemId: item.id, videoProjectId: project.id, mode }))
      onClose()
    })

  if (asking) {
    return (
      <DropdownView title={`A draft in ${asking.name}`} label="Back to the projects" busy={busy} onLeave={() => setAsking(null)}>
        <p className="text-sm text-muted-foreground">A draft was made from this idea before.</p>
        <div className="grid gap-0.5">
          <MenuAction icon={<RefreshCwIcon className="size-4" />} disabled={busy} onClick={() => send(asking, "replace")}>
            Replace the draft
          </MenuAction>
          <MenuAction icon={<SendIcon className="size-4" />} disabled={busy} onClick={() => send(asking, "new")}>
            A new draft
          </MenuAction>
        </div>
      </DropdownView>
    )
  }
  const last = read.data?.projects.find((one) => one.id === read.data?.lastProjectId)
  const projects = read.data ? [...(last ? [last] : []), ...read.data.projects.filter((one) => one !== last)] : []
  return (
    <DropdownView title="Make a draft" back={back} busy={busy} onLeave={onLeave}>
      {read.error ? (
        <ErrorRow message={read.error} onRetry={read.retry} />
      ) : !read.data ? (
        <LoadingRow label="Reading the projects" />
      ) : projects.length ? (
        <div className="grid gap-0.5">
          {projects.map((project) => (
            <MenuAction
              key={project.id}
              icon={<ClapperboardIcon className="size-4" />}
              disabled={busy}
              onClick={() => (item.sentAt ? setAsking(project) : send(project, null))}
            >
              <span className="truncate">{project.name}</span>
              {project === last ? <span className="ml-auto pl-3 text-muted-foreground">Last used</span> : null}
            </MenuAction>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">There are no projects yet. Make one on the Projects dashboard first.</p>
      )}
    </DropdownView>
  )
}

/**
 * Make a carousel, with its price on the button (Tyler's rule,
 * `price-before-you-press.md`): the AI writes a carousel from `words` into the
 * project, and it opens in the carousel editor. `cover` is a line the first
 * slide says word for word, such as a hook. The price is the carousel
 * writer's, read from the ⋮ of Projects, under AI writer, for the words sent and about seven
 * slides back.
 */
export function useCarouselAction({
  projectId,
  words,
  cover,
  label = "Make a carousel",
}: {
  projectId: string
  words: string
  cover?: string
  /** "Make a carousel like it" on a found carousel. */
  label?: string
}): RecordAction {
  const navigate = useNavigate()
  const writer = useWriter()
  const [run, busy] = useAsyncAction(getMakeCarouselErrorMessage)
  const resolveProject = useVaultProject(projectId)
  const cents = writer ? writerCostCents(writer, 1_800 + words.length + (cover?.length ?? 0), 1_500) : null

  async function make() {
    // In IG Research, the project the research is filed under (`ig-research.md`).
    const target = await resolveProject()
    if (!target) return
    await run(async () => {
      const made = await makeCarouselFromWords({ projectId: target, words, cover })
      await navigate({ to: "/admin/video-carousels/$projectId", params: { projectId: made.projectId }, search: { carousel: made.carouselId } })
    })
  }

  return {
    tick: "carousel",
    label: busy ? "Writing the carousel…" : withEstimate(label, cents),
    short: busy ? "Writing…" : "Carousel",
    icon: GalleryHorizontalIcon,
    busy,
    act: () => void make(),
  }
}

/** What is being copied: a found video, or a vault idea. */
export type CopyTarget = { kind: "video"; url: string; title: string } | { kind: "idea"; itemId: string; title: string }

/**
 * Copy to another project (`workspace/docs/vault.md`; Tyler: "Copy, both keep
 * it"). Lists the person's other projects that aren't archived or samples.
 * Both projects keep it, sharing one downloaded file.
 */
export const copyToProjectAction = (target: CopyTarget, currentProjectId: string): RecordAction => ({
  tick: "copy-to",
  label: "Copy to another project",
  short: "Copy to",
  icon: CopyPlusIcon,
  view: (dropdown) => <CopyToProjectView {...dropdown} target={target} currentProjectId={currentProjectId} />,
})

function CopyToProjectView({ back, onLeave, onClose, target, currentProjectId }: ActionView & { target: CopyTarget; currentProjectId: string }) {
  const read = useLoad(() => loadViralProjects({ kind: "home" }), getViralErrorMessage)
  const projects = read.data?.projects.filter((project) => project.id !== currentProjectId && !project.sample) ?? []
  const [picked, setPicked] = React.useState("")
  const [run, busy] = useAsyncAction(getViralErrorMessage)
  const to = projects.some((project) => project.id === picked) ? picked : (projects[0]?.id ?? "")
  return (
    <DropdownView
      title={`Copy ${target.title}`}
      tip={target.kind === "idea" ? "The idea keeps its analysis, numbers, notes, status and tags in both vaults." : "The video shows in both projects, playing from one downloaded copy."}
      back={back}
      busy={busy}
      onLeave={onLeave}
      onSubmit={() => {
        if (!to) return showErrorToast("You have no other project to copy it to. Make one first.")
        void run(async () => {
          await (target.kind === "idea" ? copyVaultItemFn(target.itemId, to) : copyVideoToProjectFn(target.url, to))
          onClose()
        })
      }}
      footer={<FormButtons submitLabel="Copy to project" busy={busy} onCancel={onLeave} />}
    >
      {read.error ? (
        <ErrorRow message={read.error} onRetry={read.retry} />
      ) : !read.data ? (
        <LoadingRow label="Finding your projects" />
      ) : projects.length ? (
        <div className="grid gap-2">
          <Label htmlFor="viral-copy-project">Project</Label>
          <Select value={to} onValueChange={setPicked}>
            <SelectTrigger id="viral-copy-project" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {projects.map((project) => (
                <SelectItem key={project.id} value={project.id}>
                  <ProjectChoice projectId={project.id} name={project.name} />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">You have no other project to copy it to. Make one first.</p>
      )}
    </DropdownView>
  )
}

/** Copies words from a footer, and reads "Copied" for a moment once they are on the clipboard. */
export function useCopyAction({ tick, label, short = "Copy", icon = CopyIcon, words, failed }: { tick: string; label: string; short?: string; icon?: LucideIcon; words: string; failed: string }): RecordAction {
  const { copied, flash } = useCopiedFlash()
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(words)
      flash()
    } catch {
      showErrorToast(failed)
    }
  }
  return { tick, label: copied ? "Copied" : label, short: copied ? "Copied" : short, icon: copied ? CheckIcon : icon, act: () => void copy() }
}

/** Open on its network, and Copy link. None for what has no link. */
export function useLinkActions(url: string | null | undefined, where: string): RecordAction[] {
  const copy = useCopyAction({ tick: "copy-link", label: "Copy link", icon: LinkIcon, words: url ?? "", failed: "The link could not be copied." })
  return url ? [{ tick: "open-on", label: `Open on ${where}`, short: "Open", icon: ExternalLinkIcon, act: () => void window.open(url, "_blank", "noopener,noreferrer") }, copy] : []
}
