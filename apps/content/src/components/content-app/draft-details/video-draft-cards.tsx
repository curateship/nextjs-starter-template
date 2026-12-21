import * as React from "react"
import { Link } from "@tanstack/react-router"
import {
  ClapperboardIcon,
  ExternalLinkIcon,
  FileTextIcon,
  ImageIcon,
  LightbulbIcon,
  PencilIcon,
  SendIcon,
  SubtitlesIcon,
} from "lucide-react"

import { CARD_BUTTON, CardNote, DraftCard, FactRows } from "@/components/content-app/draft-details/draft-card"
import { CopyLabel } from "@/components/content-app/copy-label"
import { useCopiedFlash } from "@/components/content-app/use-copied-flash"
import { CopyPlayer, ExportPlayer, ThumbnailCard } from "@/components/content-app/draft-details/video-thumbnail-card"
import { useDraftPlace } from "@/components/content-app/draft-details/draft-place"
import { AiMadeLines, ExportsCard, RetentionCard } from "@/components/content-app/draft-details/draft-export-cards"
import { Button } from "@/components/ui/button"
import { CoverImage } from "@/components/viral/cover-image"
import { useKeptDescription } from "@/components/video-editor/subtitles-description"
import { SubtitleDownloadMenu } from "@/components/video-editor/subtitle-file-actions"
import { editedWhen, upperFirst } from "@/lib/content-app/edited-when"
import {
  networkNames,
  standingWords,
  newestReadyExport,
  timelineSounds,
  type DraftArchiveCopy,
  type DraftExports,
  type VideoDraftDetails,
  videoSizeText,
} from "@/lib/content-app/draft-details"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { cn } from "@/lib/utils"
import { showErrorToast } from "@/lib/toast/error-toast"
import { NETWORK_NAMES, type Network } from "@/lib/social/networks"
import { videoFrameRate } from "@/lib/video/footage-frame-rate"
import { formatCents, type VideoSpend } from "@/lib/video/project-spend"
import type { RenderJobSummary } from "@/lib/api/video/exports"
import type { ArchiveItemView } from "@/lib/api/archive/items"
import type { Subtitle } from "@/lib/video/subtitles"
import { formatClock } from "@/lib/video/timeline-utils"
import { mainThumbnail } from "@/lib/video/main-thumbnail"
import { descriptionCount, descriptionCountWords } from "@/lib/video/video-description"

/**
 * A video draft's panel, the same cards in the same order on a project's
 * Content tab and in the editor with no clip picked
 * (`workspace/docs/draft-panel.md`). What the editor knows better than the
 * last save, such as the length while a clip is being dragged, comes in
 * `live`; the rest is the server's read.
 */

/** What the open editor knows as it changes, ahead of the next save. */
export type LiveVideo = {
  aspect: string
  durationMs: number
  clips: number
  lanes: number
  /** Left out in the editor, whose Frame rate card under these says it and changes it. */
  frameRate?: string
  sounds: { clipId: string; name: string; startMs: number }[]
  /** Picks a sound's clip on the timeline. */
  pickSound: (clipId: string) => void
  /** The subtitle lines as they are in the editor, ahead of the next save. */
  subtitles?: Subtitle[]
  /** Sends the editor's waiting save, so a downloaded file has the lines as they are. */
  saveFirst?: () => Promise<unknown>
}

/**
 * Where the draft stands, and what is still on its way (Parts 11 and 20).
 * Drawn above the cards in both places; the editor leaves out where it stands
 * (`standing={false}`), because its header says that beside the video's name.
 * The flow that made it is a row of the Video card.
 */
export function DraftStandingLines({
  exports,
  wentOut,
  preparing,
  standing = true,
}: {
  exports: DraftExports
  wentOut: DraftArchiveCopy[]
  preparing?: number
  standing?: boolean
}) {
  const { guest } = useDraftPlace()
  const said = standing ? standingWords(exports, wentOut, guest) : null
  if (!said && !preparing) return null
  return (
    <div className="grid gap-1">
      {said ? <p className="text-sm font-medium">{said}</p> : null}
      {preparing ? (
        <p className="text-sm text-muted-foreground">
          {preparing === 1 ? "1 clip is still getting ready to scrub." : `${preparing} clips are still getting ready to scrub.`}
        </p>
      ) : null}
    </div>
  )
}

