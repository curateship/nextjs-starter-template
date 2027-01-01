import { useNavigate } from "@tanstack/react-router"
import { AtSignIcon, ClockIcon, EyeIcon, FilmIcon, FolderOpenIcon, GlobeIcon, LinkIcon, PlayIcon, QuoteIcon, ShapesIcon, TrophyIcon } from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { PropertyFact, PropertyLong, PropertyMenuRow, PropertyRows } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
import { CoverImage } from "@/components/viral/cover-image"
import { useCarouselAction, useCopyAction, useLinkActions } from "@/components/viral/idea-actions"
import { HookIdeasCards } from "@/components/viral/library-hook-ideas"
import { NO_TYPE } from "@/components/viral/new-hook"
import { RecordMedia } from "@/components/viral/record-media"
import { SocialIcon } from "@/components/viral/social-icon"
import { TagsCard } from "@/components/viral/vault-tags"
import { getViralErrorMessage } from "@/lib/api/viral/viral"
import { saveHookTagsFn, updateOwnHookFn, type LibraryHook, type OwnLibraryHook } from "@/lib/api/viral/viral-library"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { creatorPlatformLabels, formatCount } from "@/lib/viral/creators"
import { hookTypeLabel, type HookTypeChoice } from "@/lib/viral/hook-types"
import { cleanHookLink, OWN_HOOK_LINK_MAX, OWN_HOOK_WORDS_MAX } from "@/lib/viral/library"
import { formatTimecode } from "@/lib/viral/viral-breakdown"
import type { WriterPrice } from "@/lib/viral/writers"

/**
 * One hook on Library → Hooks (`workspace/docs/library.md`): its words and
 * type, the person's tags, and Write hooks like this. An analysed video's hook
 * also shows the video and the projects that analysed it, and Open in the
 * project plays it there from the hook's first moment. Your own hook's words,
 * link and type are changed in Details, each saving itself; it has no Open in
 * the project, because there is no video.
 */
