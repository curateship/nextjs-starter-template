import * as React from "react"

import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SavedViewsControls, SaveViewDialog, type SavedViewsScreen } from "@/components/shared/saved-views"
import { FilterPopover } from "@/components/shared/filter-popover"
import type { SavedView } from "@/lib/api/saved-views"
import { getViralErrorMessage } from "@/lib/api/viral/viral"
import type { IgSearch } from "@/lib/content-app/ig-research"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { SAVED_VIEW_ERRORS, savedViewScreen, type SavedViewValues } from "@/lib/saved-views"
import { showErrorToast } from "@/lib/toast/error-toast"
import { formatCount } from "@/lib/viral/creators"
import type { ViralKeyword } from "@/lib/viral/viral"
import { describeViralView, VIRAL_SAVED_VIEW_KIND, viralViewFilters, type ViralViewFilters } from "@/lib/viral/viral-saved-views"
import {
  SUBSCRIBER_STEPS,
  VIRAL_FIT_CHOICES,
  VIRAL_SORTS,
  VIRAL_SOURCES,
  viralShowLabels,
  viralSortLabels,
  viralSourceLabels,
  type ViralCardSize,
  type ViralShow,
} from "@/lib/viral/viral-view"

const ANY = "any"

const CARD_SIZES: [ViralCardSize, string][] = [
  ["small", "Small"],
  ["medium", "Medium"],
  ["large", "Large"],
]

/** Everything Filter sets, taken away. */
const NONE = { src: undefined, fit: undefined, keyword: undefined, fmin: undefined, fmax: undefined, saved: undefined, sound: undefined, page: undefined }

/**
 * Found videos' and Hooks' Filter, with its saved views
 * (`workspace/docs/ig-research.md`). Everything picked goes in the address,
 * and a view keeps the words, the sort and the filters a keyword's finds are
 * narrowed by.
 */