/** Every card of a video draft, in order. */
export function VideoDraftCards({
  details,
  live,
  spend,
  onChanged,
  postedCopyId,
  copy,
  status,
}: {
  details: VideoDraftDetails
  live: LiveVideo | null
  /** The editor's own reading, which it refreshes after each AI call; the read's otherwise. */
  spend: VideoSpend | null
  onChanged: () => void
  /**
   * The posting copy whose status is in the Video card on a finished video's panel. Where it went out leaves that
   * copy out rather than say it twice, and shows the video's other copies (Polish/15 Part 13).
   */
  postedCopyId?: string
  /** The posting copy on show on a finished video's panel, for the Video card's player. */
  copy?: ArchiveItemView
  /** Where that copy went out and the drafts it waits in (`StatusLines`), for the Video card. */
  status?: React.ReactNode
}) {
  const { guest } = useDraftPlace()
  return (
    <>
      <ThisVideoCard
        details={details}
        live={live}
        sounds={live?.sounds ?? (details.saved ? timelineSounds(details.saved.timeline.tracks) : [])}
        spend={guest ? null : spend}
        copy={copy}
        status={status}
      />
      <DescriptionCard videoId={details.id} saved={details.description} />
      <ThumbnailCard details={details} />
      <SubtitlesCard videoId={details.id} lines={live?.subtitles ?? details.subtitles} saveFirst={live?.saveFirst} />
      <OriginCard details={details} />
      <ExportsCard
        exports={details.exports}
        picture={mainThumbnail(details.thumbnails)?.picture_url ?? null}
        youtube={guest ? null : { projectId: details.projectId, wentOut: details.wentOut, channels: details.youtubeChannels }}
        onChanged={onChanged}
      />
      {guest ? null : <OtherCopiesWentOut wentOut={details.wentOut} postedCopyId={postedCopyId} />}
      {details.youtubeExportId ? <RetentionCard exportId={details.youtubeExportId} /> : null}
    </>
  )
}

/** Past this, the Description card shows the start of the words, with Show all. */
const DESCRIPTION_LINES = 6

/**
 * The video's YouTube description, under This video (Tyler, 7 Dec 2026: "add
 * a new block for the discription under this video block"). It shows the
 * words and copies them; they are written in the editor's Tools, Description,
 * which Edit opens, in place in the editor and in the editor from Content
 * (youtube-description.md). In the editor the words follow what Tools saves.
 */
export function DescriptionCard({ videoId, saved }: { videoId: string; saved: string }) {
  const { where, openPanel } = useDraftPlace()
  const kept = useKeptDescription(videoId)
  const words = (where === "editor" ? (kept ?? saved) : saved).trim()
  const [all, setAll] = React.useState(false)
  const long = words.split("\n").length > DESCRIPTION_LINES || words.length > 320
  const count = descriptionCount(words)
  const { copied, flash } = useCopiedFlash()

  async function copy() {
    try {
      await navigator.clipboard.writeText(words)
      flash()
    } catch {
      showErrorToast("The description could not be copied. Try again.")
    }
  }

  return (
    <DraftCard id="description" title="Description" icon={<FileTextIcon />}>
      {words ? (
        <div className="grid gap-1">
          <p
            className={cn(
              "text-sm whitespace-pre-wrap text-muted-foreground [overflow-wrap:anywhere]",
              long && !all ? "line-clamp-6" : null
            )}
          >
            {words}
          </p>
          {long ? (
            // Drawn as the panel's other Show all, in FoldedText (Polish/10 Part 15).
            <button
              type="button"
              className="justify-self-start text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
              onClick={() => setAll((open) => !open)}
            >
              {all ? "Show less" : "Show all"}
            </button>
          ) : null}
          {/* Past YouTube's 5,000 the card says so, as Tools does (Polish/10 Part 8); under it, nothing. */}
          {count.over ? <p className="text-sm font-medium text-destructive tabular-nums">{descriptionCountWords(count)}</p> : null}
        </div>
      ) : (
        <CardNote>No description yet.</CardNote>
      )}
      <div className="flex flex-wrap gap-2">
        {words ? (
          <Button type="button" variant="outline" size="sm" className={CARD_BUTTON} onClick={() => void copy()}>
            <CopyLabel label="Copy" copied={copied} />
          </Button>
        ) : null}
        {openPanel ? (
          <Button type="button" variant="outline" size="sm" className={CARD_BUTTON} onClick={() => openPanel("description")}>
            <PencilIcon />
            {words ? "Edit" : "Write it"}
          </Button>
        ) : null}
      </div>
    </DraftCard>
  )
}

