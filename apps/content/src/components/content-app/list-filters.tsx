import * as React from "react"

import { FilterPick } from "@/components/dashboard-page/filter-pick"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SavedViewsControls, SaveViewDialog, type SavedViewsScreen } from "@/components/shared/saved-views"
import { Button } from "@/components/ui/button"
import { loadSavedViews, type SavedView } from "@/lib/api/saved-views"
import { isListViewName, keptListView, LIST_VIEW_KEYS, LIST_VIEW_KIND } from "@/lib/content-app/list-views"
import { useLoad } from "@/lib/hooks/use-load"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { SAVED_VIEW_ERRORS, savedViewScreen, type SavedViewValues } from "@/lib/saved-views"
import { showErrorToast } from "@/lib/toast/error-toast"

/** One row of a list's Filter, named after the address's own word for it. */
export type ListFilter = {
  key: string
  label: string
  /** The first choice, which filters nothing: "All folders". */
  any: string
  options: [value: string, label: string][]
  /** What else a pick changes in the address, such as a filter that no longer fits. */
  also?: Record<string, undefined>
}

/** The views' own refusals in their words, and anything else in the list's. */
const viewError = (describeError: (error: unknown) => string) => (error: unknown) => {
  const message = error instanceof Error ? error.message : ""
  return (Object.values(SAVED_VIEW_ERRORS) as string[]).includes(message) ? message : describeError(error)
}

/**
 * A list's Filter and its saved views, from its rows of choices. Every pick
 * goes in the address and starts the list at its first page. A view that names
 * something gone since, such as a deleted folder, says so and opens with the
 * rest.
 */
export function useListFilters({
  list,
  filters,
  search,
  clears = {},
  fresh,
  views: own,
  describeError,
}: {
  /** The list's own name. One in `LIST_VIEW_KEYS` keeps saved views. */
  list: string
  filters: ListFilter[]
  search: Record<string, unknown>
  /** What else a list with no matches lets go of, such as the project picked on the left. */
  clears?: Record<string, undefined>
  /** What the route read for the list. Saving or deleting a view reads the route again, and the views with it. */
  fresh: unknown
  /** Views kept somewhere of their own, such as a rack's, under names that may not be the address's. */
  views?: {
    screen: string
    /** What a view keeps of the address. */
    save: (search: Record<string, unknown>) => SavedViewValues
    /** A kept view as the address has it. */
    read: (values: Record<string, unknown>) => Record<string, unknown>
  }
  describeError: (error: unknown) => string
}) {
  const setListSearch = useListSearchNavigate()
  const [open, setOpen] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const screen = own?.screen ?? savedViewScreen(LIST_VIEW_KIND, list)
  const keepsViews = Boolean(own) || isListViewName(list)
  const views = useLoad(async () => (keepsViews ? loadSavedViews(screen) : []), describeError, { keys: [screen, fresh], remember: `content-views-${screen}` })
  const save = (given: Record<string, unknown>): SavedViewValues => (own ? own.save(given) : isListViewName(list) ? keptListView(list, given) : {})
  const read = (given: Record<string, unknown>) => (own ? own.read(given) : save(given))
  const values = save(search)
  const none = { ...Object.fromEntries(filters.map((filter) => [filter.key, undefined])), page: undefined }
  const count = filters.filter((filter) => search[filter.key] !== undefined).length

  const wordsOf = (filter: ListFilter, value: unknown) => filter.options.find(([option]) => option === value)?.[1]
  const here: SavedViewsScreen = {
    screen,
    kept: (given) => save(read(given)),
    describe: (stored) => {
      const given = read(stored)
      return [
        given.q ? `"${given.q}"` : "",
        ...filters.map((filter) => (given[filter.key] === undefined ? "" : (wordsOf(filter, given[filter.key]) ?? `${filter.label} no longer here`))),
      ]
        .filter(Boolean)
        .join(" · ")
    },
    describeError: viewError(describeError),
  }

  const openView = (view: SavedView) => {
    const next = read(view.filters)
    const gone = filters.filter((filter) => next[filter.key] !== undefined && !wordsOf(filter, next[filter.key]))
    for (const filter of gone) delete next[filter.key]
    if (gone.length) showErrorToast(`"${view.name}" opened without its ${gone.map((filter) => filter.label.toLowerCase()).join(" and ")}, which is gone.`)
    // A view says all it keeps, so what it has nothing for is let go: Accounts' network is a tab and no filter.
    const blank = own || !isListViewName(list) ? {} : Object.fromEntries(LIST_VIEW_KEYS[list].map((key) => [key, undefined]))
    setListSearch({ ...blank, ...none, q: undefined, ...next })
  }

  return {
    /** How many are set. The words searched aren't one of them. */
    count,
    /** Takes the words and every filter away. */
    clearAll: () => setListSearch({ ...none, ...clears, q: undefined }),
    filter: (
      <FilterPopover
        count={count}
        open={open}
        onOpenChange={setOpen}
        onClear={() => setListSearch(none)}
        contentClassName="w-72"
        save={
          keepsViews ? (
            <Button
              type="button"
              onClick={() => {
                if (!Object.keys(values).length) {
                  showErrorToast(SAVED_VIEW_ERRORS.needsFilters)
                  return
                }
                setOpen(false)
                setSaving(true)
              }}
            >
              Save as view
            </Button>
          ) : null
        }
      >
        {filters.map((filter) => (
          <FilterPick
            key={filter.key}
            id={`${list}-${filter.key}`}
            label={filter.label}
            value={search[filter.key] === undefined ? undefined : String(search[filter.key])}
            any={filter.any}
            options={filter.options}
            onChange={(value) => setListSearch({ ...filter.also, [filter.key]: value, page: undefined })}
          />
        ))}
      </FilterPopover>
    ),
    view: keepsViews ? (
      <>
        <SavedViewsControls
          here={here}
          views={views.data ?? []}
          filters={values}
          onOpen={openView}
          onClose={() => setListSearch({ ...none, q: undefined })}
          saveButton={false}
          buttonVariant="ghost"
        />
        <SaveViewDialog
          open={saving}
          here={here}
          filters={values}
          onClose={() => setSaving(false)}
        />
      </>
    ) : null,
  }
}

/** The choices of a filter by folder or label: the ones with none, then each. */
export const groupOptions = (none: string, label: string, list: readonly { id: string; name: string }[]): [string, string][] => [
  [none, label],
  ...list.map((one): [string, string] => [one.id, one.name]),
]
