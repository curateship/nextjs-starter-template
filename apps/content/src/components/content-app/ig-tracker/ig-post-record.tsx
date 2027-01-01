import * as React from "react"
import {
  ActivityIcon,
  ArrowLeftIcon,
  CalendarIcon,
  ClockIcon,
  EyeIcon,
  FolderInputIcon,
  FolderOpenIcon,
  GalleryHorizontalIcon,
  HandshakeIcon,
  ImageIcon,
  LightbulbIcon,
  MessageSquareIcon,
  Music2Icon,
  PinIcon,
  PlayIcon,
  ThumbsUpIcon,
  TimerIcon,
  TrendingUpIcon,
  UsersIcon,
} from "lucide-react"

import { ChannelAvatar } from "@/components/content-app/channel-tracker/tally-parts"
import { useVaultProject, VaultProjectProvider } from "@/components/content-app/ig-research/vault-project"
import { InstagramEmbed } from "@/components/content-app/instagram-embed"
import { RecordFrame } from "@/components/crm/record-frame"
import { DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyDate, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { Hint } from "@/components/social/hint"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { TopCommentsCard } from "@/components/viral/comments-card"
import { draftFailure, useLinkActions } from "@/components/viral/idea-actions"
import { Slides } from "@/components/viral/player-panel"
import { MediaActions, RecordMedia } from "@/components/viral/record-media"
import { VideoIdeas } from "@/components/viral/video-ideas"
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
import { formatDateTime } from "@/lib/format/format-time"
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
  /** On New posts, where the post's account is not the page: its image, and the way to its tally. */
  from?: { avatarUrl: string | null; onOpenTally: () => void }
  /** The tally was filed under the project picked; the screen reads itself again. */
  onFiled: () => void | Promise<void>
}) {
  const project = projects.find((each) => each.id === tally.projectId) ?? null
  const record = { post, tally, outlier, onBack, from }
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
      {post.kind === "photo" ? (
        <PostRecord {...record} />
      ) : project ? (
        <PostIdeas key={`${post.code}:${project.id}`} tally={tally} post={post} project={project}>
          {(cards, actions) => <PostRecord {...record} cards={cards} ideas={actions} />}
        </PostIdeas>
      ) : (
        <PostRecord {...record} cards={<PickProjectCard />} />
      )}
    </VaultProjectProvider>
  )
}

/**
 * The record itself. Save to Vault and Open on Instagram are straight under
 * the post, as on a YouTube tally's video (Misc 16); Analyse with AI and what
 * follows from it are in the footer.
 */
function PostRecord({
  post,
  tally,
  outlier,
  onBack,
  from,
  cards = null,
  ideas = [],
}: Pick<React.ComponentProps<typeof IgPostRecord>, "post" | "tally" | "outlier" | "onBack" | "from"> & { cards?: React.ReactNode; ideas?: RecordAction[] }) {
  const words = TRACKER_WORDS[tally.network]
  const engagement = engagementOf(post, { network: tally.network, followers: tally.followers })
  const links = useLinkActions(tally.isSample ? null : postUrl(post, tally.network, tally.handle), words.app)
  const underPost = [...ideas.filter((action) => action.tick === "vault"), ...links.filter((action) => action.tick === "open-on")]
  const actions: RecordAction[] = [
    ...ideas.filter((action) => action.tick !== "vault"),
    ...(from ? [{ tick: "tally", label: "Open tally", icon: FolderOpenIcon, act: from.onOpenTally }] : []),
    ...(onBack ? [{ tick: "back", label: "Back to the account", short: "Back", icon: ArrowLeftIcon, act: onBack }] : []),
    ...links.filter((action) => action.tick !== "open-on"),
  ]
  const fact = (label: string, icon: React.ReactNode, value: string | null) => (
    <PropertyFact icon={icon} label={label} value={value || "None"} tone={value ? "plain" : "empty"} />
  )
  const count = (value: number | null) => (value === null ? null : formatCount(value))
  return (
    <RecordFrame
      avatar={
        from ? (
          <ChannelAvatar url={from.avatarUrl} className="size-6" />
        ) : (
          <Hint label="Back to the account">
            <button type="button" aria-label="Back to the account" onClick={onBack} className={cn("flex size-6 items-center justify-center rounded-md text-foreground hover:bg-accent", focusRing)}>
              <ArrowLeftIcon />
            </button>
          </Hint>
        )
      }
      title={post.title}
      line={`@${tally.handle}`}
      hideLabel="Hide the post"
      body={
        <>
          <RecordMedia>
            <PostMedia post={post} sample={tally.isSample} network={tally.network} />
          </RecordMedia>
          {underPost.length ? <MediaActions actions={underPost} /> : null}
          <RecordDetails
            storageId="ig-tally-post-details"
            tabs={[
              {
                key: "general",
                name: "General",
                lines: (
                  <PropertyRows>
                    {fact("Kind", <ImageIcon />, words.kinds[post.kind].slice(0, -1))}
                    <PropertyFact icon={<CalendarIcon />} label="Posted" value={<PropertyDate value={post.postedAt} time />} />
                    {post.kind === "reel" ? fact("Length", <TimerIcon />, formatDuration(post.durationSeconds)) : null}
                    {post.kind === "carousel" ? fact("Slides", <GalleryHorizontalIcon />, post.slides.length ? String(post.slides.length) : null) : null}
                    {post.pinned ? fact("Pinned", <PinIcon />, "On top of the profile") : null}
                    {fact("Paid partnership", <HandshakeIcon />, post.paid ? (post.sponsors.length ? post.sponsors.map((name) => `@${name}`).join(", ") : "Yes") : "No")}
                    {post.coauthors.length ? fact("Posted with", <UsersIcon />, post.coauthors.map((name) => `@${name}`).join(", ")) : null}
                    {post.sound
                      ? fact(
                          "Sound",
                          <Music2Icon />,
                          post.sound.original ? `Original audio · @${tally.handle}` : [post.sound.name, post.sound.artist].filter(Boolean).join(" · ") || "Untitled sound"
                        )
                      : null}
                  </PropertyRows>
                ),
              },
              {
                key: "numbers",
                name: "Numbers",
                lines: (
                  <PropertyRows>
                    {post.kind === "reel" ? fact("Views", <EyeIcon />, count(post.plays)) : null}
                    {fact("Likes", <ThumbsUpIcon />, count(post.likes))}
                    {fact("Comments", <MessageSquareIcon />, count(post.comments))}
                    {fact("Engagement", <ActivityIcon />, engagementPer100(engagement, { followers: true, network: tally.network }))}
                    <PropertyFact
                      icon={<TrendingUpIcon />}
                      label="Against the usual"
                      tip={`An outlier got ${OUTLIER_TIMES} times its kind's usual ${MEASURE_WORD[post.kind]} or more.`}
                      value={outlier === null ? "Working it out…" : outlier === undefined ? "Too few posts to say" : isOutlier(outlier) ? `Outlier, ${timesText(outlier)}` : timesText(outlier)}
                    />
                    <PropertyFact
                      icon={<ClockIcon />}
                      label="Numbers read"
                      tip="Older posts keep the numbers of their last read."
                      value={<PropertyDate value={post.readAt} time />}
                    />
                  </PropertyRows>
                ),
              },
              { key: "runs", name: "Runs", lines: <PostReads key={post.code} tallyId={tally.id} post={post} sample={tally.isSample} /> },
            ]}
          />
          <TopCommentsCard postKey={`${tally.id}:${post.code}`} load={() => loadIgPostCommentsFn(tally.id, post.code)} read={() => readIgPostCommentsFn(tally.id, post.code)} />
          {cards}
        </>
      }
      footer={<RecordFooter kind="content-tracked-post" defaults={["analyse", "open-draft", "draft", "carousel"]} label="More for this post" actions={actions} />}
    />
  )
}

