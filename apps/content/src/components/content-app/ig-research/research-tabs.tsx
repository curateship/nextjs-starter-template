import * as React from "react"
import {
  type LucideIcon,
  ClockIcon,
  EyeIcon,
  FilmIcon,
  GaugeIcon,
  HashIcon,
  MusicIcon,
  PlusIcon,
  RefreshCwIcon,
  ShapesIcon,
  SparklesIcon,
  TrophyIcon,
  UserRoundIcon,
  UserRoundSearchIcon,
  XIcon,
} from "lucide-react"

import { askAction } from "@/components/content-app/ask-action"
import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { useLocalList } from "@/components/content-app/local-list"
import { When } from "@/components/content-app/when"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyDate, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { STATUS_DOT } from "@/components/shared/status-label"
import { NoneCell } from "@/components/shared/table-cells"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import type { RecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList } from "@/components/shared/three-panel/records-list"
import { Button } from "@/components/ui/button"
import { getViralErrorMessage } from "@/lib/api/viral/viral"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import type { IgSearch } from "@/lib/content-app/ig-research"
import { sortRows } from "@/lib/hooks/use-table-sort"
import { useListSearchNavigate } from "@/lib/nav/list-search"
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
import { countVideos, isKeywordWorking, typical, type ViralKeyword, type ViralProjectScreen, type ViralVideo } from "@/lib/viral/viral"

/** What an open research project hands each of its tabs (`workspace/docs/ig-research.md`). */
export type ResearchTabProps = {
  screen: ViralProjectScreen
  search: IgSearch & { page?: number; size?: number }
  /** The arrow back and the four tabs, which start every tab's header. */
  tabs: React.ReactNode
  /** + Add. */
  primary: React.ReactNode
  onAdd: () => void
  /** Why nothing new comes in, over the list. */
  notice: React.ReactNode
  /** The project's own record, while the header's ⋮ has it open. */
  settings: React.ReactNode
  settingsIcon: LucideIcon
  work: RecordWork
  /** A find opens on Found videos, in the kind it is, narrowed as asked. */
  onOpenFind: (video: ViralVideo, narrow?: { keyword?: string; sound?: string }) => void
  frame: CrmFrame
}

/** The header's ⋮: the project's settings, which open on the right as a record does. */
export const settingsItem = ({ screen, settingsIcon: Icon }: ResearchTabProps, open: (id: string) => void) => [
  { label: "Project settings", icon: <Icon className="size-4" />, onClick: () => open(screen.project.id) },
]

/** One keyword as the Keywords tab lists it (Part 12). */
export type KeywordRow = {
  id: string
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
    return { id: keyword.id, keyword, kind: keywordKind(keyword.keyword), found: mine.length, typicalPlays: typical(plays), best: top[0] ?? null, top }
  })
}

const readingWords: Partial<Record<ViralKeyword["status"], string>> = { queued: "Waiting to be read", searching: "Reading now", failed: "Failed" }

type KeywordColumn = "keyword" | "kind" | "found" | "typical" | "best" | "searched"
const KEYWORD_COLUMNS: readonly KeywordColumn[] = ["keyword", "kind", "found", "typical", "best", "searched"]
/** Words sort A to Z first; figures, biggest first. */
const keywordStartsOn = (column: KeywordColumn) => (column === "keyword" || column === "kind" ? "asc" : "desc")

/**
 * The Keywords tab (Part 12): every keyword, hashtag and creator with what it
 * found. One click shows it on the right with its five best finds, a double
 * click opens Found videos narrowed to it. With none open the right panel has
 * the hashtags that win.
 */
