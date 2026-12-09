import * as React from "react"
import {
  ArrowLeftIcon,
  HashIcon,
  Loader2Icon,
  MusicIcon,
  PlusIcon,
  RotateCwIcon,
  Trash2Icon,
  UserRoundSearchIcon,
  HistoryIcon,
  UsersIcon,
  TrophyIcon,
  FilmIcon,
} from "lucide-react"

import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { EnterOnDoubleClick, rowMark } from "@/components/content-app/enter-on-double-click"
import { TIGHT_COLUMN } from "@/components/content-app/tight-column"
import { DetailNote, DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { Button } from "@/components/ui/button"
import { TableCell } from "@/components/ui/table"
import { postedDateText } from "@/lib/social/wording"
import { cn } from "@/lib/utils"
import { formatCount } from "@/lib/viral/creators"
import {
  hashtagsThatWin,
  HASHTAGS_MIN_FINDS,
  KEYWORD_KIND_LABELS,
  keywordKind,
  keywordValue,
  soundKeyOf,
  soundsOf,
  type KeywordKind,
  type SoundRow,
} from "@/lib/viral/instagram"
import { isKeywordWorking, typical, type ViralKeyword, type ViralVideo } from "@/lib/viral/viral"

/** One keyword as the Keywords tab lists it (Part 12). */
export type KeywordRow = {
  keyword: ViralKeyword
  kind: KeywordKind
  found: number
  /** The middle number of its finds' plays, hidden plays left out. */
  typicalPlays: number | null
  best: ViralVideo | null
  /** Its five best finds, most plays first. */
  top: ViralVideo[]
}

/** Each keyword with what it found, worked out from the project's finds, so the tab reads nothing more. */
export function keywordRows(keywords: ViralKeyword[], videos: ViralVideo[]): KeywordRow[] {
  return keywords.map((keyword) => {
    const mine = videos.filter((video) => video.keywords.includes(keyword.keyword))
    const plays = mine.flatMap((video) => (video.views === null ? [] : [video.views]))
    const top = [...mine].sort((a, b) => (b.views ?? -1) - (a.views ?? -1)).slice(0, 5)
    return { keyword, kind: keywordKind(keyword.keyword), found: mine.length, typicalPlays: typical(plays), best: top[0] ?? null, top }
  })
}

/** How a keyword's last read went, in a few words. */
function statusWords(keyword: ViralKeyword): string {
  if (keyword.status === "queued") return "Waiting to be read"
  if (keyword.status === "searching") return "Reading now"
  if (keyword.status === "failed") return "Failed"
  return keyword.ran_at ? postedDateText(new Date(keyword.ran_at)) : "Not read yet"
}

type KeywordColumn = "keyword" | "kind" | "found" | "typical" | "best" | "searched"

/** Each column after the keyword is as wide as its words and comes in where it fits. */
const KEYWORD_COLUMNS: ReadonlyArray<{ key: Exclude<KeywordColumn, "keyword">; label: string; className: string }> = [
  { key: "kind", label: "Kind", className: "hidden md:hidden @md:table-cell" },
  { key: "found", label: "Found", className: "hidden md:hidden @lg:table-cell" },
  { key: "typical", label: "Typical views", className: "hidden md:hidden @2xl:table-cell" },
  // Up to 320px, as a reel's title needs it: at 224px "The 30 second stretch that fixed my back" lost 71px at 1440
  // while the keyword's own column had room to give (polish batch 13).
  { key: "best", label: "Best reel", className: "hidden md:hidden @4xl:table-cell max-w-80" },
  { key: "searched", label: "Last search", className: "hidden md:hidden @xl:table-cell" },
]

/**
 * The Keywords tab (Part 12; it took the Keywords dropdown's place): every
 * keyword, hashtag and creator with what it found. One click shows it on the
 * right with its five best finds, a double click opens Found videos narrowed
 * to it.
 */
export function KeywordsTable({
  rows,
  openId,
  onPick,
  onEnter,
  empty,
}: {
  rows: KeywordRow[]
  openId: string | null
  onPick: (row: KeywordRow) => void
  onEnter: (row: KeywordRow) => void
  empty: React.ReactNode
}) {
  const [sort, setSort] = React.useState<KeywordColumn>("found")
  const [direction, setDirection] = React.useState<"asc" | "desc">("desc")
  const sorted = React.useMemo(() => {
    const sign = direction === "asc" ? 1 : -1
    const value = (row: KeywordRow): number | string => {
      if (sort === "keyword") return row.keyword.keyword.toLowerCase()
      if (sort === "kind") return row.kind
      if (sort === "found") return row.found
      if (sort === "typical") return row.typicalPlays ?? -1
      if (sort === "best") return row.best?.views ?? -1
      return row.keyword.ran_at ? Date.parse(row.keyword.ran_at) : 0
    }
    return [...rows].sort((a, b) => {
      const left = value(a)
      const right = value(b)
      const order = typeof left === "string" ? left.localeCompare(String(right)) : left - Number(right)
      return order * sign || a.keyword.keyword.localeCompare(b.keyword.keyword)
    })
  }, [direction, rows, sort])
  const byId = new Map(rows.map((row) => [row.keyword.id, row]))
  return (
    <EnterOnDoubleClick onEnter={(id) => { const row = byId.get(id); if (row) onEnter(row) }}>
      <CrmTable<KeywordColumn>
        columns={[
          { key: "keyword", label: "Keyword", column: "main", className: "min-w-40" },
          ...KEYWORD_COLUMNS.map(({ key, label, className }) => ({ key, label, column: "meta" as const, className: cn(TIGHT_COLUMN, className) })),
        ]}
        sort={sort}
        direction={direction}
        onSort={(column) => {
          if (column === sort) setDirection((was) => (was === "desc" ? "asc" : "desc"))
          else {
            setSort(column)
            setDirection(column === "keyword" || column === "kind" ? "asc" : "desc")
          }
        }}
        actions={false}
        select={null}
        empty={rows.length ? null : empty}
      >
        {sorted.map((row) => (
          <CrmTableRow key={row.keyword.id} open={row.keyword.id === openId} label={row.keyword.keyword} onOpen={() => onPick(row)} cog={false}>
            <MainCell
              name={row.keyword.keyword}
              line={row.keyword.status === "failed" ? (row.keyword.error ?? "The last read failed.") : statusWords(row.keyword)}
            >
              <span hidden {...rowMark(row.keyword.id)} />
            </MainCell>
            {KEYWORD_COLUMNS.map(({ key, className }) => (
              <TableCell key={key} column="mutedMeta" className={cn(TIGHT_COLUMN, "tabular-nums", className)}>
                {key === "kind" ? (
                  KEYWORD_KIND_LABELS[row.kind]
                ) : key === "found" ? (
                  formatCount(row.found)
                ) : key === "typical" ? (
                  formatCount(row.typicalPlays)
                ) : key === "best" ? (
                  <span className="block truncate">{row.best?.title ?? "-"}</span>
                ) : (
                  statusWords(row.keyword)
                )}
              </TableCell>
            ))}
          </CrmTableRow>
        ))}
      </CrmTable>
    </EnterOnDoubleClick>
  )
}

/** One keyword on the right: how its reads went and its five best finds, each opening in Found videos. */
export function KeywordPanel({
  row,
  sample,
  busy,
  onBack,
  onSearchAgain,
  onRemove,
  onOpenFind,
  onTrack,
}: {
  row: KeywordRow
  sample: boolean
  busy: boolean
  onBack: () => void
  onSearchAgain: () => void
  onRemove: () => void
  onOpenFind: (video: ViralVideo) => void
  /** An @creator's account, opened in IG Account Tracker (`ig-account-tracker.md`, Part 11). */
  onTrack: (handle: string) => void
}) {
  const { keyword } = row
  const working = isKeywordWorking(keyword.status)
  return (
    <RecordFrame
      avatar={<HashIcon className="size-4" aria-hidden />}
      title={keyword.keyword}
      line={KEYWORD_KIND_LABELS[row.kind]}
      hideLabel="Hide the keyword"
      body={
        <div className="grid grid-cols-[minmax(0,1fr)]">
          <PanelCard icon={<HistoryIcon />} storageId="ig-keyword-reads" title="Reads">
            <DetailRows>
              <DetailRow label="Last search" value={statusWords(keyword)} />
              <DetailRow label="Found" value={formatCount(row.found)} />
              <DetailRow label="New at the last read" value={formatCount(keyword.new_count)} />
              <DetailRow label="Typical views" value={formatCount(row.typicalPlays)} />
            </DetailRows>
            {keyword.status === "failed" && keyword.error ? <DetailNote>{keyword.error}</DetailNote> : null}
          </PanelCard>
          <BestFinds storageId="ig-keyword-best" videos={row.top} onOpenFind={onOpenFind} empty="Nothing found by it yet." />
        </div>
      }
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onBack}>
            <ArrowLeftIcon />
            Hashtags that win
          </Button>
          {sample ? null : (
            <>
              <Button type="button" variant="outline" disabled={busy} onClick={onRemove} aria-label={`Remove ${keyword.keyword}`}>
                <Trash2Icon />
              </Button>
              {row.kind === "creator" ? (
                <Button type="button" variant="outline" disabled={busy} onClick={() => onTrack(keywordValue(keyword.keyword))}>
                  <UserRoundSearchIcon />
                  Track this account
                </Button>
              ) : null}
              <Button type="button" disabled={busy || working} onClick={onSearchAgain}>
                {working ? <Loader2Icon className="animate-spin" /> : <RotateCwIcon />}
                {working ? "Reading…" : "Search again"}
              </Button>
            </>
          )}
        </>
      }
    />
  )
}