export function LibraryHookPanel({
  hook,
  tags,
  choices,
  projects,
  writeForId,
  ideasPrice,
  actions,
  onChanged,
}: {
  hook: LibraryHook
  /** Every tag this person has used, offered as they type. */
  tags: string[]
  /** The fixed types and the person's own. */
  choices: HookTypeChoice[]
  /** The person's own projects, samples left out: the ones hooks can be written for. */
  projects: { id: string; name: string }[]
  /** The project a saved view holds, or the first one. */
  writeForId: string | null
  ideasPrice: WriterPrice
  /** What the list does to a hook too: Delete, for your own. */
  actions: RecordAction[]
  onChanged: (hook: LibraryHook) => void
}) {
  const navigate = useNavigate()
  const typeLabel = hookTypeLabel(hook.typeId, choices)

  async function save(job: () => Promise<LibraryHook>) {
    dismissErrorToast()
    try {
      onChanged(await job())
    } catch (error) {
      showErrorToast(getViralErrorMessage(error))
    }
  }

  const found = hook.kind === "video" ? hook : null
  const home = found?.projects[0] ?? null
  // The research project the reel was found in, in IG Research (`ig-research.md`).
  const openIn = (one: { id: string; name: string }): RecordAction => ({
    tick: one === home ? "open-in" : `open-in-${one.id}`,
    label: `Open in ${one.name}`,
    short: "Open video",
    icon: PlayIcon,
    primary: one === home,
    act: () =>
      void navigate({
        to: "/admin/projects",
        search: { tool: "ig-research", research: one.id, open: found?.key, at: found && found.hook.startMs > 0 ? found.hook.startMs : undefined },
      }),
  })

  const copy = useCopyAction({
    tick: "copy-words",
    label: "Copy the hook",
    words: hook.text,
    failed: "The hook could not be copied. Select the words and copy them instead.",
  })
  const heardAt = useLinkActions(found ? null : (hook as OwnLibraryHook).link, "its page")
  // The hook as a carousel's cover (Tyler, 27 Nov 2026: "Hook → Make a carousel"), in the Content project the
  // reel's research is filed under, since a carousel is a project's (`ig-research.md`).
  const carouselProject = home?.contentProjectId ?? writeForId ?? projects[0]?.id ?? null
  const carousel = useCarouselAction({
    projectId: carouselProject ?? "",
    cover: hook.text,
    words: found ? `${found.title}\n\nThe hook: ${hook.text}` : `The hook: ${hook.text}`,
  })

  return (
    <RecordFrame
      avatar={found ? <SocialIcon social={found.platform} /> : <QuoteIcon />}
      title={hook.text}
      line={found ? null : "Your hook"}
      hideLabel="Hide the hook"
      body={
        <>
          {found?.thumbnailUrl ? (
            <RecordMedia>
              <CoverImage
                src={found.thumbnailUrl}
                className="mx-auto max-h-[40vh] object-contain"
                fallback={
                  <span className="grid h-24 place-items-center">
                    <FilmIcon className="size-5 text-muted-foreground" />
                  </span>
                }
              />
            </RecordMedia>
          ) : null}
          <RecordDetails storageId="viral-library-hook">
            <PropertyRows>
              {hook.kind === "video" ? (
                <>
                  <PropertyLong icon={<QuoteIcon />} label="Words">
                    {hook.text}
                  </PropertyLong>
                  <PropertyFact icon={<FilmIcon />} label="Video" value={hook.title} />
                  <PropertyFact icon={<ClockIcon />} label="Said at" value={`${formatTimecode(hook.hook.startMs)} to ${formatTimecode(hook.hook.endMs)}`} />
                  <PropertyFact icon={<ShapesIcon />} label="Type" value={typeLabel ?? "None"} tone={typeLabel ? "plain" : "empty"} />
                  <PropertyFact icon={<GlobeIcon />} label="From" value={creatorPlatformLabels[hook.platform]} />
                  <PropertyFact icon={<AtSignIcon />} label="By" value={hook.channelName || "None"} tone={hook.channelName ? "plain" : "empty"} />
                  <PropertyFact icon={<EyeIcon />} label="Views" value={hook.views === null ? "None" : formatCount(hook.views)} tone={hook.views === null ? "empty" : "plain"} />
                  <PropertyFact icon={<TrophyIcon />} label="Winner" value={hook.winner ? "Yes" : "No"} />
                  <PropertyFact
                    icon={<FolderOpenIcon />}
                    label="Analysed in"
                    value={hook.projects.map((project) => project.name).join(", ") || "None"}
                    tone={hook.projects.length ? "plain" : "empty"}
                  />
                </>
              ) : (
                <>
                  <PropertyTextRow
                    icon={<QuoteIcon />}
                    label="Words"
                    value={hook.text}
                    multiline
                    maxLength={OWN_HOOK_WORDS_MAX}
                    onCommit={(words) => {
                      if (!words) {
                        showErrorToast("A hook needs its words. Delete it instead if you don't want it.")
                        return false
                      }
                      void save(() => updateOwnHookFn(hook.id, { words }))
                    }}
                  />
                  <PropertyTextRow
                    icon={<LinkIcon />}
                    label="Link"
                    name="Where you heard it"
                    value={hook.link ?? ""}
                    maxLength={OWN_HOOK_LINK_MAX}
                    inputMode="url"
                    placeholder="https://"
                    onCommit={(link) => {
                      if (link && !cleanHookLink(link)) {
                        showErrorToast("The link has to start with http:// or https://.")
                        return false
                      }
                      void save(() => updateOwnHookFn(hook.id, { link }))
                    }}
                  />
                  <PropertyMenuRow
                    icon={<ShapesIcon />}
                    label="Type"
                    value={typeLabel ?? "None"}
                    tone={typeLabel ? "plain" : "empty"}
                    selected={hook.typeId ?? NO_TYPE}
                    options={[{ value: NO_TYPE, label: "No type" }, ...choices.map((choice) => ({ value: choice.id, label: choice.label }))]}
                    onPick={(value) => void save(() => updateOwnHookFn(hook.id, { typeId: value === NO_TYPE ? null : value }))}
                  />
                </>
              )}
            </PropertyRows>
          </RecordDetails>
          <TagsCard
            id={`library-hook-tags-${hook.id}`}
            storageId="viral-library-hook-tags"
            value={hook.tags}
            known={tags}
            onSave={(next) => save(async () => ({ ...hook, tags: await saveHookTagsFn(hook, next) }))}
          />
          <HookIdeasCards hook={hook} projects={projects} writeForId={writeForId} price={ideasPrice} />
        </>
      }
      footer={
        <RecordFooter
          kind="content-hook"
          defaults={["open-in", "copy-words", "carousel"]}
          label="More for this hook"
          actions={[...(found?.projects.map(openIn) ?? []), copy, ...(carouselProject ? [carousel] : []), ...heardAt, ...actions]}
        />
      }
    />
  )
}