/**
 * The video's subtitle file, under the Description (Tyler, 7 Dec 2026: "add
 * another block for downloading subtitle file"). Download subtitles makes
 * the same file as the Subtitles panel's Download: timed to the newest
 * finished export, or to the timeline before there is one (subtitles.md).
 * With no lines it says so and opens the Subtitles panel to add them.
 */
export function SubtitlesCard({
  videoId,
  lines,
  saveFirst,
}: {
  videoId: string
  lines: Subtitle[]
  saveFirst?: () => Promise<unknown>
}) {
  const { openPanel } = useDraftPlace()
  const count = lines.filter((line) => line.text.trim()).length
  return (
    <DraftCard id="subtitles" title="Subtitles" icon={<SubtitlesIcon />}>
      <CardNote>
        {count
          ? `${count} ${plural(count, "line", "lines")}, as a file to upload on YouTube under Subtitles.`
          : "No subtitles yet."}
      </CardNote>
      <div className="flex flex-wrap gap-2">
        {count ? (
          <SubtitleDownloadMenu
            videoId={videoId}
            lines={lines}
            beforeRead={saveFirst}
            button={{ label: "Download subtitles", size: "sm", className: CARD_BUTTON }}
          />
        ) : openPanel ? (
          <Button type="button" variant="outline" size="sm" className={CARD_BUTTON} onClick={() => openPanel("subtitles")}>
            <SubtitlesIcon />
            Add subtitles
          </Button>
        ) : null}
      </div>
    </DraftCard>
  )
}

/**
 * Shape, size, length, clips, lanes, frame rate, template, and who changed it
 * last (Parts 1, 6 and 7), then the music and voices on it (Part 19) and what
 * it spent on AI, in the one card (Tyler, 3 Dec 2026: "these 2 cards should
 * share the "This video" card"). Two more were cards of their own until
 * 20 Dec 2026: a finished video's Status, after the facts ("Move the status
 * card into the video card"), and what the AI made in its newest finished
 * export, under AI spent.
 */