export function useResearchFilters({
  projectId,
  search,
  keywords,
  views,
  counts,
  sound,
  cards,
}: {
  projectId: string
  search: IgSearch
  keywords: ViralKeyword[]
  views: SavedView[]
  /** How many are downloaded and analysed, for Show. Left out where it isn't offered. */
  counts?: { downloaded: number; analysed: number }
  /** The sound they are narrowed to, by its name. */
  sound: string | null
  /** The size of the cards, while they show as cards. */
  cards: { size: ViralCardSize; onSize: (size: ViralCardSize) => void } | null
}) {
  const setSearch = useListSearchNavigate()
  const [open, setOpen] = React.useState(false)
  const [saving, setSaving] = React.useState(false)

  const current = viralViewFilters({
    ...(search.q ? { q: search.q } : {}),
    ...(search.src ? { from: search.src } : {}),
    ...(search.fit ? { fit: search.fit } : {}),
    ...(search.keyword ? { keyword: search.keyword } : {}),
    ...(search.fmin ? { fmin: search.fmin } : {}),
    ...(search.fmax ? { fmax: search.fmax } : {}),
    ...(search.sort ? { sort: search.sort } : {}),
    ...(search.direction ? { direction: search.direction } : {}),
  })
  const here: SavedViewsScreen = {
    screen: savedViewScreen(VIRAL_SAVED_VIEW_KIND, projectId),
    describe: (filters) => describeViralView(viralViewFilters(filters)),
    kept: (filters) => viralViewFilters(filters) as SavedViewValues,
    describeError: (error) => {
      const message = error instanceof Error ? error.message : ""
      return (Object.values(SAVED_VIEW_ERRORS) as string[]).includes(message) ? message : getViralErrorMessage(error)
    },
  }
  /** A view says `from`; the address says `src`, a word no other part of the dashboard uses. */
  const change = ({ from, ...rest }: Record<string, unknown>) => setSearch({ ...rest, src: from, page: undefined })
  const pick = (patch: Record<string, unknown>) => ("from" in patch ? change(patch) : setSearch({ ...patch, page: undefined }))

  const openView = (saved: SavedView) => {
    const filters = viralViewFilters(saved.filters)
    if (filters.keyword && !keywords.some((keyword) => keyword.keyword === filters.keyword)) {
      showErrorToast(`The keyword "${filters.keyword}" was removed, so "${saved.name}" opened without it.`)
      delete filters.keyword
    }
    change({
      q: filters.q,
      from: filters.from,
      fit: filters.fit,
      keyword: filters.keyword,
      fmin: filters.fmin,
      fmax: filters.fmax,
      sort: filters.sort,
      direction: filters.direction,
    })
  }

  const count = [search.src, search.fit, search.keyword, search.fmin || search.fmax, counts && search.saved, search.sound].filter(Boolean).length

  return {
    count,
    clearAll: () => setSearch({ ...NONE, q: undefined }),
    filter: (
      <FilterPopover
        contentClassName="w-96"
        count={count}
        open={open}
        onOpenChange={setOpen}
        onClear={() => setSearch(NONE)}
        save={
          <Button
            type="button"
            onClick={() => {
              if (!Object.keys(current).length) {
                showErrorToast(SAVED_VIEW_ERRORS.needsFilters)
                return
              }
              setOpen(false)
              setSaving(true)
            }}
          >
            Save as view
          </Button>
        }
      >
        {counts ? (
          <Pick
            id="ig-filter-show"
            label="Show"
            value={search.saved ?? "all"}
            options={[
              ["all", viralShowLabels.all],
              ["downloaded", `${viralShowLabels.downloaded} · ${counts.downloaded}`],
              ["analysed", `${viralShowLabels.analysed} · ${counts.analysed}`],
            ]}
            onPick={(next) => setSearch({ saved: next === "all" ? undefined : (next as ViralShow), page: undefined })}
          />
        ) : null}
        <SortRows idPrefix="ig-filter" values={current} onChange={pick} />
        <ResearchFilterRows idPrefix="ig-filter" values={current} keywords={keywords} onChange={pick} />
        {search.sound ? (
          <FilterRow id="ig-filter-sound" label="Sound">
            <Button id="ig-filter-sound" type="button" variant="outline" className="justify-between" onClick={() => setSearch({ sound: undefined, page: undefined })}>
              <span className="truncate">{sound ?? "One sound"}</span>
              <span className="text-xs text-muted-foreground">Clear</span>
            </Button>
          </FilterRow>
        ) : null}
        {cards ? <Pick id="ig-filter-size" label="Card size" value={cards.size} options={CARD_SIZES} onPick={(next) => cards.onSize(next as ViralCardSize)} /> : null}
      </FilterPopover>
    ),
    view: (
      <SavedViewsControls
        here={here}
        views={views}
        filters={current as SavedViewValues}
        onOpen={openView}
        onClose={() => setSearch({ ...NONE, q: undefined, sort: undefined, direction: undefined })}
        editFields={({ filters, change: edit }) => {
          const values = viralViewFilters(filters)
          return (
            <>
              <div className="grid gap-2">
                <Label htmlFor="edit-view-search">Search</Label>
                <Input
                  id="edit-view-search"
                  value={typeof filters.q === "string" ? filters.q : ""}
                  maxLength={200}
                  placeholder="Words in the caption or creator"
                  onChange={(event) => edit({ q: event.target.value || undefined })}
                />
              </div>
              <SortRows idPrefix="edit-view" values={values} onChange={edit} />
              <ResearchFilterRows idPrefix="edit-view" values={values} keywords={keywords} onChange={edit} />
            </>
          )
        }}
        saveButton={false}
        buttonVariant="ghost"
      />
    ),
    window: <SaveViewDialog open={saving} here={here} filters={current as SavedViewValues} onClose={() => setSaving(false)} />,
  }
}

