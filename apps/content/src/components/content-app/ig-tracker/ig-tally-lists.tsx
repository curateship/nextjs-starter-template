import { MusicIcon, PinIcon } from "lucide-react"

import { When } from "@/components/content-app/when"
import { CountCell, FigureCell } from "@/components/content-app/channel-tracker/tally-parts"
import { PostCard, postCardWidth, PostRowPicture } from "@/components/content-app/ig-tracker/post-card"
import { pinAction } from "@/components/content-app/pin-button"
import { PinnedMark } from "@/components/content-app/pinned-mark"
import { TIGHT_COLUMN } from "@/components/content-app/tight-column"
import type { RecordAction } from "@/components/shared/record-footer"
import type { ListColumn, ListGrid } from "@/components/shared/three-panel/records-list"
import { engagementOf, engagementPer100, measureOf, MEASURE_WORD, TRACKER_WORDS, type EngagementBase, type IgPost, type PostKind, type PostOrder, type TrackerNetwork } from "@/lib/content-app/ig-tracker/ig-tally"
import { isOutlier, timesText } from "@/lib/content-app/outliers"
import { formatDate } from "@/lib/format/format-time"
import { cn } from "@/lib/utils"
import { formatCount } from "@/lib/viral/creators"
import type { SoundRow } from "@/lib/viral/instagram"

/** An account tally's Posts and Sounds tabs (`workspace/docs/ig-account-tracker.md`): their columns, cards and what a row can do. */

/** A post as a row of a list: its code is its id. */
export type PostRow = IgPost & { id: string }

export type PostColumn = "title" | "plays" | "likes" | "comments" | "engagement" | "posted"
export const POST_COLUMN_ORDER: Record<PostColumn, PostOrder> = { title: "title", plays: "plays", likes: "likes", engagement: "engagement", comments: "comments", posted: "newest" }
const ORDER_COLUMN: Partial<Record<PostOrder, PostColumn>> = { title: "title", plays: "plays", likes: "likes", engagement: "engagement", comments: "comments", newest: "posted" }

/** The heading marked as sorted. Outliers first has none of its own, so it is the measure it is read against. */
export function postSortColumn(order: PostOrder, kind: PostKind): PostColumn {
  const reels = kind === "reel"
  return ORDER_COLUMN[order === "plays" && !reels ? "likes" : order] ?? (reels ? "plays" : "likes")
}

/** A post's marks: pinned on its profile (Part 17), paid (Part 13), a collab, and its outlier figure (Part 14). */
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

export function postsTable({
  kind,
  base,
  outliers,
  pins,
  onPin,
}: {
  kind: PostKind
  /** What engagement counts against: followers on Instagram, views on TikTok. */
  base: EngagementBase
  outliers: Map<string, number>
  /** The posts pinned to the top of the list here. A post's own `pinned` is the profile's pin, its grey "Pinned" mark. */
  pins: ReadonlySet<string>
  onPin: (code: string, pinned: boolean) => void
}) {
  const reels = kind === "reel"
  const columns: ListColumn<PostRow, PostColumn>[] = [
    ...(reels ? [{ key: "plays" as const, label: "Views", className: TIGHT_COLUMN, cellClassName: "tabular-nums", cell: (post: PostRow) => <CountCell value={post.plays} /> }] : []),
    {
      key: "likes",
      label: "Likes",
      className: cn(TIGHT_COLUMN, reels && "hidden md:hidden @xl:table-cell"),
      cellClassName: "tabular-nums",
      cell: (post) => <CountCell value={post.likes} />,
    },
    {
      key: "engagement",
      label: "Engagement",
      className: cn(TIGHT_COLUMN, "hidden md:hidden @2xl:table-cell"),
      cellClassName: "tabular-nums",
      cell: (post) => <FigureCell text={engagementPer100(engagementOf(post, base))} />,
    },
    {
      key: "comments",
      label: "Comments",
      className: cn(TIGHT_COLUMN, "hidden md:hidden @3xl:table-cell"),
      cellClassName: "tabular-nums",
      cell: (post) => <CountCell value={post.comments} />,
    },
    // The day alone: the hour took the room the title needed (polish batch 10). It is in the post's panel.
    { key: "posted", label: "Posted", className: cn(TIGHT_COLUMN, "hidden md:hidden @lg:table-cell"), cellClassName: "whitespace-nowrap", cell: (post) => <When at={post.postedAt} /> },
  ]
  const grid: Pick<ListGrid<PostRow>, "card" | "columns"> = {
    columns: postCardWidth(reels),
    card: (post) => {
      const number = measureOf(post)
      return (
        <PostCard post={post} upright={reels} pinned={pins.has(post.code)}>
          <span className="flex flex-wrap gap-x-1 text-xs text-muted-foreground tabular-nums">
            <span>{number === null ? `${MEASURE_WORD[post.kind]} hidden` : `${formatCount(number)} ${MEASURE_WORD[post.kind]}`}</span>
            {engagementOf(post, base) === null ? null : (
              <span>
                <span aria-hidden>· </span>
                {engagementPer100(engagementOf(post, base))}
              </span>
            )}
          </span>
          <PostMarks post={post} times={outliers.get(post.code)} />
          <span className="text-xs text-muted-foreground">{formatDate(post.postedAt)}</span>
        </PostCard>
      )
    },
  }
  return {
    columns,
    grid,
    main: {
      key: "title" as const,
      label: "Post",
      cell: (post: PostRow) => ({
        name: post.title,
        line: postMarks(post, outliers.get(post.code)).join(" · ") || undefined,
        lead: <PostRowPicture post={post} />,
        children: pins.has(post.code) ? <PinnedMark /> : null,
      }),
    },
    actions: (post: PostRow): RecordAction[] => [pinAction(pins.has(post.code), () => onPin(post.code, !pins.has(post.code)))],
  }
}

export type SoundColumn = "name" | "reels" | "plays"
export const SOUND_COLUMNS: readonly SoundColumn[] = ["name", "reels", "plays"]
/** A name sorts A to Z first; a number, biggest first. */
export const soundStartsOn = (column: SoundColumn) => (column === "name" ? ("asc" as const) : ("desc" as const))

/** "Original · Desk Fit", or the artist. */
export const soundLine = (sound: SoundRow) => (sound.original ? `Original · ${sound.artist}` : sound.artist)

/** Sounds (Part 12): the audio of the account's reels in the time picked. One click shows its reels on the right. */
export function soundsTable(network: TrackerNetwork) {
  const columns: ListColumn<SoundRow, SoundColumn>[] = [
    { key: "reels", label: TRACKER_WORDS[network].kinds.reel, className: TIGHT_COLUMN, cellClassName: "tabular-nums", cell: (sound) => sound.reels.toLocaleString("en-US") },
    { key: "plays", label: "Views", className: cn(TIGHT_COLUMN, "hidden md:hidden @lg:table-cell"), cellClassName: "tabular-nums", cell: (sound) => formatCount(sound.plays) },
  ]
  return {
    columns,
    main: {
      key: "name" as const,
      label: "Sound",
      cell: (sound: SoundRow) => ({
        name: sound.name,
        line: soundLine(sound),
        lead: (
          <span className="grid size-7 shrink-0 place-items-center rounded-md bg-muted">
            <MusicIcon className="size-3.5 text-muted-foreground" aria-hidden />
          </span>
        ),
      }),
    },
  }
}
