import * as React from "react"
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts"
import {
  CopyPlusIcon,
  FilmIcon,
  GalleryHorizontalIcon,
  ImageIcon,
  Loader2Icon,
  MusicIcon,
  PinIcon,
  SparklesIcon,
  type LucideIcon,
  CalendarIcon,
  ClockIcon,
  HandshakeIcon,
  HeartIcon,
  RepeatIcon,
  TextIcon,
  TimerIcon,
  TrendingUpIcon,
  TrophyIcon,
  UsersIcon,
} from "lucide-react"

import { pinRowButton } from "@/components/content-app/pin-button"
import { PinnedMark } from "@/components/content-app/pinned-mark"
import { usePinMenu } from "@/components/content-app/use-pin-menu"
import { TIGHT_COLUMN } from "@/components/content-app/tight-column"
import { CARD_NAME, SHAPED_CARD } from "@/components/content-app/content-layout"
import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { DetailNote, DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { SortableTableHeader } from "@/components/shared/sortable-table-header"
import { Button } from "@/components/ui/button"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table"
import { CoverImage } from "@/components/viral/cover-image"
import { findIgFormatsFn, getIgTrackerErrorMessage, loadIgFormatsPriceFn, saveIgFormatFn } from "@/lib/api/content-app/ig-tracker"
import { monthTicks } from "@/lib/content-app/channel-tracker/month-ticks"
import {
  accountEngagement,
  bestTime,
  BEST_TIME_MIN_POSTS,
  CAPTION_MIN_REELS,
  captionBands,
  daysAgoText,
  engagementPer100,
  followerGrowthText,
  engagementText,
  followerChange,
  followerForecast,
  followerPaceText,
  followerWarning,
  hourText,
  engagementOf,
  igKindTotals,
  igMonthsOf,
  kindsOf,
  measureOf,
  MEASURE_WORD,
  milestoneText,
  notReadLine,
  PACE_DAYS,
  partnerships,
  POST_KINDS,
  postingGaps,
  postsAWeek,
  reelBands,
  RUN_KIND_WORDS,
  runChanges,
  signedCount,
  TRACKER_WORDS,
  type EngagementBase,
  type IgFormats,
  type IgMonthMeasure,
  type IgPost,
  type IgRun,
  type IgTallyView,
  type PostKind,
  type PostOrder,
  type TrackerNetwork,
} from "@/lib/content-app/ig-tracker/ig-tally"
import { isOutlier, OUTLIER_TIMES, timesText } from "@/lib/content-app/outliers"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { useBoxWidth } from "@/lib/content-app/use-box-width"
import { seriesColour } from "@/lib/dashboard/chart-colours"
import { formatDate, formatDateTime } from "@/lib/format/format-time"
import { sortRows } from "@/lib/hooks/use-table-sort"
import { focusRing } from "@/lib/layout/focus-ring"
import { PriceUnread } from "@/components/content-app/price-unread"
import { useLoad } from "@/lib/hooks/use-load"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { formatCount, formatDuration } from "@/lib/viral/creators"
import type { SoundRow } from "@/lib/viral/instagram"
import { formatShortDay } from "@/lib/viral/viral-view"

/**
 * An IG tally's four tabs (`workspace/docs/ig-account-tracker.md`), Posts,
 * Months, Runs and Sounds, and the account's summary on the right. Each draws
 * from the posts the time dropdown leaves in, as YT Channel Tracker's tabs do.
 */

export const KIND_ICONS: Record<PostKind, LucideIcon> = { reel: FilmIcon, carousel: GalleryHorizontalIcon, photo: ImageIcon }

/** A post's picture, or its kind's icon when it has none or it will not load. */
function PostPicture({ post, className, iconClassName }: { post: Pick<IgPost, "thumbnailUrl" | "kind">; className?: string; iconClassName?: string }) {
  const Icon = KIND_ICONS[post.kind]
  return (
    <CoverImage
      src={post.thumbnailUrl}
      className={cn("size-full object-cover", className)}
      fallback={
        <span className="grid size-full place-items-center">
          <Icon className={cn("size-4 text-muted-foreground", iconClassName)} />
        </span>
      }
    />
  )
}

// ---- The summary --------------------------------------------------------------------------------------------

/**
 * The account's summary on the right panel while no post is open: each kind's
 * figures, engagement and the warning beside it, followers and the forecast,
 * posting gaps, the top five, outliers, partnerships, the best time, reel
 * lengths, captions, and the formats the AI found. One card each, so the
 * narrow panel reads top to bottom. The time dropdown narrows every card but
 * the pace and the followers.
 */
export function AccountSummary({
  tally,
  posts,
  outliers,
  onOpenPost,
  onFormats,
}: {
  tally: IgTallyView
  /** The posts in the time window. */
  posts: IgPost[]
  outliers: Map<string, number>
  onOpenPost: (code: string) => void
  onFormats: (formats: IgFormats) => void
}) {
  const unread = notReadLine(tally)
  if (unread) return <p className="py-3 text-sm text-muted-foreground">{unread}</p>
  const words = TRACKER_WORDS[tally.network]
  const base: EngagementBase = { network: tally.network, followers: tally.followers }
  const totals = igKindTotals(posts)
  const shown = kindsOf(tally.network).filter((kind) => kind === "reel" || totals[kind].posts > 0)
  const engagement = accountEngagement(posts, base)
  const warning = followerWarning({ id: tally.id, followers: tally.followers, engagement: accountEngagement(tally.posts, base) }, tally.peers)
  const change = followerChange(tally.runs)
  const forecast = followerForecast(tally.runs)
  const gaps = postingGaps(posts)
  const found = partnerships(posts)
  const bands = reelBands(posts).filter((band) => band.reels > 0)
  const captions = captionBands(posts)
  const outlying = posts.filter((post) => isOutlier(outliers.get(post.code))).sort((a, b) => (outliers.get(b.code) ?? 0) - (outliers.get(a.code) ?? 0))

  return (
    <>
      {!posts.length ? <p className="py-3 text-sm text-muted-foreground">The account posted nothing in this time. Pick a longer one in the time dropdown.</p> : null}
      {shown.map((kind) => {
        const side = totals[kind]
        const reels = kind === "reel"
        const lengths = posts.filter((post) => post.kind === kind && post.durationSeconds > 0).map((post) => post.durationSeconds).sort((a, b) => a - b)
        return (
          <PanelCard icon={<ImageIcon />} key={kind} storageId={`ig-tally-side-${kind}`} title={words.kinds[kind]} meta={side.posts.toLocaleString("en-US")}>
            <div className="grid gap-2">
              <DetailRows>
                {reels ? <DetailRow label="Views" value={formatCount(side.plays)} /> : null}
                {reels ? <DetailRow label="Average views" value={formatCount(side.posts ? Math.round(side.plays / side.posts) : null)} /> : null}
                <DetailRow label="Average likes" value={formatCount(side.counted ? Math.round(side.likes / side.counted) : null)} />
                <DetailRow label="Engagement" value={engagementPer100(accountEngagement(posts.filter((post) => post.kind === kind), base))} />
                {reels ? <DetailRow label="Usually runs" value={lengths.length ? formatDuration(lengths[Math.floor(lengths.length / 2)]) : "-"} /> : null}
                <DetailRow label="Posts a week" value={String(postsAWeek(tally.posts, kind))} />
              </DetailRows>
              <p className="text-xs text-muted-foreground">Posts a week is over the last {PACE_DAYS} days.</p>
            </div>
          </PanelCard>
        )
      })}
      {/* The bare figure in the heading, which "8.3 per 100" ran past the narrowest panel; its first row says per 100 followers. */}
      <PanelCard icon={<HeartIcon />} storageId="ig-tally-engagement" title="Engagement" meta={engagementText(engagement)}>
        <div className="grid gap-2">
          <DetailRows>
            <DetailRow label="Likes and comments per 100 followers" value={engagementText(engagement)} />
            <DetailRow label="Followers" value={formatCount(tally.followers)} />
          </DetailRows>
          {/* Part 25: compared with the other accounts tracked of its size. */}
          {warning.state === "warn" ? (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              Possibly bought followers: its engagement, {engagementPer100(warning.engagement, { followers: true })}, is under a quarter of the usual {engagementPer100(warning.usual)} of the{" "}
              {warning.peers} other accounts you track with {warning.band}. It is a guess, and a real but quiet audience can look the same.
            </p>
          ) : warning.state === "fine" ? (
            <p className="text-xs text-muted-foreground">
              About as engaged as the {warning.peers} other accounts you track with {warning.band}, whose usual is {engagementPer100(warning.usual, { followers: true })}.
            </p>
          ) : warning.state === "too-few" ? (
            <p className="text-xs text-muted-foreground">
              Track {3 - warning.peers} more {3 - warning.peers === 1 ? "account" : "accounts"} with {warning.band} to see whether its followers look bought.
            </p>
          ) : null}
        </div>
      </PanelCard>
      <PanelCard icon={<UsersIcon />} storageId="ig-tally-followers" title="Followers" meta={change ? signedCount(change.change) : undefined}>
        <DetailRows>
          <DetailRow label="Followers" value={formatCount(tally.followers)} />
          <DetailRow label="Follower growth" value={followerGrowthText(change?.change ?? null, change?.since ?? null, tally.runs.length)} />
          {/* Part 19. */}
          <DetailRow
            label="Forecast"
            value={
              forecast.state === "growing"
                ? `${milestoneText(forecast.target)} by ${new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(new Date(forecast.on))}`
                : forecast.state === "not-growing"
                  ? "Not growing"
                  : forecast.state === "barely"
                    ? "Barely growing"
                  : "Needs two runs a day apart"
            }
          />
        </DetailRows>
        {forecast.state === "growing" ? (
          <DetailNote>At this pace, {followerPaceText(forecast.perDay)} over the last runs. One viral week throws it off.</DetailNote>
        ) : forecast.state === "barely" ? (
          <DetailNote>It gains {followerPaceText(forecast.perDay)} over the last runs, so the next round number is more than five years off.</DetailNote>
        ) : null}
      </PanelCard>
      {/* No note in the heading: it said Last posted again, and was cut by 2px at 1280 (polish batch 10). */}
      <PanelCard icon={<CalendarIcon />} storageId="ig-tally-gaps" title="Posting">
        <DetailRows>
          <DetailRow label="Last posted" value={daysAgoText(gaps.sinceLast)} />
          <DetailRow
            label="Longest gap"
            value={gaps.longest ? `${gaps.longest.days.toLocaleString("en-US")} ${gaps.longest.days === 1 ? "day" : "days"}, to ${formatDateTime(gaps.longest.to)}` : "-"}
          />
        </DetailRows>
      </PanelCard>
      {(tally.network === "tiktok" ? (["reel"] as const) : (["reel", "carousel"] as const)).map((kind) => (
        <PanelCard icon={<TrophyIcon />} key={kind} storageId={`ig-tally-top-${kind}`} title={`Top 5 ${words.kinds[kind].toLowerCase()}`}>
          <TopList
            posts={posts.filter((post) => post.kind === kind).sort((a, b) => (measureOf(b) ?? -1) - (measureOf(a) ?? -1)).slice(0, 5)}
            onOpen={onOpenPost}
            empty={`No ${words.kinds[kind].toLowerCase()} in this time.`}
          />
        </PanelCard>
      ))}
      {/* Part 14. */}
      <PanelCard icon={<TrendingUpIcon />} storageId="ig-tally-outliers" title="Outliers" meta={outlying.length || undefined}>
        {outlying.length ? (
          <TopList posts={outlying.slice(0, 5)} onOpen={onOpenPost} empty="" times={outliers} />
        ) : (
          <p className="text-sm text-muted-foreground">No post in this time got {OUTLIER_TIMES} times its kind&apos;s usual or more.</p>
        )}
      </PanelCard>
      {/* Part 13. TikTok's read has no partnership marks, so the card is Instagram's alone. */}
      {tally.network === "instagram" ? (
      <PanelCard icon={<HandshakeIcon />} storageId="ig-tally-partnerships" title="Paid and collabs" meta={found.paid + found.collabs || undefined}>
        <div className="grid gap-2">
          <DetailRows>
            <DetailRow label="Paid partnerships" value={found.paid.toLocaleString("en-US")} />
            <DetailRow label="Collabs" value={found.collabs.toLocaleString("en-US")} />
            {found.brands.slice(0, 5).map((brand) => (
              <DetailRow key={`b${brand.name}`} label={`@${brand.name}`} value={`${brand.posts} paid`} />
            ))}
            {found.partners.slice(0, 5).map((partner) => (
              <DetailRow key={`p${partner.name}`} label={`@${partner.name}`} value={`${partner.posts} together`} />
            ))}
          </DetailRows>
          <p className="text-xs text-muted-foreground">From the &quot;Paid partnership&quot; mark and the accounts a post was made with, as Instagram names them.</p>
        </div>
      </PanelCard>
      ) : null}
      {/* Part 23. */}
      {/* Each heading fits the narrowest panel, its "· UTC" or "· Reels" a line of the card's own (polish batch 10). */}
      <PanelCard icon={<ClockIcon />} storageId="ig-tally-best-time" title="Best time to post">
        <div className="grid gap-2">
        <DetailRows>
          {shown.map((kind) => {
            const best = bestTime(posts, kind)
            return (
              <DetailRow
                key={kind}
                label={words.kinds[kind]}
                value={best ? `${best.day}${best.hour === null ? "" : `, ${hourText(best.hour)}`}, ${formatCount(best.average)} ${MEASURE_WORD[kind]}` : `Needs ${BEST_TIME_MIN_POSTS}+`}
              />
            )
          })}
        </DetailRows>
          <p className="text-xs text-muted-foreground">Days and hours in UTC.</p>
        </div>
      </PanelCard>
      <PanelCard icon={<TimerIcon />} storageId="ig-tally-lengths" title="Best length">
        {bands.length ? (
          <div className="grid gap-2">
            <p className="text-xs text-muted-foreground">{words.kinds.reel}, by their average views.</p>
            <DetailRows>
              {bands.map((band) => (
                <DetailRow key={band.key} label={band.label} value={`${formatCount(band.averagePlays)} views · ${band.reels}`} />
              ))}
            </DetailRows>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No {words.kinds.reel.toLowerCase()} with their views shown in this time.</p>
        )}
      </PanelCard>
      {/* Part 24. */}
      <PanelCard icon={<TextIcon />} storageId="ig-tally-captions" title="Caption length">
        {captions.enough ? (
          <div className="grid gap-2">
            <p className="text-xs text-muted-foreground">{words.kinds.reel}&apos; average views by how long their caption is.</p>
            <DetailRows>
              {captions.bands.map((band) => (
                <DetailRow
                  key={band.key}
                  label={band.label}
                  value={band.averagePlays === null ? "-" : `${formatCount(band.averagePlays)} views · ${band.reels}`}
                />
              ))}
            </DetailRows>
            <p className="text-xs text-muted-foreground">
              {captions.winner
                ? `${captions.bands.find((band) => band.key === captions.winner)?.label.split(",")[0]} captions do best here, by a quarter or more.`
                : "No clear winner: no length leads the next by a quarter."}
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            It needs at least {CAPTION_MIN_REELS} {words.kinds.reel.toLowerCase()} with their views shown in this time.
          </p>
        )}
      </PanelCard>
      <FormatsCard tally={tally} onFormats={onFormats} onOpenPost={onOpenPost} />
    </>
  )
}

function TopList({ posts, onOpen, empty, times }: { posts: IgPost[]; onOpen: (code: string) => void; empty: string; times?: Map<string, number> }) {
  if (!posts.length) return <p className="text-sm text-muted-foreground">{empty}</p>
  return (
    <ol className="-mx-1.5 grid gap-0.5">
      {posts.map((post, index) => {
        const number = measureOf(post)
        const outlier = times?.get(post.code)
        return (
          <li key={post.code}>
            <button type="button" className={cn("grid w-full grid-cols-[1rem_minmax(0,1fr)] gap-x-2 rounded-md px-1.5 py-1 text-left hover:bg-accent", focusRing)} onClick={() => onOpen(post.code)}>
              <span className="text-xs text-muted-foreground tabular-nums">{index + 1}</span>
              <span className="truncate text-sm">{post.title}</span>
              <span className="col-start-2 text-xs text-muted-foreground tabular-nums">
                {formatCount(number)} {MEASURE_WORD[post.kind]}
                {outlier ? ` · ${timesText(outlier)}` : ""}
              </span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}

/**
 * Formats it repeats (Part 30): the AI reads the captions and numbers of the
 * account's best posts and names the formats it reuses, with its price on the
 * button. Each format can go to the Viral row's Formats.
 */
function FormatsCard({ tally, onFormats, onOpenPost }: { tally: IgTallyView; onFormats: (formats: IgFormats) => void; onOpenPost: (code: string) => void }) {
  const { data: price, error: priceError, retry: readPriceAgain } = useLoad(loadIgFormatsPriceFn, getIgTrackerErrorMessage)
  const [busy, setBusy] = React.useState(false)
  const [saved, setSaved] = React.useState<Set<number>>(new Set())
  const find = async () => {
    if (tally.isSample) {
      showErrorToast("This is a sample, so its posts are made up. Tally a real account to find its formats.")
      return
    }
    setBusy(true)
    try {
      onFormats(await findIgFormatsFn(tally.id))
      setSaved(new Set())
    } catch (error) {
      showErrorToast(getIgTrackerErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  const save = async (index: number) => {
    try {
      await saveIgFormatFn(tally.id, index)
      setSaved((was) => new Set([...was, index]))
    } catch (error) {
      showErrorToast(getIgTrackerErrorMessage(error))
    }
  }
  // The price is a line under the button, which would run past the narrowest panel with it.
  const priceWords = price ? `About ${price.cents} ${price.cents === 1 ? "cent" : "cents"} with ${price.writer}. ` : ""
  const formats = tally.formats?.formats ?? []
  return (
    <PanelCard icon={<RepeatIcon />} storageId="ig-tally-formats" title="Formats it repeats" meta={formats.length || undefined}>
      <div className="grid gap-3">
        {tally.formats && !formats.length ? <p className="text-sm text-muted-foreground">The AI found no format seen in two posts or more.</p> : null}
        {formats.map((format, index) => (
          <div key={`${format.name}-${index}`} className="grid gap-1.5 rounded-md border p-2">
            <div className="flex items-start justify-between gap-2">
              <span className="text-sm font-medium">{format.name}</span>
              <Button type="button" variant="ghost" size="sm" disabled={saved.has(index)} onClick={() => void save(index)}>
                <CopyPlusIcon />
                {saved.has(index) ? "In Formats" : "Save to Formats"}
              </Button>
            </div>
            {format.summary ? <p className="text-xs text-muted-foreground">{format.summary}</p> : null}
            <ol className="grid gap-0.5 text-xs">
              {format.parts.map((part, partIndex) => (
                <li key={partIndex}>
                  <span className="font-medium capitalize">{part.role}</span>
                  {part.seconds ? <span className="text-muted-foreground"> · about {part.seconds}s</span> : null}
                  {part.summary ? <span className="text-muted-foreground">: {part.summary}</span> : null}
                </li>
              ))}
            </ol>
            <div className="flex flex-wrap gap-1">
              {format.codes.map((code) => {
                const post = tally.posts.find((each) => each.code === code)
                return post ? (
                  <button key={code} type="button" className={cn("max-w-full truncate rounded-md border px-1.5 py-0.5 text-left text-xs hover:bg-accent", focusRing)} onClick={() => onOpenPost(code)}>
                    {post.title}
                  </button>
                ) : null
              })}
            </div>
          </div>
        ))}
        <div className="grid justify-items-start gap-1.5">
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void find()}>
            {busy ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
            {busy ? "Finding formats…" : formats.length || tally.formats ? "Find again" : "Find formats"}
          </Button>
          {!price && priceError ? <PriceUnread onRetry={readPriceAgain} /> : null}
          <p className="text-xs text-muted-foreground">
            {priceWords}The AI reads the captions and numbers of the best 24 posts; it watches nothing.
            {tally.formats ? ` Found ${formatDateTime(tally.formats.madeAt)}.` : ""}
          </p>
        </div>
      </div>
    </PanelCard>
  )
}

// ---- Posts --------------------------------------------------------------------------------------------------

type PostColumn = "title" | "plays" | "likes" | "comments" | "engagement" | "posted"
const COLUMN_ORDER: Partial<Record<PostColumn, PostOrder>> = { title: "title", plays: "plays", likes: "likes", engagement: "engagement", comments: "comments", posted: "newest" }
const ORDER_COLUMN: Partial<Record<PostOrder, PostColumn>> = { title: "title", plays: "plays", likes: "likes", engagement: "engagement", comments: "comments", newest: "posted" }

/** A post's marks: pinned (Part 17), paid (Part 13), a collab, and its outlier figure (Part 14). */
function postMarks(post: IgPost, times: number | undefined): string[] {
  return [
    post.pinned ? "Pinned" : null,
    post.paid ? "Paid partnership" : null,
    post.coauthors.length ? "Collab" : null,
    isOutlier(times) && times ? timesText(times) : null,
  ].filter((mark): mark is string => Boolean(mark))
}

/** The marks under a card's name, each a small grey chip, the outlier's in green. */
function PostMarks({ post, times }: { post: IgPost; times: number | undefined }) {
  const marks = postMarks(post, times)
  if (!marks.length) return null
  return (
    <span className="flex flex-wrap gap-1">
      {marks.map((mark) => (
        <span key={mark} className={cn("inline-flex items-center gap-0.5 rounded bg-muted px-1 text-[11px] text-muted-foreground", mark.endsWith("usual") && "text-emerald-700 dark:text-emerald-400")}>
          {mark === "Pinned" ? <PinIcon className="size-3" aria-hidden /> : null}
          {mark}
        </span>
      ))}
    </span>
  )
}

/** Posts: every post of one kind in the time window, sorted and searched in the header. */
export function PostsPane({
  posts,
  kind,
  layout,
  base,
  outliers,
  openId,
  searching,
  notRead,
  order,
  onOrder,
  onOpen,
  pins,
  onPin,
}: {
  /** Already narrowed to the kind, the window and the search, sorted, and the pinned ones first. */
  posts: IgPost[]
  kind: PostKind
  layout: "grid" | "list"
  /** What engagement counts against: followers on Instagram, views on TikTok. */
  base: EngagementBase
  outliers: Map<string, number>
  openId: string | undefined
  searching: boolean
  notRead: string | null
  order: PostOrder
  onOrder: (order: PostOrder) => void
  onOpen: (code: string) => void
  /** The posts pinned to the top of the list here. A post's own `pinned` is the profile's pin, its grey "Pinned" mark. */
  pins: ReadonlySet<string>
  onPin: (code: string, pinned: boolean) => void
}) {
  const { openMenu, menu } = usePinMenu(pins, onPin)
  const empty = notRead ?? (searching ? "No captions match that search." : `No ${TRACKER_WORDS[base.network].kinds[kind].toLowerCase()} in this time.`)
  const reels = kind === "reel"
  if (layout === "grid") {
    // Reels are upright, carousels and photos square, each kind's cards stretching to fill the middle, as a YT tally's do.
    const columns = reels ? "grid-cols-[repeat(auto-fill,minmax(10.4rem,1fr))]" : "grid-cols-[repeat(auto-fill,minmax(12rem,1fr))]"
    return (
      <ScrollArea className="min-h-0 flex-1">
        {posts.length ? (
          <div className={cn("grid items-start gap-3 p-3 pl-5", columns)}>
            {posts.map((post) => {
              const number = measureOf(post)
              return (
                <button
                  key={post.code}
                  type="button"
                  aria-pressed={post.code === openId}
                  onClick={() => onOpen(post.code)}
                  onContextMenu={(event) => {
                    event.preventDefault()
                    openMenu(post.code, event.clientX, event.clientY)
                  }}
                  className={cn(SHAPED_CARD, "w-full text-left", focusRing, post.code === openId ? "bg-accent" : "hover:bg-accent/60")}
                >
                  <span className={cn("relative flex w-full items-center justify-center overflow-hidden rounded-md bg-muted", reels ? "aspect-[9/16]" : "aspect-square")}>
                    <PostPicture post={post} iconClassName="size-6" />
                    {post.durationSeconds > 0 ? (
                      <span className="absolute right-1 bottom-1 rounded bg-black/75 px-1 text-[11px] text-white tabular-nums">{formatDuration(post.durationSeconds)}</span>
                    ) : null}
                    {post.kind === "carousel" && post.slides.length > 1 ? (
                      <span className="absolute top-1 right-1 rounded bg-black/75 px-1 text-[11px] text-white tabular-nums">{post.slides.length} slides</span>
                    ) : null}
                  </span>
                  <span className="flex min-w-0 items-start gap-1">
                    {pins.has(post.code) ? <PinnedMark className="mt-0.5" /> : null}
                    <span className={cn("min-w-0", CARD_NAME)}>{post.title}</span>
                  </span>
                  <span className="flex flex-wrap gap-x-1 text-xs text-muted-foreground tabular-nums">
                    <span>
                      {formatCount(number)} {MEASURE_WORD[post.kind]}
                    </span>
                    <span>
                      <span aria-hidden>· </span>
                      {engagementPer100(engagementOf(post, base))}
                    </span>
                  </span>
                  <PostMarks post={post} times={outliers.get(post.code)} />
                  <span className="text-xs text-muted-foreground">{formatDate(post.postedAt)}</span>
                </button>
              )
            })}
          </div>
        ) : (
          <p className="p-4 pl-6 text-sm text-muted-foreground">{empty}</p>
        )}
        {menu}
      </ScrollArea>
    )
  }
  return (
    <>
      <CrmTable<PostColumn>
        columns={[
          { key: "title", label: "Post", column: "main", className: "min-w-40" },
          ...(reels ? [{ key: "plays" as const, label: "Views", column: "meta" as const, className: TIGHT_COLUMN }] : []),
          { key: "likes", label: "Likes", column: "meta", className: cn(TIGHT_COLUMN, reels && "hidden md:hidden @xl:table-cell") },
          { key: "engagement", label: "Engagement", column: "meta", className: cn(TIGHT_COLUMN, "hidden md:hidden @2xl:table-cell") },
          { key: "comments", label: "Comments", column: "meta", className: cn(TIGHT_COLUMN, "hidden md:hidden @3xl:table-cell") },
          { key: "posted", label: "Posted", column: "meta", className: cn(TIGHT_COLUMN, "hidden md:hidden @lg:table-cell") },
        ]}
        // Outliers first has no heading of its own, so the column marked is the measure it is read against.
        sort={ORDER_COLUMN[order === "plays" && !reels ? "likes" : order] ?? (reels ? "plays" : "likes")}
        direction="desc"
        onSort={(column) => {
          const next = COLUMN_ORDER[column]
          if (next) onOrder(next)
        }}
        empty={posts.length ? null : empty}
      >
        {posts.map((post) => (
          <CrmTableRow
            key={post.code}
            open={post.code === openId}
            label={post.title}
            onOpen={() => onOpen(post.code)}
            cog={false}
            buttons={[pinRowButton(post.title, pins.has(post.code), () => onPin(post.code, !pins.has(post.code)))]}
            onRightClick={(x, y) => openMenu(post.code, x, y)}
          >
            <MainCell
              name={post.title}
              line={postMarks(post, outliers.get(post.code)).join(" · ") || undefined}
              lead={
                <span className="size-7 shrink-0 overflow-hidden rounded-md bg-muted">
                  <PostPicture post={post} iconClassName="size-3.5" />
                </span>
              }
            >
              {pins.has(post.code) ? <PinnedMark /> : null}
            </MainCell>
            {reels ? (
              <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "tabular-nums")}>
                {formatCount(post.plays)}
              </TableCell>
            ) : null}
            <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "tabular-nums", reels && "hidden md:hidden @xl:table-cell")}>
              {formatCount(post.likes)}
            </TableCell>
            <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "hidden tabular-nums md:hidden @2xl:table-cell")}>
              {engagementPer100(engagementOf(post, base))}
            </TableCell>
            <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "hidden tabular-nums md:hidden @3xl:table-cell")}>
              {formatCount(post.comments)}
            </TableCell>
            {/* The day alone: the hour took the room the title needed (polish batch 10). It is in the post's panel. */}
            <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "hidden whitespace-nowrap md:hidden @lg:table-cell")}>
              {formatDate(post.postedAt)}
            </TableCell>
          </CrmTableRow>
        ))}
      </CrmTable>
      {menu}
    </>
  )
}