/** One row of Filter: its name and its choices. */
function Pick({ id, label, value, options, onPick }: { id: string; label: string; value: string; options: [value: string, label: string][]; onPick: (value: string) => void }) {
  return (
    <FilterRow id={id} label={label}>
      <PickBox id={id} value={value} options={options} onPick={onPick} />
    </FilterRow>
  )
}

function PickBox({ id, name, value, options, onPick }: { id: string; name?: string; value: string; options: [value: string, label: string][]; onPick: (value: string) => void }) {
  return (
    <Select value={value} onValueChange={onPick}>
      <SelectTrigger id={id} aria-label={name} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(([option, words]) => (
          <SelectItem key={option} value={option}>
            {words}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

type Patch = (patch: Record<string, string | number | undefined>) => void

function SortRows({ idPrefix, values, onChange }: { idPrefix: string; values: ViralViewFilters; onChange: Patch }) {
  return (
    <>
      <Pick
        id={`${idPrefix}-sort`}
        label="Sort by"
        value={values.sort ?? "score"}
        options={VIRAL_SORTS.map((one) => [one, viralSortLabels[one]])}
        onPick={(next) => onChange({ sort: next === "score" ? undefined : next })}
      />
      <Pick
        id={`${idPrefix}-direction`}
        label="Order"
        value={values.direction ?? "desc"}
        options={[
          ["desc", "Highest first"],
          ["asc", "Lowest first"],
        ]}
        onPick={(next) => onChange({ direction: next === "asc" ? "asc" : undefined })}
      />
    </>
  )
}

/** Where the finds come from, how well they fit, the keyword, and the creator's followers. Edit view has them too. */
function ResearchFilterRows({ idPrefix, values, keywords, onChange }: { idPrefix: string; values: ViralViewFilters; keywords: ViralKeyword[]; onChange: Patch }) {
  // A keyword a view keeps but that was removed since still shows, so it can be cleared.
  const words = keywords.map((keyword) => keyword.keyword)
  const choices = values.keyword && !words.includes(values.keyword) ? [...words, values.keyword] : words
  return (
    <>
      <Pick
        id={`${idPrefix}-from`}
        label="From"
        value={values.from ?? "both"}
        options={VIRAL_SOURCES.map((one) => [one, viralSourceLabels[one]])}
        onPick={(next) => onChange({ from: next === "both" ? undefined : next })}
      />
      <Pick
        id={`${idPrefix}-fit`}
        label="Fits the topic"
        value={String(values.fit ?? 0)}
        options={VIRAL_FIT_CHOICES.map((one) => [String(one), one ? `${one} or more` : "Any fit"])}
        onPick={(next) => onChange({ fit: next === "0" ? undefined : Number(next) })}
      />
      <Pick
        id={`${idPrefix}-keyword`}
        label="Keyword"
        value={values.keyword ?? ANY}
        options={[[ANY, "All keywords"], ...choices.map((keyword): [string, string] => [keyword, keyword])]}
        onPick={(next) => onChange({ keyword: next === ANY ? undefined : next })}
      />
      <FilterRow id={`${idPrefix}-fmin`} label="Followers">
        <div className="grid grid-cols-2 gap-2">
          <FollowerPick id={`${idPrefix}-fmin`} label="From" value={values.fmin} onPick={(fmin) => onChange({ fmin })} />
          <FollowerPick id={`${idPrefix}-fmax`} label="Up to" value={values.fmax} onPick={(fmax) => onChange({ fmax })} />
        </div>
      </FilterRow>
    </>
  )
}

function FollowerPick({ id, label, value, onPick }: { id: string; label: string; value: number | undefined; onPick: (value: number | undefined) => void }) {
  return (
    <PickBox
      id={id}
      name={`Followers ${label.toLowerCase()}`}
      value={value === undefined ? ANY : String(value)}
      options={[[ANY, `${label}: any`], ...SUBSCRIBER_STEPS.map((step): [string, string] => [String(step), `${label}: ${formatCount(step)}`])]}
      onPick={(next) => onPick(next === ANY ? undefined : Number(next))}
    />
  )
}