export function ThisVideoCard({
  details,
  live,
  sounds,
  spend,
  copy,
  status,
}: {
  details: VideoDraftDetails
  live: LiveVideo | null
  sounds: LiveVideo["sounds"]
  /** Null for a guest, who uses no AI. */
  spend: VideoSpend | null
  copy?: ArchiveItemView
  status?: React.ReactNode
}) {
  const { guest, openPanel, where } = useDraftPlace()
  const newest = newestReadyExport(details.exports)
  // The newest finished export plays at the foot; the editor plays the video itself, so it has none.
  const ready = where === "editor" ? null : newest
  // The copy itself when Wide or Tall is picked above, or when its export has been deleted and only the copy is left.
  const played = copy?.fileUrl && (copy.shapes.length > 1 || !ready) ? copy : null
  const aspect = live?.aspect ?? details.aspect
  const saved = details.saved
  const frameRate = live?.frameRate ?? (saved ? `${videoFrameRate(saved.frameRate.picked, saved.frameRate.footage)} frames a second` : "")
  const edited = `${upperFirst(editedWhen(details.updatedAt))}${details.lastEditedBy ? ` by ${details.lastEditedBy}` : ""}`
  const rows: [string, React.ReactNode][] = [
    ["Shape", aspect],
    ["Size", videoSizeText(aspect, details.footage4k, details.originalsDeleted)],
    ["Length", formatClock(live?.durationMs ?? details.durationMs)],
    ["Clips", String(live?.clips ?? details.clipCount)],
    ["Tracks", String(live?.lanes ?? details.lanes)],
    ...(frameRate ? ([["Frame rate", frameRate]] as [string, React.ReactNode][]) : []),
    ["Edited", edited],
  ]
  // The flow that made it, in the card rather than over the cards (Tyler, 20 Dec 2026: "put this in the video
  // card"). Its name opens the run on the project's Flow tab, to make a step again (Tyler, 28 Nov 2026). A guest
  // has no Flow tab, so the name is all they see.
  if (details.fromRun) {
    rows.push([
      "Flow",
      guest ? (
        details.fromRun.flowName
      ) : (
        <Link
          to="/admin/projects/$projectId"
          params={{ projectId: details.projectId }}
          search={{ pane: "flow", run: details.fromRun.runId }}
          className="truncate underline-offset-2 hover:text-foreground hover:underline"
        >
          {details.fromRun.flowName}
        </Link>
      ),
    ])
  }
  if (details.template) {
    rows.push([
      "Template",
      // A guest has no Templates panel, so the name is all they see.
      guest || !openPanel ? (
        details.template.name
      ) : (
        <button type="button" className="truncate underline-offset-2 hover:text-foreground hover:underline" onClick={() => openPanel("templates")}>
          {details.template.name}
        </button>
      ),
    ])
  }
  return (
    // "Video" since Tyler, 7 Dec 2026 ("Renaeme "This video" label to "Video""); the id keeps its folded state.
    <DraftCard id="this-video" title="Video" icon={<ClapperboardIcon />}>
      {/* One list, the headings as close as the rows (Tyler, 3 Dec 2026: "why is there spacing above and below it"). */}
      <div className="grid gap-2">
        <FactRows rows={rows} />
        {status ? (
          <section className="grid gap-2" aria-label="Status">
            <p className="text-sm font-medium">Status</p>
            {status}
          </section>
        ) : null}
        <SoundLines sounds={sounds} pickSound={live?.pickSound} />
        {spend ? <AiSpentLines spend={spend} /> : null}
        {newest ? <AiMadeSection job={newest} /> : null}
        {played ? (
          <CopyPlayer copy={played} details={details} />
        ) : ready ? (
          <ExportPlayer job={ready} details={details} poster={details.thumbnails.find((one) => one.is_main)?.picture_url ?? undefined} />
        ) : null}
      </div>
    </DraftCard>
  )
}

/** A long piece of writing folded after four lines, with Show all (Part 4). */
export function FoldedText({ text }: { text: string }) {
  const [all, setAll] = React.useState(false)
  const long = text.split("\n").length > 4 || text.length > 280
  return (
    <div className="grid gap-1">
      <p className={all ? "text-sm whitespace-pre-wrap" : "line-clamp-4 text-sm whitespace-pre-wrap"}>{text}</p>
      {long ? (
        <button type="button" className="justify-self-start text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline" onClick={() => setAll(!all)}>
          {all ? "Show less" : "Show all"}
        </button>
      ) : null}
    </div>
  )
}