/**
 * The reel in Instagram's own embed, which costs no reading account a post; a carousel's slides; a photo's
 * image. A TikTok video plays in TikTok's own embed.
 */
function PostMedia({ post, sample, network }: { post: IgPost; sample: boolean; network: TrackerNetwork }) {
  if (post.kind === "carousel" && post.slides.length) return <Slides slides={post.slides} />
  if (sample) {
    return (
      <div className={cn("flex w-full flex-col items-center justify-center gap-2 bg-neutral-900 p-6 text-center", post.kind === "reel" ? "aspect-[9/16] max-h-[60vh]" : "aspect-square")}>
        <span aria-hidden className="grid size-10 place-items-center rounded-full bg-white/10 text-white">
          <PlayIcon className="size-4 fill-current" />
        </span>
        <p className="text-xs text-white/70">A sample has nothing to show.</p>
      </div>
    )
  }
  if (network === "instagram") return <InstagramEmbed kind={post.kind === "reel" ? "reel" : "p"} code={post.code} title={post.title} />
  return (
    <iframe
      src={`https://www.tiktok.com/embed/v2/${encodeURIComponent(post.code)}`}
      title={post.title}
      allow="autoplay; clipboard-write; encrypted-media; picture-in-picture"
      allowFullScreen
      className="aspect-[9/16] max-h-[60vh] w-full border-0 bg-black"
    />
  )
}

/** Part 22: the post's numbers at each run that read it, so a slow climber shows apart from a post that peaked on day one. */
function PostReads({ tallyId, post, sample }: { tallyId: string; post: IgPost; sample: boolean }) {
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
  if (error) {
    return (
      <ErrorRow
        message={error}
        onRetry={() => {
          setError(null)
          setAttempt((count) => count + 1)
        }}
      />
    )
  }
  if (!reads) return <LoadingRow label="Reading its runs" />
  if (!reads.length) return <p className="text-sm text-muted-foreground">No run has read it yet: it was read while older posts were filled in.</p>
  return (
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
function PostIdeas({
  tally,
  post,
  project,
  children,
}: {
  tally: PostAccount
  post: IgPost
  project: ProjectRow
  children: (cards: React.ReactNode, actions: RecordAction[]) => React.ReactNode
}) {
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

  if (error || !video) {
    return children(
      <PanelCard icon={<LightbulbIcon />} storageId="ig-tally-post-ideas" title="Ideas">
        {error ? (
          <ErrorRow
            message={error}
            onRetry={() => {
              setError(null)
              setAttempt((count) => count + 1)
            }}
          />
        ) : (
          <LoadingRow label={`Opening it for ${project.name}`} />
        )}
      </PanelCard>,
      []
    )
  }
  return (
    <VideoIdeas
      video={video}
      saved={saved}
      onSaved={setSaved}
      projectId={project.id}
      projectTopic={project.description}
      onVaultChanged={() => read().catch((failure: unknown) => showErrorToast(getIgTrackerErrorMessage(failure)))}
    >
      {(ideas) => {
        const failure = draftFailure(ideas.vaultItem)
        return children(
          <>
            {failure ? (
              <PanelCard icon={<LightbulbIcon />} storageId="ig-tally-post-ideas" title="Ideas">
                <ErrorRow message={failure} />
              </PanelCard>
            ) : null}
            {ideas.cards}
          </>,
          ideas.actions
        )
      }}
    </VideoIdeas>
  )
}