// ---- Months -------------------------------------------------------------------------------------------------

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const Y_AXIS_PX = 56

function monthLabel(month: string) {
  const [year, index] = month.split("-").map(Number)
  return `${MONTH_NAMES[index - 1]} ${year}`
}

/** Months: a bar a month of each kind, counting posts, plays or likes, or the month's engagement, and a table under it. */
export function IgMonthsPane({
  posts,
  base,
  measure,
  notRead,
  onPickMonth,
}: {
  posts: IgPost[]
  base: EngagementBase
  measure: IgMonthMeasure
  notRead: string | null
  onPickMonth: (month: string) => void
}) {
  const months = igMonthsOf(posts, base)
  // Engagement is one number a month, every kind together; the rest stack each kind.
  const kinds: (PostKind | "all")[] =
    measure === "engagement" ? ["all"] : kindsOf(base.network).filter((kind) => posts.some((post) => post.kind === kind) && (measure !== "plays" || kind === "reel"))
  const valueOf = (month: (typeof months)[number], kind: PostKind | "all") =>
    kind === "all" ? (month.engagement ?? 0) : measure === "posts" ? month.posts[kind] : measure === "plays" ? month.plays[kind] : month.likes[kind]
  const labelOf = (kind: PostKind | "all") => (kind === "all" ? "Engagement" : TRACKER_WORDS[base.network].kinds[kind])
  const config: ChartConfig = Object.fromEntries(kinds.map((kind, index) => [kind, { label: labelOf(kind), color: seriesColour(index * 2) }]))
  const data = months.map((month) => ({ label: monthLabel(month.month), ...Object.fromEntries(kinds.map((kind) => [kind, valueOf(month, kind)])) }))
  const [chartBox, chartWidth] = useBoxWidth()
  const ticks = monthTicks(months.map((month) => month.month), chartWidth - Y_AXIS_PX)
  const format = (value: number) => (measure === "engagement" ? engagementText(value) : measure === "posts" ? value.toLocaleString("en-US") : formatCount(value))

  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="grid gap-4 p-5 pl-6">
        {notRead ? (
          <p className="text-sm text-muted-foreground">{notRead}</p>
        ) : !months.length ? (
          <p className="text-sm text-muted-foreground">The account posted nothing in this time.</p>
        ) : (
          <>
            {measure === "engagement" ? (
              <p className="text-xs text-muted-foreground">Each month&apos;s likes and comments for every 100 of today&apos;s followers, so older months read a little high.</p>
            ) : null}
            <div ref={chartBox} className="h-[260px] w-full min-w-0">
              <ChartContainer config={config} className="h-full w-full">
                <BarChart data={data}>
                  <CartesianGrid strokeDasharray="0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 10 }}
                    dy={8}
                    ticks={ticks.months.map(monthLabel)}
                    interval={0}
                    tickFormatter={(label: string) => (ticks.years ? label.slice(-4) : label)}
                  />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, dx: -5 }} width={Y_AXIS_PX} allowDecimals={measure === "engagement"} tickFormatter={format} />
                  <ChartTooltip content={<ChartTooltipContent formatter={(value, name) => `${labelOf(name as PostKind | "all")}: ${format(Number(value))}`} />} />
                  {kinds.map((kind, index) => (
                    <Bar key={kind} dataKey={kind} stackId="month" fill={`var(--color-${kind})`} radius={index === kinds.length - 1 ? [3, 3, 0, 0] : undefined} maxBarSize={28} />
                  ))}
                </BarChart>
              </ChartContainer>
            </div>
            <ul className="flex flex-wrap gap-4 text-xs text-muted-foreground">
              {kinds.map((kind) => (
                <li key={kind} className="flex items-center gap-1.5">
                  <span aria-hidden className="size-2.5 rounded-sm" style={{ background: `var(--color-${kind}, ${config[kind]?.color})` }} />
                  {labelOf(kind)}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {!notRead && months.length ? <IgMonthTable months={months} network={base.network} onPick={onPickMonth} /> : null}
    </ScrollArea>
  )
}

type MonthColumn = "month" | PostKind | "plays" | "likes" | "engagement"
const MONTH_COLUMNS: readonly MonthColumn[] = ["month", ...POST_KINDS, "plays", "likes", "engagement"]
const startsDown = () => "desc" as const
/**
 * Each kind's count comes in from a 768px middle and Likes from 512px, so every column showing fits: measured on
 * 1 Dec 2026, the seven columns need 678px, and a 768px window's middle is 606px. A phone shows Month, Plays and
 * Engagement.
 */
const MONTH_SIDE = cn(TIGHT_COLUMN, "hidden @3xl:table-cell")
const MONTH_LIKES = cn(TIGHT_COLUMN, "hidden @lg:table-cell")

function IgMonthTable({ months, network, onPick }: { months: ReturnType<typeof igMonthsOf>; network: TrackerNetwork; onPick: (month: string) => void }) {
  const kinds = kindsOf(network)
  const { sort, direction, toggleSort } = useRememberedTableSort<MonthColumn>("content-ig-tally-months", MONTH_COLUMNS, { sort: "month", direction: "desc" }, startsDown)
  const kept = months.filter((month) => POST_KINDS.some((kind) => month.posts[kind] > 0))
  const total = (record: Record<PostKind, number>) => POST_KINDS.reduce((sum, kind) => sum + record[kind], 0)
  const rows = sortRows(kept, { sort, direction }, {
    month: (month) => month.month,
    reel: (month) => month.posts.reel,
    carousel: (month) => month.posts.carousel,
    photo: (month) => month.posts.photo,
    plays: (month) => month.plays.reel,
    likes: (month) => total(month.likes),
    engagement: (month) => month.engagement ?? -1,
  })
  return (
    <Table>
      <SortableTableHeader<MonthColumn>
        columns={[
          { key: "month", label: "Month", column: "main", className: "min-w-0" },
          ...kinds.map((kind) => ({ key: kind, label: TRACKER_WORDS[network].kinds[kind], column: "meta" as const, className: MONTH_SIDE })),
          { key: "plays", label: "Views", column: "meta", className: TIGHT_COLUMN },
          { key: "likes", label: "Likes", column: "meta", className: MONTH_LIKES },
          { key: "engagement", label: "Engagement", column: "meta", className: TIGHT_COLUMN },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
      />
      <TableBody>
        {rows.map((month) => (
          // The whole row opens that month's posts; its name is the button a keyboard reaches.
          <TableRow key={month.month} rowAction={() => onPick(month.month)}>
            <TableCell column="main" className="min-w-0">
              <button
                type="button"
                className={cn("rounded-sm text-left hover:underline", focusRing)}
                aria-label={`See the posts of ${monthLabel(month.month)}`}
                onClick={(event) => {
                  event.stopPropagation()
                  onPick(month.month)
                }}
              >
                {monthLabel(month.month)}
              </button>
            </TableCell>
            {kinds.map((kind) => (
              <TableCell key={kind} column="mutedMeta" className={cn(MONTH_SIDE, "tabular-nums")}>
                {month.posts[kind].toLocaleString("en-US")}
              </TableCell>
            ))}
            <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "tabular-nums")}>
              {formatCount(month.plays.reel)}
            </TableCell>
            <TableCell column="mutedMeta" className={cn(MONTH_LIKES, "tabular-nums")}>
              {formatCount(total(month.likes))}
            </TableCell>
            <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "tabular-nums")}>
              {engagementPer100(month.engagement)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

// ---- Runs ---------------------------------------------------------------------------------------------------

/** Runs: what changed between the newest run and the one picked, followers run by run (Part 10), and every run. */
export function IgRunsPane({ tally, olderId }: { tally: IgTallyView; olderId: string | undefined }) {
  const newestFirst = [...tally.runs].reverse()
  const newest = newestFirst[0]
  const older = newestFirst.find((run) => run.id === olderId && run.id !== newest?.id) ?? newestFirst[1]
  const lines = newest && older ? runChanges(older, newest, formatCount, tally.network) : []
  const chart = tally.runs.filter((run) => run.followers !== null).map((run) => ({ label: formatShortDay(run.ranAt), followers: run.followers }))
  const config: ChartConfig = { followers: { label: "Followers", color: seriesColour(0) } }
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="grid gap-4 p-5 pl-6">
        <section className="grid gap-1.5">
          <h3 className="text-sm font-medium">{older ? `What changed since ${formatShortDay(older.ranAt)}` : "What changed"}</h3>
          {!newest ? (
            <p className="text-sm text-muted-foreground">{notReadLine(tally)}</p>
          ) : !older ? (
            <p className="text-sm text-muted-foreground">
              {tally.saved ? "There is one run so far. Saved tallies run again every week, or click Run again." : "There is one run so far. Save the tally and it runs again every week."}
            </p>
          ) : lines.length ? (
            <ul className="grid gap-0.5 text-sm">
              {lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Nothing changed between these two runs.</p>
          )}
        </section>
        {chart.length >= 2 ? (
          <section className="grid gap-1.5">
            <h3 className="text-sm font-medium">Followers, run by run</h3>
            <div className="h-[200px] w-full min-w-0">
              <ChartContainer config={config} className="h-full w-full">
                <LineChart data={chart}>
                  <CartesianGrid strokeDasharray="0" vertical={false} />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 10 }} dy={8} minTickGap={24} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, dx: -5 }} width={Y_AXIS_PX} tickFormatter={(value: number) => formatCount(value)} domain={["auto", "auto"]} />
                  <ChartTooltip content={<ChartTooltipContent formatter={(value) => `Followers: ${Number(value).toLocaleString("en-US")}`} />} />
                  <Line type="monotone" dataKey="followers" stroke="var(--color-followers)" strokeWidth={2} dot={{ r: 2 }} />
                </LineChart>
              </ChartContainer>
            </div>
          </section>
        ) : null}
      </div>
      {/* Out of the padded box, so its header band runs to the panel's edges as every list's does (as the
          Months table's, Tyler, 29 Nov 2026: "remove the gap"). */}
      {newestFirst.length ? <IgRunTable runs={tally.runs} network={tally.network} marked={new Set([newest?.id, older?.id].filter((id): id is string => Boolean(id)))} /> : null}
    </ScrollArea>
  )
}

type RunColumn = "run" | "kind" | "followers" | PostKind | "read"
const RUN_COLUMNS: readonly RunColumn[] = ["run", "kind", "followers", ...POST_KINDS, "read"]

/**
 * Every run, newest first to begin with. Every heading sorts (Tyler, 1 Dec 2026: "header needs to be sortable"),
 * and the sort is kept in this browser as every tally sort is. The two runs compared above read in full weight.
 * Kind goes first as the middle narrows (under 896px), then Posts read (768px), then Carousels and Photos (672px).
 */
function IgRunTable({ runs, network, marked }: { runs: IgRun[]; network: TrackerNetwork; marked: Set<string> }) {
  const tiktok = network === "tiktok"
  const { sort, direction, toggleSort } = useRememberedTableSort<RunColumn>("content-ig-tally-runs", RUN_COLUMNS, { sort: "run", direction: "desc" }, startsDown)
  const rows = sortRows(runs, { sort, direction }, {
    run: (run) => run.ranAt,
    kind: (run) => RUN_KIND_WORDS[run.kind],
    followers: (run) => run.followers ?? -1,
    reel: (run) => run.totals.reel.posts,
    carousel: (run) => run.totals.carousel.posts,
    photo: (run) => run.totals.photo.posts,
    read: (run) => run.postsRead,
  })
  return (
    <Table>
      <SortableTableHeader<RunColumn>
        columns={[
          { key: "run", label: "Run", column: "main", className: "min-w-0" },
          { key: "kind", label: "Kind", column: "meta", className: cn(TIGHT_COLUMN, "hidden @4xl:table-cell") },
          { key: "followers", label: "Followers", column: "meta", className: TIGHT_COLUMN },
          { key: "reel", label: TRACKER_WORDS[network].kinds.reel, column: "meta", className: TIGHT_COLUMN },
          // TikTok's posts are videos alone.
          ...(tiktok
            ? []
            : [
                { key: "carousel" as const, label: "Carousels", column: "meta" as const, className: cn(TIGHT_COLUMN, "hidden @2xl:table-cell") },
                { key: "photo" as const, label: "Photos", column: "meta" as const, className: cn(TIGHT_COLUMN, "hidden @2xl:table-cell") },
              ]),
          { key: "read", label: "Posts read", column: "meta", className: cn(TIGHT_COLUMN, "hidden @3xl:table-cell") },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
      />
      <TableBody>
        {rows.map((run) => (
          <TableRow key={run.id}>
            {/* The day alone, which reads whole on a phone; the hour cut it by 151px at 390 (polish batch 11). */}
            <TableCell column="main" className={cn("min-w-0 whitespace-nowrap", marked.has(run.id) && "font-medium")}>
              {formatDate(run.ranAt)}
            </TableCell>
            <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "hidden @4xl:table-cell")}>
              {RUN_KIND_WORDS[run.kind]}
            </TableCell>
            <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "tabular-nums")}>
              {formatCount(run.followers)}
            </TableCell>
            <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "tabular-nums")}>
              {run.totals.reel.posts.toLocaleString("en-US")}
            </TableCell>
            {tiktok ? null : (
              <>
                <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "hidden tabular-nums @2xl:table-cell")}>
                  {run.totals.carousel.posts.toLocaleString("en-US")}
                </TableCell>
                <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "hidden tabular-nums @2xl:table-cell")}>
                  {run.totals.photo.posts.toLocaleString("en-US")}
                </TableCell>
              </>
            )}
            <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "hidden tabular-nums @3xl:table-cell")}>
              {run.postsRead.toLocaleString("en-US")}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