/** What the video was asked for in Promo, or the script and notes sent from Research (Part 4). Nothing when neither. */
export function OriginCard({ details }: { details: VideoDraftDetails }) {
  const { promoBrief, viralScript, viralNotes, viralVaultUrl } = details.origin
  if (!promoBrief?.trim() && !viralScript?.trim() && !viralNotes?.trim()) return null
  return (
    // "Where it came from" wrapped at 1440 and was cut at 1280 in the editor's right panel (Polish/07 Part 16).
    <DraftCard id="came-from" title="Came from" icon={<LightbulbIcon />}>
      {promoBrief?.trim() ? (
        <div className="grid gap-1">
          <p className="text-sm font-medium">Asked for in the project</p>
          <FoldedText text={promoBrief.trim()} />
        </div>
      ) : null}
      {viralScript?.trim() ? (
        <div className="grid gap-1">
          <p className="text-sm font-medium">Script from Research</p>
          <FoldedText text={viralScript.trim()} />
        </div>
      ) : null}
      {viralNotes?.trim() ? (
        <div className="grid gap-1">
          <p className="text-sm font-medium">Your notes</p>
          <FoldedText text={viralNotes.trim()} />
        </div>
      ) : null}
      {viralVaultUrl ? (
        <a href={viralVaultUrl} className="inline-flex items-center gap-1 text-sm underline-offset-2 hover:underline">
          Open the idea in the Vault
          <ExternalLinkIcon className="size-3.5" />
        </a>
      ) : null}
    </DraftCard>
  )
}

/**
 * Where it went out, less the copy whose status is already above it on a finished panel: no card when that
 * copy was the only one (Polish/15 Part 13). With no `postedCopyId`, as on a draft or in the editor, every copy.
 */
export function OtherCopiesWentOut({ wentOut, postedCopyId }: { wentOut: DraftArchiveCopy[]; postedCopyId?: string }) {
  if (!postedCopyId) return <WentOutCard wentOut={wentOut} />
  const others = wentOut.filter((copy) => copy.id !== postedCopyId)
  return others.length ? <WentOutCard wentOut={others} /> : null
}

