import * as React from "react"
import {
  ArrowLeftIcon,
  FolderInputIcon,
  FolderOpenIcon,
  PlayIcon,
  ChartLineIcon,
  ImageIcon,
  LightbulbIcon,
} from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { ChannelAvatar, Figures } from "@/components/content-app/channel-tracker/tally-parts"
import { useVaultProject, VaultProjectProvider } from "@/components/content-app/ig-research/vault-project"
import { InstagramEmbed } from "@/components/content-app/instagram-embed"
import { DetailNote, DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { AnalyseSection } from "@/components/viral/analyse-section"
import { TopCommentsCard } from "@/components/viral/comments-card"
import { Slides } from "@/components/viral/player-panel"
import { FOOT_BUTTON, FOOT_BUTTONS } from "@/components/viral/send-to-video"
import {
  fileIgTally,
  getIgTrackerErrorMessage,
  loadIgPostCommentsFn,
  loadIgPostReadsFn,
  loadIgPostVideoFn,
  readIgPostCommentsFn,
} from "@/lib/api/content-app/ig-tracker"
import type { ProjectRow } from "@/lib/api/social/projects"
import { getSavedVideoErrorMessage, loadSavedVideoDetail, type SavedVideoDetail } from "@/lib/api/viral/viral-videos"
import {
  engagementOf,
  engagementPer100,
  MEASURE_WORD,
  postUrl,
  signedCount,
  TRACKER_WORDS,
  type IgPost,
  type IgPostRead,
  type IgTallyView,
  type TrackerNetwork,
} from "@/lib/content-app/ig-tracker/ig-tally"
import { isOutlier, OUTLIER_TIMES, timesText } from "@/lib/content-app/outliers"
import { formatDate, formatDateTime } from "@/lib/format/format-time"
import { focusRing } from "@/lib/layout/focus-ring"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { formatCount, formatDuration, isSavedVideoWorking } from "@/lib/viral/creators"
import type { ViralVideo } from "@/lib/viral/viral"

/** While the saved copy downloads or the AI watches it, the panel asks again this often, as IG Research's does. */
const SAVED_POLL_MS = 3_000

/** What a post's panel needs of its account. */
type PostAccount = Pick<IgTallyView, "id" | "network" | "handle" | "followers" | "projectId" | "isSample">

/**
 * One post on the right (`workspace/docs/ig-account-tracker.md`): the reel in
 * Instagram's own embed, a carousel's slides, or a photo; then its numbers,
 * what it is (outlier, pinned, paid, collab, sound), its plays run by run
 * (Part 22), its top comments on a press (Part 29), and for a reel or a
 * carousel IG Research's Analyse with AI, Save to vault, Make a draft and
 * Make a carousel like it (Parts 27 and 28), into the tally's project.
 */
export function IgPostRecord({
  post,
  tally,
  projects,
  outlier,
  onBack,
  from,
  onFiled,
}: {
  post: IgPost
  tally: PostAccount
  projects: ProjectRow[]
  /** The post against its account's usual: undefined with too few posts to say, null while that is worked out. */
  outlier: number | undefined | null
  /** Back to the account's summary, on the account's own tally. */
  onBack?: () => void
  /** On New posts, where the post's account is not the page: its picture, and the way to its tally. */
  from?: { avatarUrl: string | null; onOpenTally: () => void }
  /** The tally was filed under the project picked; the screen reads itself again. */
  onFiled: () => void | Promise<void>
}) {
  const [footer, setFooter] = React.useState<HTMLDivElement | null>(null)
  const engagement = engagementOf(post, { network: tally.network, followers: tally.followers })
  const url = postUrl(post, tally.network, tally.handle)
  const words = TRACKER_WORDS[tally.network]
  const project = projects.find((each) => each.id === tally.projectId) ?? null

  return (
    // Save to vault, Make a draft and Make a carousel go to the tally's project; filed under none, the first asks
    // which and files the tally under it, so it is asked once (`vault-project.tsx`).
    <VaultProjectProvider
      filedId={project?.id ?? null}
      projects={projects}
      file={(projectId) => fileIgTally(tally.id, projectId)}
      description="Ideas from this tally go in a project's Vault. The tally is filed under the one you pick, so this is asked once."
      onFiled={onFiled}
    >
      <RecordFrame
        avatar={
          from ? (
            <ChannelAvatar url={from.avatarUrl} className="size-6" />
          ) : (
            <Tooltip>
              <TooltipTrigger asChild>
                <button type="button" aria-label="Back to the account" onClick={onBack} className={cn("flex size-6 items-center justify-center rounded-md text-foreground hover:bg-accent", focusRing)}>
                  <ArrowLeftIcon />
                </button>
              </TooltipTrigger>
              <TooltipContent>Back to the account</TooltipContent>
            </Tooltip>
          )
        }
        title={post.title}
        // The day alone, which fits the header; the hour is the This post card's Posted row (polish batch 12).
        line={`${from ? `@${tally.handle}` : words.kinds[post.kind].slice(0, -1)} · ${formatDate(post.postedAt)}`}
        hideLabel="Hide the post"
        body={
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3.75 pt-3.75">
            <PostMedia post={post} sample={tally.isSample} network={tally.network} />
            <Figures
              items={[
                ...(post.kind === "reel" ? [{ label: "Views", value: formatCount(post.plays) }] : []),
                { label: "Likes", value: formatCount(post.likes) },
                { label: "Comments", value: formatCount(post.comments) },
                { label: "Engagement", value: engagementPer100(engagement, { followers: true, network: tally.network }) },
                ...(post.kind === "reel" ? [{ label: "Length", value: formatDuration(post.durationSeconds) || "-" }] : []),
              ]}
            />
            <div data-side-panel-body="" className="grid grid-cols-[minmax(0,1fr)]">
              <PanelCard icon={<ImageIcon />} storageId="ig-tally-post-details" title="This post">
                <DetailRows>
                  <DetailRow label="Posted" value={formatDateTime(post.postedAt)} />
                  <DetailRow
                    label="Against the usual"
                    value={outlier === null ? "-" : outlier === undefined ? "Too few posts to say" : isOutlier(outlier) ? `Outlier, ${timesText(outlier)}` : timesText(outlier)}
                  />
                  {post.pinned ? <DetailRow label="Pinned" value="Yes, on top of the profile" /> : null}
                  <DetailRow label="Paid partnership" value={post.paid ? (post.sponsors.length ? post.sponsors.map((name) => `@${name}`).join(", ") : "Yes") : "No"} />
                  {post.coauthors.length ? <DetailRow label="Posted with" value={post.coauthors.map((name) => `@${name}`).join(", ")} /> : null}
                  {post.kind === "carousel" ? <DetailRow label="Slides" value={post.slides.length ? String(post.slides.length) : "-"} /> : null}
                  {post.sound ? (
                    <DetailRow label="Sound" value={post.sound.original ? `Original audio · @${tally.handle}` : [post.sound.name, post.sound.artist].filter(Boolean).join(" · ") || "Untitled sound"} />
                  ) : null}
                  <DetailRow label="Numbers read" value={formatDateTime(post.readAt)} />
                </DetailRows>
                <DetailNote>
                  An outlier got {OUTLIER_TIMES} times its kind&apos;s usual {MEASURE_WORD[post.kind]} or more. Older posts keep the numbers of their last read.
                </DetailNote>
              </PanelCard>
              <PostReadsCard tallyId={tally.id} post={post} sample={tally.isSample} />
              <TopCommentsCard postKey={`${tally.id}:${post.code}`} load={() => loadIgPostCommentsFn(tally.id, post.code)} read={() => readIgPostCommentsFn(tally.id, post.code)} />
              {post.kind === "photo" ? null : project ? (
                <PostIdeas key={`${post.code}:${project.id}`} tally={tally} post={post} project={project} footer={footer} />
              ) : (
                <PickProjectCard />
              )}
            </div>
          </div>
        }
        footer={
          <>
            {/* Save to vault, Make a draft and Make a carousel, drawn here by the Analyse section. */}
            <div ref={setFooter} className={cn(FOOT_BUTTONS, "basis-full empty:hidden")} />
            {tally.isSample ? null : (
              <Button type="button" variant="outline" className={FOOT_BUTTON} asChild>
                <a href={url} target="_blank" rel="noreferrer noopener">
                  <span className="truncate">Open on {words.app}</span>
                </a>
              </Button>
            )}
            {from ? (
              <Button type="button" variant="outline" className={FOOT_BUTTON} onClick={from.onOpenTally}>
                <FolderOpenIcon />
                <span className="truncate">Open tally</span>
              </Button>
            ) : null}
          </>
        }
      />
    </VaultProjectProvider>
  )
}

/**
 * The reel in Instagram's own embed, which costs no reading account a post; a carousel's slides; a photo's
 * picture. A TikTok video plays in TikTok's own embed.
 */
function PostMedia({ post, sample, network }: { post: IgPost; sample: boolean; network: TrackerNetwork }) {
  if (post.kind === "carousel" && post.slides.length) return <Slides slides={post.slides} />
  if (sample) {
    return (
      <div className={cn("flex w-full flex-col items-center justify-center gap-2 rounded-xl bg-neutral-900 p-6 text-center", post.kind === "reel" ? "aspect-[9/16] max-h-[60vh]" : "aspect-square")}>
        <span aria-hidden className="grid size-10 place-items-center rounded-full bg-white/10 text-white">
          <PlayIcon className="size-4 fill-current" />
        </span>
        <p className="text-xs text-white/70">A sample has nothing to show.</p>
      </div>
    )
  }
  if (network === "instagram") return <InstagramEmbed kind={post.kind === "reel" ? "reel" : "p"} code={post.code} title={post.title} className="rounded-xl border" />
  return (
    <iframe
      src={`https://www.tiktok.com/embed/v2/${encodeURIComponent(post.code)}`}
      title={post.title}
      allow="autoplay; clipboard-write; encrypted-media; picture-in-picture"
      allowFullScreen
      className="aspect-[9/16] max-h-[60vh] w-full rounded-xl border-0 bg-black"
    />
  )
}

/** Part 22: the post's numbers at each run that read it, so a slow climber shows apart from a post that peaked on day one. */
function PostReadsCard({ tallyId, post, sample }: { tallyId: string; post: IgPost; sample: boolean }) {
  const [reads, setReads] = React.useState<IgPostRead[] | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [attempt, setAttempt] = React.useState(0)
  React.useEffect(() => {
    let live = true
    loadIgPostReadsFn(tallyId, post.code)
      .then((answer) => {
        if (live) setReads(answer)
      })
      .catch((failure: unknown) => {
        if (live) setError(getIgTrackerErrorMessage(failure))
      })
    return () => {
      live = false
    }
  }, [tallyId, post.code, attempt])
  const measure = (read: IgPostRead) => (post.kind === "reel" ? read.plays : read.likes)
  const word = MEASURE_WORD[post.kind]
  return (
    <PanelCard icon={<ChartLineIcon />} storageId="ig-tally-post-reads" title={post.kind === "reel" ? "Views run by run" : "Likes run by run"} meta={reads?.length || undefined}>
      {error ? (
        <ErrorRow
          message={error}
          onRetry={() => {
            setError(null)
            setAttempt((count) => count + 1)
          }}
        />
      ) : !reads ? (
        <LoadingRow label="Reading its runs" />
      ) : !reads.length ? (
        <p className="text-sm text-muted-foreground">No run has read it yet: it was read while older posts were filled in.</p>
      ) : (
        <div className="grid gap-2">
          <DetailRows>
            {reads.map((read, index) => {
              const value = measure(read)
              const before = index ? measure(reads[index - 1]) : null
              return (
                <DetailRow
                  key={read.runId}
                  label={formatDateTime(read.readAt)}
                  value={`${formatCount(value)} ${word}${value !== null && before !== null ? ` (${signedCount(value - before)})` : ""}`}
                />
              )
            })}
          </DetailRows>
          {reads.length === 1 ? (
            <p className="text-xs text-muted-foreground">{sample ? "Made-up numbers." : "One run so far. Each weekly run that reads it adds a line."}</p>
          ) : null}
        </div>
      )}
    </PanelCard>
  )
}

/** A tally filed under no project: ideas need a project's Vault, so this asks for one and files the tally under it. */
function PickProjectCard() {
  const resolve = useVaultProject("")
  return (
    <PanelCard icon={<LightbulbIcon />} storageId="ig-tally-post-ideas" title="Ideas">
      <div className="grid justify-items-start gap-2">
        <p className="text-sm text-muted-foreground">Analyse with AI, Save to vault and Make a draft go to a project&apos;s Vault, and this tally is filed under none.</p>
        <Button type="button" variant="outline" size="sm" onClick={() => void resolve()}>
          <FolderInputIcon />
          Pick a project
        </Button>
      </div>
    </PanelCard>
  )
}

/**
 * IG Research's Analyse with AI, Save to vault, Make a draft and Make a
 * carousel like it, on a tracked reel or carousel drawn as a find of the
 * tally's project (`igPostAsVideo`), unchanged.
 */
function PostIdeas({ tally, post, project, footer }: { tally: PostAccount; post: IgPost; project: ProjectRow; footer: HTMLElement | null }) {
  const [video, setVideo] = React.useState<ViralVideo | null>(null)
  const [saved, setSaved] = React.useState<SavedVideoDetail | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [attempt, setAttempt] = React.useState(0)

  const read = React.useCallback(async () => {
    const next = await loadIgPostVideoFn(tally.id, post.code)
    setVideo(next)
    if (next?.savedVideoId) setSaved(await loadSavedVideoDetail(next.savedVideoId))
  }, [tally.id, post.code])

  React.useEffect(() => {
    let live = true
    loadIgPostVideoFn(tally.id, post.code)
      .then(async (next) => {
        const detail = next?.savedVideoId ? await loadSavedVideoDetail(next.savedVideoId) : null
        if (!live) return
        setVideo(next)
        setSaved(detail)
      })
      .catch((failure: unknown) => {
        if (live) setError(getIgTrackerErrorMessage(failure))
      })
    return () => {
      live = false
    }
  }, [tally.id, post.code, attempt])

  // While the copy downloads or the AI watches it, ask again until it is ready or failed.
  React.useEffect(() => {
    if (!saved || !isSavedVideoWorking(saved.status)) return
    const timer = window.setInterval(() => {
      loadSavedVideoDetail(saved.id)
        .then(setSaved)
        .catch((failure: unknown) => showErrorToast(getSavedVideoErrorMessage(failure)))
    }, SAVED_POLL_MS)
    return () => window.clearInterval(timer)
  }, [saved])

  if (error) {
    return (
      <PanelCard icon={<LightbulbIcon />} storageId="ig-tally-post-ideas" title="Ideas">
        <ErrorRow
          message={error}
          onRetry={() => {
            setError(null)
            setAttempt((count) => count + 1)
          }}
        />
      </PanelCard>
    )
  }
  if (!video) {
    return (
      <PanelCard icon={<LightbulbIcon />} storageId="ig-tally-post-ideas" title="Ideas">
        <LoadingRow label={`Opening it for ${project.name}`} />
      </PanelCard>
    )
  }
  return (
    <AnalyseSection
      video={video}
      saved={saved}
      onSaved={setSaved}
      projectId={project.id}
      projectTopic={project.description}
      onVaultChanged={() => read().catch((failure: unknown) => showErrorToast(getIgTrackerErrorMessage(failure)))}
      footer={footer}
    />
  )
}
