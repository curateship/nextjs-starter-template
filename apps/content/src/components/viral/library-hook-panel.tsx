import { useNavigate } from "@tanstack/react-router"

import { CopyLabel } from "@/components/content-app/copy-label"
import { MakeCarouselButton } from "@/components/content-app/make-carousel-button"
import {
  CopyIcon,
  ExternalLinkIcon,
  FilmIcon,
  PlayIcon,
  QuoteIcon,
  AnchorIcon,
  InfoIcon,
  TagIcon,
} from "lucide-react"

import { useCopiedFlash } from "@/components/content-app/use-copied-flash"
import { RecordFrame } from "@/components/crm/record-frame"
import { PanelCard } from "@/components/shared/panel-card"
import { Button } from "@/components/ui/button"
import { CoverImage } from "@/components/viral/cover-image"
import { FOOT_BUTTON, FOOT_BUTTONS } from "@/components/viral/send-to-video"
import { RecordMenu } from "@/components/viral/dashboard/section-parts"
import { HookIdeasCards } from "@/components/viral/library-hook-ideas"
import { OwnHookMenu } from "@/components/viral/library-own-hook"
import { SocialIcon } from "@/components/viral/social-icon"
import { TagField } from "@/components/viral/vault-item-panel"
import { getViralErrorMessage } from "@/lib/api/viral/viral"
import { saveHookTagsFn, type LibraryHook, type OwnLibraryHook } from "@/lib/api/viral/viral-library"
import { showErrorToast } from "@/lib/toast/error-toast"
import { creatorPlatformLabels, formatCount } from "@/lib/viral/creators"
import { hookTypeLabel, type HookTypeChoice } from "@/lib/viral/hook-types"
import { formatTimecode } from "@/lib/viral/viral-breakdown"
import { cn } from "@/lib/utils"
import type { WriterPrice } from "@/lib/viral/writers"

/**
 * One hook on Library → Hooks (`workspace/docs/library.md`): the words with
 * Copy, its type, the person's tags, and Write hooks like this. An analysed
 * video's hook also shows the video and the projects that analysed it, and
 * Open in the project plays it there from the hook's first moment. Your own
 * hook shows its link instead, and its ⋮ edits and deletes it; it has no
 * Open in the project, because there is no video.
 */