/** Each Archive copy of the video's exports and where it was posted (Part 10). */
function WentOutCard({ wentOut }: { wentOut: DraftArchiveCopy[] }) {
  return (
    <DraftCard id="went-out" title="Where it went out" icon={<SendIcon />}>
      {!wentOut.length ? (
        <CardNote>
          {/* Since Features/08 Part 2 a video's finished export goes there by itself too (Polish/13 Part 6). */}
          Nothing from it is ready to post yet. A finished export gets ready by itself.
        </CardNote>
      ) : (
        <ul className="grid gap-3">
          {wentOut.map((copy) => {
            const posted = copy.posts.filter((post) => post.postedAt)
            return (
              <li key={copy.id} className="grid grid-cols-[2.5rem_minmax(0,1fr)] items-start gap-2">
                <span className="flex size-10 items-center justify-center overflow-hidden rounded-md bg-muted">
                  <CoverImage src={copy.coverUrl || null} className="size-full object-cover" fallback={<ImageIcon className="size-4 text-muted-foreground" />} />
                </span>
                <span className="grid min-w-0 gap-0.5">
                  <Link
                    to="/admin/projects/$projectId"
                    params={{ projectId: copy.projectId }}
                    search={{ archive: "1", open: copy.id }}
                    className="truncate text-sm font-medium underline-offset-2 hover:underline"
                  >
                    {copy.title || "Untitled"}
                  </Link>
                  {posted.length ? (
                    posted.map((post, index) => (
                      <span key={index} className="flex min-w-0 flex-wrap items-center gap-x-1 text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">{NETWORK_NAMES[post.network as Network] ?? post.network}</span>
                        {post.handle ? <span>as {post.handle}</span> : null}
                        <span>· {formatDate(post.postedAt)}</span>
                        {post.views !== null ? <span>· {post.views.toLocaleString()} views</span> : null}
                        {post.url ? (
                          <a href={post.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-foreground underline-offset-2 hover:underline">
                            Open
                            <ExternalLinkIcon className="size-3" />
                          </a>
                        ) : null}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-muted-foreground">Exported, not posted.</span>
                  )}
                  {copy.drafts.length ? (
                    <span className="text-xs text-muted-foreground">Draft waiting in {networkNames(copy.drafts)}.</span>
                  ) : null}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </DraftCard>
  )
}

/**
 * The video this is a copy of and its own copies (Part 5), as the ⋮'s
 * Languages tab shows them (Tyler, 3 Dec 2026: "move the langages card as a
 * tab here"). Another language, which makes one, is on the General tab.
 */
export function LanguagesList({ details, showVideo }: { details: VideoDraftDetails; showVideo: (videoId: string) => void }) {
  const linkClass = "truncate text-left underline-offset-2 hover:underline"
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 px-3 pt-2 pb-2 text-sm">
      {details.original ? (
        <p className="flex min-w-0 flex-wrap gap-x-1">
          <span className="text-muted-foreground">{details.language ? `${details.language} copy of` : "A copy of"}</span>
          <button type="button" className={linkClass} onClick={() => showVideo(details.original!.id)}>
            {details.original.name}
          </button>
        </p>
      ) : details.language && !details.copies.length ? (
        <p className="text-muted-foreground">Speaks {details.language}.</p>
      ) : null}
      {details.copies.length ? (
        <ul className="grid gap-1">
          {details.copies.map((copy) => (
            <li key={copy.id} className="flex min-w-0 items-baseline justify-between gap-3">
              <button type="button" className={linkClass} onClick={() => showVideo(copy.id)}>
                {copy.name}
              </button>
              <span className="shrink-0 text-muted-foreground">{copy.language ?? ""}</span>
            </li>
          ))}
        </ul>
      ) : !details.original ? (
        <p className="text-muted-foreground">No copies in other languages yet. Another language on the General tab makes one.</p>
      ) : null}
    </div>
  )
}

/** The songs, sound effects and voiceovers on the timeline, by name (Part 19). In the editor a name picks its clip. */
function SoundLines({ sounds, pickSound }: { sounds: LiveVideo["sounds"]; pickSound?: (clipId: string) => void }) {
  // The heading stays when the timeline has none, with no sentence under it (Tyler, 3 Dec 2026: "I said to remove
  // the text, not the heading").
  return (
    <section className="grid gap-2" aria-label="Music and voices">
      <p className="text-sm font-medium">Music and voices</p>
      {sounds.length ? (
        <ul className="grid gap-2 text-sm">
          {sounds.map((sound) => (
            <li key={sound.clipId} className="flex min-w-0 items-baseline justify-between gap-3">
              {pickSound ? (
                <button type="button" className="truncate text-left underline-offset-2 hover:underline" onClick={() => pickSound(sound.clipId)}>
                  {sound.name}
                </button>
              ) : (
                <span className="truncate">{sound.name}</span>
              )}
              <span className="shrink-0 text-muted-foreground tabular-nums">{formatClock(sound.startMs)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}

/** What the AI made in the newest finished export, under what it spent. */
function AiMadeSection({ job }: { job: RenderJobSummary }) {
  return (
    <section className="grid gap-2" aria-label="What AI made">
      <p className="text-sm font-medium">What AI made</p>
      <AiMadeLines job={job} />
    </section>
  )
}

/** What the video has spent on AI, by tool, against its limit and the whole project's (Part 1). */
function AiSpentLines({ spend }: { spend: VideoSpend }) {
  return (
    <section className="grid gap-2" aria-label="AI spent">
      <p className="text-sm font-medium">AI spent</p>
      <FactRows
        rows={[
          ["This video", formatCents(spend.total_cents)],
          ["Spend limit", spend.limit_cents === null ? "None" : formatCents(spend.limit_cents)],
          ["Whole project", formatCents(spend.project_total_cents)],
        ]}
      />
      {spend.by_tool.length ? (
        <ul className="grid gap-2" aria-label="AI spent on this video, by tool">
          {spend.by_tool.map((line) => (
            <li key={line.label} className="flex items-baseline justify-between gap-3 text-sm text-muted-foreground">
              <span className="truncate">{line.label}</span>
              <span className="tabular-nums">{formatCents(line.cents)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