// ---- Sounds (Part 12) ---------------------------------------------------------------------------------------

type SoundColumn = "name" | "reels" | "plays"
const SOUND_COLUMNS: readonly SoundColumn[] = ["name", "reels", "plays"]
/** A name sorts A to Z first; a number, biggest first. */
const soundStartsOn = (column: SoundColumn) => (column === "name" ? ("asc" as const) : ("desc" as const))

/** Sounds: the audio of the account's reels in the time picked, most used first. One click shows its reels on the right. */
export function SoundsPane({
  sounds,
  network,
  openId,
  notRead,
  onOpen,
}: {
  sounds: SoundRow[]
  network: TrackerNetwork
  openId: string | undefined
  notRead: string | null
  onOpen: (id: string) => void
}) {
  const words = TRACKER_WORDS[network]
  // Most used first; the Plays heading sorts by plays added up, kept as every tally sort is.
  const { sort, direction, toggleSort } = useRememberedTableSort<SoundColumn>("content-ig-tally-sounds", SOUND_COLUMNS, { sort: "reels", direction: "desc" }, soundStartsOn)
  const rows = sortRows(sounds, { sort, direction }, { name: (sound) => sound.name.toLowerCase(), reels: (sound) => sound.reels, plays: (sound) => sound.plays })
  return (
    <CrmTable<SoundColumn>
      columns={[
        { key: "name", label: "Sound", column: "main", className: "min-w-40" },
        { key: "reels", label: words.kinds.reel, column: "meta", className: TIGHT_COLUMN },
        { key: "plays", label: "Views", column: "meta", className: cn(TIGHT_COLUMN, "hidden md:hidden @lg:table-cell") },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      actions={false}
      empty={sounds.length ? null : (notRead ?? `No ${words.one} in this time uses a sound ${words.app} named.`)}
    >
      {rows.map((sound) => (
        <CrmTableRow key={sound.id} open={sound.id === openId} label={sound.name} onOpen={() => onOpen(sound.id)} cog={false}>
          <MainCell
            name={sound.name}
            line={sound.original ? `Original · ${sound.artist}` : sound.artist}
            lead={
              <span className="grid size-7 shrink-0 place-items-center rounded-md bg-muted">
                <MusicIcon className="size-3.5 text-muted-foreground" aria-hidden />
              </span>
            }
          />
          <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "tabular-nums")}>
            {sound.reels.toLocaleString("en-US")}
          </TableCell>
          <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "hidden tabular-nums md:hidden @lg:table-cell")}>
            {formatCount(sound.plays)}
          </TableCell>
        </CrmTableRow>
      ))}
    </CrmTable>
  )
}