function BestFinds({
  storageId,
  videos,
  onOpenFind,
  empty,
  title = "Best finds",
  icon = <TrophyIcon />,
}: {
  storageId: string
  videos: ViralVideo[]
  onOpenFind: (video: ViralVideo) => void
  empty: string
  title?: string
  icon?: React.ReactNode
}) {
  return (
    <PanelCard storageId={storageId} title={title} icon={icon}>
      {videos.length ? (
        // One column no wider than the card, so a long title is cut and the views keep their place: a row was the
        // title's whole width, 324px in a 200px panel (polish batch 11).
        <ol className="grid grid-cols-[minmax(0,1fr)] gap-1 text-sm">
          {videos.map((video) => (
            <li key={video.key} className="min-w-0">
              <button type="button" className="flex w-full items-center justify-between gap-3 rounded-md px-1 py-1 text-left hover:bg-muted" onClick={() => onOpenFind(video)}>
                <span className="min-w-0 truncate">{video.title}</span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{formatCount(video.views)}</span>
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">{empty}</p>
      )}
    </PanelCard>
  )
}

/**
 * Hashtags that win (Part 11): the hashtags the best finds use more than the
 * rest, each with Add, which makes it a keyword and reads it. On the right of
 * the Keywords tab while no keyword is open.
 */
export function HashtagsPanel({
  videos,
  keywords,
  sample,
  busy,
  onAdd,
}: {
  videos: ViralVideo[]
  keywords: ViralKeyword[]
  sample: boolean
  busy: boolean
  onAdd: (tag: string) => void
}) {
  const tags = hashtagsThatWin(videos.map((video) => ({ caption: video.caption, views: video.views })))
  const kept = new Set(keywords.map((keyword) => keyword.keyword.toLowerCase()))
  return (
    <RecordFrame
      avatar={<HashIcon className="size-4" aria-hidden />}
      title="Best hashtags"
      line="In the best quarter's captions more than the rest"
      hideLabel="Hide hashtags that win"
      body={
        <div className="grid grid-cols-[minmax(0,1fr)]">
          <PanelCard icon={<HashIcon />} storageId="ig-hashtags-win" title="Hashtags" meta={tags.length || undefined}>
            {tags.length ? (
              <ul className="grid gap-2 text-sm">
                {tags.map((tag) => (
                  // The hashtag has its own line, whole; how often and Add go under it (polish batch 11).
                  <li key={tag.tag} className="grid gap-0.5">
                    <span className="min-w-0 font-medium break-words">{tag.tag}</span>
                    <span className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {tag.inBest} of the best {tag.best}
                      </span>
                      {kept.has(tag.tag) ? (
                        <span className="text-xs text-muted-foreground">A keyword</span>
                      ) : sample ? null : (
                        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => onAdd(tag.tag)}>
                          <PlusIcon />
                          Add
                        </Button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                {videos.length < HASHTAGS_MIN_FINDS
                  ? `Named once ${HASHTAGS_MIN_FINDS} finds show their views. This project has ${videos.length}.`
                  : "No hashtag stands out: the best finds use the same ones as the rest."}
              </p>
            )}
          </PanelCard>
          <p className="px-1 text-xs text-muted-foreground">Click a keyword in the list to see it here.</p>
        </div>
      }
    />
  )
}

/** The Sounds tab's rows, from the found reels (Part 13). */
export function soundRows(videos: ViralVideo[]): SoundRow[] {
  return soundsOf(
    videos.map((video) => ({
      soundId: video.sound?.id ?? null,
      soundName: video.sound?.name ?? null,
      soundArtist: video.sound?.artist ?? null,
      soundOriginal: video.sound?.original ?? false,
      channelName: video.channelName,
      views: video.views,
    }))
  )
}

/** The reels using one sound, most plays first. */
export function reelsOfSound(videos: ViralVideo[], soundId: string): ViralVideo[] {
  return videos
    .filter((video) => soundKeyOf({ soundId: video.sound?.id ?? null, soundOriginal: video.sound?.original ?? false, channelName: video.channelName }) === soundId)
    .sort((a, b) => (b.views ?? -1) - (a.views ?? -1))
}

type SoundColumn = "sound" | "reels" | "plays"

/**
 * The Sounds tab (Part 13): the audio the found reels use, most-used first.
 * One click shows its reels on the right, a double click opens Found videos
 * narrowed to it. Nothing is read for it: it comes from the reels found.
 */
export function SoundsTable({
  rows,
  openId,
  onPick,
  onEnter,
  empty,
}: {
  rows: SoundRow[]
  openId: string | null
  onPick: (row: SoundRow) => void
  onEnter: (row: SoundRow) => void
  empty: React.ReactNode
}) {
  const [sort, setSort] = React.useState<SoundColumn>("reels")
  const [direction, setDirection] = React.useState<"asc" | "desc">("desc")
  const sorted = React.useMemo(() => {
    const sign = direction === "asc" ? 1 : -1
    return [...rows].sort((a, b) => {
      const order = sort === "sound" ? a.name.localeCompare(b.name) : sort === "reels" ? a.reels - b.reels : a.plays - b.plays
      return order * sign || a.name.localeCompare(b.name)
    })
  }, [direction, rows, sort])
  const byId = new Map(rows.map((row) => [row.id, row]))
  return (
    <EnterOnDoubleClick onEnter={(id) => { const row = byId.get(id); if (row) onEnter(row) }}>
      <CrmTable<SoundColumn>
        columns={[
          { key: "sound", label: "Sound", column: "main", className: "min-w-40" },
          { key: "reels", label: "Reels", column: "meta", className: cn(TIGHT_COLUMN, "hidden md:hidden @md:table-cell") },
          { key: "plays", label: "Views", column: "meta", className: cn(TIGHT_COLUMN, "hidden md:hidden @lg:table-cell") },
        ]}
        sort={sort}
        direction={direction}
        onSort={(column) => {
          if (column === sort) setDirection((was) => (was === "desc" ? "asc" : "desc"))
          else {
            setSort(column)
            setDirection(column === "sound" ? "asc" : "desc")
          }
        }}
        actions={false}
        select={null}
        empty={rows.length ? null : empty}
      >
        {sorted.map((row) => (
          <CrmTableRow key={row.id} open={row.id === openId} label={row.name} onOpen={() => onPick(row)} cog={false}>
            <MainCell name={row.name} line={row.original ? `Original · ${row.artist}` : row.artist}>
              <span hidden {...rowMark(row.id)} />
            </MainCell>
            <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "tabular-nums hidden md:hidden @md:table-cell")}>
              {row.reels.toLocaleString("en-US")}
            </TableCell>
            <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "tabular-nums hidden md:hidden @lg:table-cell")}>
              {formatCount(row.plays)}
            </TableCell>
          </CrmTableRow>
        ))}
      </CrmTable>
    </EnterOnDoubleClick>
  )
}

/** One sound on the right: who made it and the found reels that use it, each opening in Found videos. */
export function SoundPanel({ sound, reels, onOpenFind }: { sound: SoundRow | null; reels: ViralVideo[]; onOpenFind: (video: ViralVideo) => void }) {
  if (!sound) {
    return <EmptyRecord title="Sound" icon={<MusicIcon aria-hidden />} line="Click a sound to see the reels that use it." hideLabel="Hide the sound" />
  }
  return (
    <RecordFrame
      avatar={<MusicIcon className="size-4" aria-hidden />}
      title={sound.name}
      line={sound.original ? `Original audio · ${sound.artist}` : sound.artist}
      hideLabel="Hide the sound"
      body={
        <div className="grid grid-cols-[minmax(0,1fr)]">
          <PanelCard icon={<UsersIcon />} storageId="ig-sound-numbers" title="Used by">
            <DetailRows>
              <DetailRow label="Found reels" value={sound.reels.toLocaleString("en-US")} />
              <DetailRow label="Their views" value={formatCount(sound.plays)} />
            </DetailRows>
          </PanelCard>
          <BestFinds storageId="ig-sound-reels" title="Reels" icon={<FilmIcon />} videos={reels} onOpenFind={onOpenFind} empty="No found reel uses it any more." />
        </div>
      }
    />
  )
}