export function LibraryHookPanel({
  hook,
  tags,
  choices,
  projects,
  writeForId,
  ideasPrice,
  onChanged,
  onDeleted,
}: {
  hook: LibraryHook
  /** Every tag this person has used, offered as they type. */
  tags: string[]
  /** The fixed types and the person's own. */
  choices: HookTypeChoice[]
  /** The person's own projects, samples left out: the ones hooks can be written for. */
  projects: { id: string; name: string }[]
  /** The project picked on the left, or the first one. */
  writeForId: string | null
  ideasPrice: WriterPrice
  onChanged: (hook: LibraryHook) => void
  onDeleted: (hook: OwnLibraryHook) => void
}) {
  const navigate = useNavigate()
  const typeLabel = hookTypeLabel(hook.typeId, choices)

  const { copied, flash } = useCopiedFlash()
  async function copy() {
    try {
      await navigator.clipboard.writeText(hook.text)
      flash()
    } catch {
      showErrorToast("The hook could not be copied. Select the words and copy them instead.")
    }
  }

  async function saveTags(next: string[]) {
    try {
      onChanged({ ...hook, tags: await saveHookTagsFn(hook, next) })
      return true
    } catch (error) {
      showErrorToast(getViralErrorMessage(error))
      return false
    }
  }

  function openIn(projectId: string) {
    if (hook.kind !== "video") return
    // The research project the reel was found in, in IG Research (`ig-research.md`).
    void navigate({
      to: "/admin/projects",
      search: { tool: "ig-research", research: projectId, open: hook.key, at: hook.hook.startMs > 0 ? hook.hook.startMs : undefined },
    })
  }

  const home = hook.kind === "video" ? (hook.projects[0] ?? null) : null
  // The Content project the reel's research is filed under, since a carousel is a project's (`ig-research.md`).
  const carouselProject = home?.contentProjectId ?? writeForId ?? projects[0]?.id ?? null

  return (
    <RecordFrame
      avatar={hook.kind === "video" ? <SocialIcon social={hook.platform} /> : <QuoteIcon />}
      title={hook.kind === "video" ? hook.title : "Your hook"}
      line={
        hook.kind === "video"
          ? hook.channelName
            ? `${creatorPlatformLabels[hook.platform]} · ${hook.channelName}`
            : creatorPlatformLabels[hook.platform]
          : (typeLabel ?? "No type yet")
      }
      hideLabel="Hide the hook"
      // A card's heading wraps, as a tool's does in the editor: "More like this" was cut at 1280.
      bodyClassName="gap-3.75 [&_[data-panel-card-heading]_.truncate]:whitespace-normal"
      actions={
        hook.kind === "video" ? (
          <RecordMenu
            label="Hook menu"
            actions={[
              { label: "Copy the hook", icon: <CopyIcon className="size-4" />, onSelect: () => void copy() },
              ...hook.projects.map((project) => ({
                label: `Open in ${project.name}`,
                icon: <PlayIcon className="size-4" />,
                onSelect: () => openIn(project.id),
              })),
            ]}
          />
        ) : (
          <OwnHookMenu hook={hook} choices={choices} onCopy={() => void copy()} onChanged={onChanged} onDeleted={onDeleted} />
        )
      }
      body={
        <>
          {hook.kind === "video" ? (
            <figure className="mx-auto mb-3.75 aspect-[9/16] w-32 overflow-hidden rounded-md bg-muted">
              <CoverImage
                src={hook.thumbnailUrl}
                className="size-full object-cover"
                fallback={
                  <span className="grid size-full place-items-center">
                    <FilmIcon className="size-5 text-muted-foreground" />
                  </span>
                }
              />
            </figure>
          ) : null}
          <PanelCard icon={<AnchorIcon />} storageId="viral-library-hook" title="Hook" meta={typeLabel ?? "No type yet"}>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3 text-sm break-words">
              <p className="font-medium">"{hook.text}"</p>
              {hook.kind === "video" ? (
                <p className="text-xs text-muted-foreground tabular-nums">
                  {formatTimecode(hook.hook.startMs)} to {formatTimecode(hook.hook.endMs)}
                </p>
              ) : hook.link ? (
                <a
                  href={hook.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground underline"
                >
                  <ExternalLinkIcon className="size-3.5 shrink-0" aria-hidden />
                  <span className="truncate">{hook.link}</span>
                </a>
              ) : null}
              <div>
                <Button type="button" variant="outline" size="sm" onClick={() => void copy()}>
                  <CopyLabel label="Copy" copied={copied} />
                </Button>
              </div>
            </div>
          </PanelCard>
          <PanelCard icon={<TagIcon />} storageId="viral-library-hook-tags" title="Tags">
            <TagField id={`library-hook-tags-${hook.id}`} value={hook.tags} known={tags} onChange={saveTags} inTagsCard />
          </PanelCard>
          <HookIdeasCards hook={hook} projects={projects} writeForId={writeForId} price={ideasPrice} />
          {hook.kind === "video" ? (
            <PanelCard icon={<InfoIcon />} storageId="viral-library-hook-details" title="Details">
              <dl className="grid gap-2 text-sm">
                <Detail label="Views" value={formatCount(hook.views)} />
                <Detail label="Winner" value={hook.winner ? "Yes" : "No"} />
                <Detail label="Analysed in" value={hook.projects.map((project) => project.name).join(", ") || "None"} />
              </dl>
            </PanelCard>
          ) : null}
        </>
      }
      footer={
        home || carouselProject ? (
          // Each button shows its whole word, one a line where two do not fit side by side (`FOOT_BUTTONS`).
          <div className={FOOT_BUTTONS}>
            {home ? (
              <Button
                type="button"
                aria-label={`Open in ${home.name}`}
                className={cn(FOOT_BUTTON, "overflow-hidden")}
                onClick={() => openIn(home.id)}
              >
                <PlayIcon />
                {/* "Open in" always shows, and a long project name cuts short inside the button instead of running
                    past the panel's edge (Polish/01 Part 13, again in Polish/07 Part 27). */}
                <span className="shrink-0">Open in </span>
                <span className="-ml-0.5 min-w-0 truncate">{home.name}</span>
              </Button>
            ) : null}
            {/* The hook as a carousel's cover (Tyler, 27 Nov 2026: "Hook → Make a carousel"): in the project its
                video belongs to, or for your own hook the project picked on the left, else the first. */}
            {carouselProject ? (
              <MakeCarouselButton
                projectId={carouselProject}
                cover={hook.text}
                words={hook.kind === "video" ? `${hook.title}\n\nThe hook: ${hook.text}` : `The hook: ${hook.text}`}
                className={FOOT_BUTTON}
              />
            ) : null}
          </div>
        ) : undefined
      }
    />
  )
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right font-medium">{value}</dd>
    </div>
  )
}