export function KeywordsTab({
  rows,
  adding,
  onSearchAgain,
  onRemove,
  onTrack,
  onAddTag,
  ...tab
}: ResearchTabProps & {
  rows: KeywordRow[]
  /** A hashtag that wins is being added. */
  adding: boolean
  onSearchAgain: (keyword: ViralKeyword) => Promise<unknown>
  onRemove: (keyword: ViralKeyword) => Promise<unknown>
  /** An @creator's account, opened in IG Account Tracker (`ig-account-tracker.md`, Part 11). */
  onTrack: (handle: string) => void
  onAddTag: (tag: string) => void
}) {
  const { screen, search, work, onOpenFind, frame } = tab
  const setSearch = useListSearchNavigate()
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<KeywordColumn>("content-ig-keywords", KEYWORD_COLUMNS, { sort: "found", direction: "desc" }, keywordStartsOn)
  const q = search.q ?? ""
  const needle = q.trim().toLowerCase()
  const left = rows.filter((row) => !needle || row.keyword.keyword.toLowerCase().includes(needle))
  const found = sortRows(left, { sort, direction }, {
    keyword: (row) => row.keyword.keyword.toLowerCase(),
    kind: (row) => row.kind,
    found: (row) => row.found,
    typical: (row) => row.typicalPlays ?? -1,
    best: (row) => row.best?.views ?? -1,
    searched: (row) => (row.keyword.ran_at ? Date.parse(row.keyword.ran_at) : 0),
  })
  const openRow = rows.find((row) => row.id === search.open) ?? null
  const { list, shown, pager } = useLocalList({
    noun: { one: "keyword", many: "keywords" },
    rows: found,
    nameOf: (row) => row.keyword.keyword,
    search,
    known: openRow !== null || tab.settings !== null,
    filterKey: q,
    sortKey: `${sort}|${direction}`,
    openFirst: false,
    work,
    describeError: getViralErrorMessage,
  })

  const showFinds = (row: KeywordRow) => setSearch({ ig: undefined, open: undefined, q: undefined, page: undefined, keyword: row.keyword.keyword })
  const actionsOf = (row: KeywordRow): RecordAction[] => {
    const { keyword } = row
    const working = isKeywordWorking(keyword.status)
    return [
      { tick: "finds", label: "Show its finds", short: "Finds", icon: FilmIcon, act: () => showFinds(row) },
      ...(screen.project.sample
        ? []
        : [
            {
              tick: "again",
              label: working ? "Reading now" : "Search again",
              short: working ? "Reading" : "Search",
              icon: RefreshCwIcon,
              primary: true,
              busy: working || work.busy,
              act: () => work.act(row.id, () => onSearchAgain(keyword)),
            },
            ...(row.kind === "creator"
              ? [{ tick: "track", label: "Track this account", short: "Track", icon: UserRoundSearchIcon, act: () => onTrack(keywordValue(keyword.keyword)) }]
              : []),
          ]),
      { tick: "hashtags", label: "Hashtags that win", short: "Hashtags", icon: HashIcon, act: () => setSearch({ open: undefined }) },
      ...(screen.project.sample
        ? []
        : [
            askAction({
              tick: "remove",
              label: "Remove",
              icon: XIcon,
              destructive: true,
              title: `Remove "${keyword.keyword}"?`,
              description: keyword.result_count
                ? `The ${countVideos(keyword.result_count)} it found leave the list, unless another keyword also found them. Ideas in a Vault stay.`
                : "It has found nothing yet, so nothing else changes.",
              confirmLabel: "Remove keyword",
              describeError: getViralErrorMessage,
              work: () => work.work(row.id, () => onRemove(keyword)),
            }),
          ]),
    ]
  }

  const middle = (
    <RecordsList<KeywordRow, KeywordColumn>
      name="content-ig-keywords"
      list={list}
      rows={shown}
      tabs={tab.tabs}
      notice={tab.notice}
      search={{ value: q, label: "Search keywords" }}
      menuItems={settingsItem(tab, list.open)}
      primary={tab.primary}
      main={{
        key: "keyword",
        label: "Keyword",
        cell: (row) => ({
          name: row.keyword.keyword,
          line: row.keyword.status === "failed" ? <span className="text-destructive">{row.keyword.error ?? "The last read failed."}</span> : undefined,
        }),
      }}
      columns={[
        { key: "kind", label: "Type", className: "hidden md:hidden @md:table-cell", cell: (row) => KEYWORD_KIND_LABELS[row.kind] },
        { key: "found", label: "Found", className: "hidden md:hidden @lg:table-cell", cellClassName: "tabular-nums", cell: (row) => formatCount(row.found) },
        {
          key: "typical",
          label: "Typical views",
          className: "hidden md:hidden @3xl:table-cell",
          cellClassName: "tabular-nums",
          cell: (row) => (row.typicalPlays === null ? <NoneCell /> : formatCount(row.typicalPlays)),
        },
        // Up to 320px, as a reel's title needs it (polish batch 13).
        { key: "best", label: "Best reel", className: "hidden md:hidden @[67rem]:table-cell max-w-80", cell: (row) => (row.best ? <span className="block truncate">{row.best.title}</span> : <NoneCell />) },
        { key: "searched", label: "Last search", className: "hidden md:hidden @xl:table-cell", cell: (row) => readingWords[row.keyword.status] ?? <When at={row.keyword.ran_at} /> },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      usualSort={usualSort}
      onSortReset={resetSort}
      actions={actionsOf}
      bulk={null}
      onEnter={(id) => {
        const row = rows.find((each) => each.id === id)
        if (row) showFinds(row)
      }}
      empty={
        rows.length ? (
          <NoMatches words={q} noun="keywords" onClear={() => setSearch({ q: undefined, page: undefined })} />
        ) : (
          <InView>
            <EmptyLine line="No keywords yet. Add words, #hashtags or @creators." action={<EmptyLineButton label="Add" onClick={tab.onAdd} />} />
          </InView>
        )
      }
      pager={pager}
    />
  )

  return frame({
    ids: [],
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Keyword",
      showLabel: "Show the keyword",
      content:
        tab.settings ??
        (openRow ? (
          <KeywordRecord key={openRow.id} row={openRow} actions={actionsOf(openRow)} onOpenFind={(video) => onOpenFind(video, { keyword: openRow.keyword.keyword })} />
        ) : (
          <HashtagsRecord videos={screen.videos} keywords={screen.keywords} sample={screen.project.sample} busy={adding} onAdd={onAddTag} />
        )),
    },
  })
}

/** One keyword on the right: how its reads went and its five best finds, each opening in Found videos. */
function KeywordRecord({ row, actions, onOpenFind }: { row: KeywordRow; actions: RecordAction[]; onOpenFind: (video: ViralVideo) => void }) {
  const { keyword } = row
  const working = isKeywordWorking(keyword.status)
  return (
    <RecordFrame
      avatar={<HashIcon />}
      title={keyword.keyword}
      status={
        keyword.status === "failed"
          ? { label: "The last read failed", dot: STATUS_DOT.wrong }
          : working
            ? { label: readingWords[keyword.status] ?? "Reading now", dot: STATUS_DOT.waiting }
            : keyword.ran_at
              ? { label: "Read", dot: STATUS_DOT.live }
              : { label: "Not read yet", dot: STATUS_DOT.quiet }
      }
      hideLabel="Hide the keyword"
      body={
        <>
          {keyword.status === "failed" ? <RecordNotice>{keyword.error ?? "The last read failed."}</RecordNotice> : null}
          <RecordDetails storageId="ig-keyword-reads">
            <PropertyRows>
              <PropertyFact icon={<ShapesIcon />} label="Type" value={KEYWORD_KIND_LABELS[row.kind]} />
              <PropertyFact
                icon={<ClockIcon />}
                label="Last search"
                value={working ? readingWords[keyword.status] : keyword.ran_at ? <PropertyDate value={keyword.ran_at} /> : "Never"}
                tone={working || keyword.ran_at ? "plain" : "empty"}
              />
              <PropertyFact icon={<FilmIcon />} label="Found" value={row.found.toLocaleString("en-US")} />
              <PropertyFact icon={<SparklesIcon />} label="New at the last read" value={keyword.new_count.toLocaleString("en-US")} />
              <PropertyFact icon={<GaugeIcon />} label="Typical views" value={row.typicalPlays === null ? "None" : formatCount(row.typicalPlays)} tone={row.typicalPlays === null ? "empty" : "plain"} />
            </PropertyRows>
          </RecordDetails>
          <BestFinds storageId="ig-keyword-best" title="Best finds" icon={<TrophyIcon />} videos={row.top} onOpenFind={onOpenFind} empty="Nothing found by it yet." />
        </>
      }
      footer={<RecordFooter kind="content-ig-keyword" defaults={["again", "finds"]} label="More for this keyword" actions={actions} />}
    />
  )
}

function BestFinds({
  storageId,
  title,
  icon,
  videos,
  onOpenFind,
  empty,
}: {
  storageId: string
  title: string
  icon: React.ReactNode
  videos: ViralVideo[]
  onOpenFind: (video: ViralVideo) => void
  empty: string
}) {
  return (
    <PanelCard storageId={storageId} title={title} icon={icon}>
      {videos.length ? (
        // One column no wider than the card, so a long title is cut and the views keep their place (polish batch 11).
        <ol className="grid grid-cols-[minmax(0,1fr)] gap-1 text-sm">
          {videos.map((video) => (
            <li key={video.key} className="min-w-0">
              <button type="button" className="flex w-full items-center justify-between gap-3 rounded-md px-1 py-1 text-left hover:bg-muted" onClick={() => onOpenFind(video)}>
                <span className="min-w-0 truncate">{video.title}</span>
                {video.views === null ? null : <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{formatCount(video.views)}</span>}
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
 * rest, each with Add, which makes it a keyword and reads it.
 */
function HashtagsRecord({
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
      avatar={<HashIcon />}
      title="Hashtags that win"
      line="In the best quarter's captions more than the rest"
      hideLabel="Hide the hashtags"
      body={
        <>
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
        </>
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
const SOUND_COLUMNS: readonly SoundColumn[] = ["sound", "reels", "plays"]
const soundStartsOn = (column: SoundColumn) => (column === "sound" ? "asc" : "desc")

/**
 * The Sounds tab (Part 13): the audio the found reels use, most-used first.
 * One click shows its reels on the right, a double click opens Found videos
 * narrowed to it. Nothing is read for it: it comes from the reels found.
 */
export function SoundsTab({ rows, ...tab }: ResearchTabProps & { rows: SoundRow[] }) {
  const { screen, search, work, onOpenFind, frame } = tab
  const setSearch = useListSearchNavigate()
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<SoundColumn>("content-ig-sounds", SOUND_COLUMNS, { sort: "reels", direction: "desc" }, soundStartsOn)
  const q = search.q ?? ""
  const needle = q.trim().toLowerCase()
  const left = rows.filter((row) => !needle || `${row.name} ${row.artist}`.toLowerCase().includes(needle))
  const found = sortRows(left, { sort, direction }, { sound: (row) => row.name.toLowerCase(), reels: (row) => row.reels, plays: (row) => row.plays })
  const openRow = rows.find((row) => row.id === search.open) ?? null
  const { list, shown, pager } = useLocalList({
    noun: { one: "sound", many: "sounds" },
    rows: found,
    nameOf: (row) => row.name,
    search,
    known: openRow !== null || tab.settings !== null,
    filterKey: q,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: getViralErrorMessage,
  })
  const showReels = (id: string) => setSearch({ ig: undefined, media: undefined, open: undefined, q: undefined, page: undefined, sound: id })
  const actionsOf = (row: SoundRow): RecordAction[] => [
    { tick: "finds", label: "Show its reels", short: "Reels", icon: FilmIcon, primary: true, act: () => showReels(row.id) },
  ]

  const middle = (
    <RecordsList<SoundRow, SoundColumn>
      name="content-ig-sounds"
      list={list}
      rows={shown}
      tabs={tab.tabs}
      notice={tab.notice}
      search={{ value: q, label: "Search sounds by name or artist" }}
      menuItems={settingsItem(tab, list.open)}
      primary={tab.primary}
      main={{ key: "sound", label: "Sound", cell: (row) => ({ name: row.name, line: row.original ? `Original · ${row.artist}` : row.artist }) }}
      columns={[
        { key: "reels", label: "Reels", className: "hidden md:hidden @md:table-cell", cellClassName: "tabular-nums", cell: (row) => row.reels.toLocaleString("en-US") },
        { key: "plays", label: "Views", className: "hidden md:hidden @lg:table-cell", cellClassName: "tabular-nums", cell: (row) => formatCount(row.plays) },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      usualSort={usualSort}
      onSortReset={resetSort}
      actions={actionsOf}
      bulk={null}
      onEnter={showReels}
      empty={
        rows.length ? (
          <NoMatches words={q} noun="sounds" onClear={() => setSearch({ q: undefined, page: undefined })} />
        ) : (
          <InView>No sounds yet. They come from the reels found, each reel's audio.</InView>
        )
      }
      pager={pager}
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Sound",
      showLabel: "Show the sound",
      content:
        tab.settings ??
        (openRow ? (
          <SoundRecord
            key={openRow.id}
            sound={openRow}
            reels={reelsOfSound(screen.videos, openRow.id)}
            actions={actionsOf(openRow)}
            onOpenFind={(video) => onOpenFind(video, { sound: openRow.id })}
          />
        ) : (
          <EmptyRecord
            title="Sound"
            icon={<MusicIcon aria-hidden />}
            line={rows.length ? NO_MATCH_LINE : "A sound shows here once a reel is found."}
            loading={found.length > 0}
            hideLabel="Hide the sound"
          />
        )),
    },
  })
}

/** One sound on the right: who made it and the found reels that use it, each opening in Found videos. */
function SoundRecord({ sound, reels, actions, onOpenFind }: { sound: SoundRow; reels: ViralVideo[]; actions: RecordAction[]; onOpenFind: (video: ViralVideo) => void }) {
  return (
    <RecordFrame
      avatar={<MusicIcon />}
      title={sound.name}
      hideLabel="Hide the sound"
      body={
        <>
          <RecordDetails storageId="ig-sound-numbers">
            <PropertyRows>
              <PropertyFact icon={<UserRoundIcon />} label="By" value={sound.artist || "None"} tone={sound.artist ? "plain" : "empty"} />
              <PropertyFact icon={<ShapesIcon />} label="Type" value={sound.original ? "Original audio" : "Music"} />
              <PropertyFact icon={<FilmIcon />} label="Found reels" value={sound.reels.toLocaleString("en-US")} />
              <PropertyFact icon={<EyeIcon />} label="Their views" value={formatCount(sound.plays)} />
            </PropertyRows>
          </RecordDetails>
          <BestFinds storageId="ig-sound-reels" title="Reels" icon={<FilmIcon />} videos={reels} onOpenFind={onOpenFind} empty="No found reel uses it any more." />
        </>
      }
      footer={<RecordFooter kind="content-ig-sound" defaults={["finds"]} label="More for this sound" actions={actions} />}
    />
  )
}
