import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { CheckIcon, PencilIcon, Trash2Icon } from "lucide-react"

import { TraderFilterFields } from "@/components/copy-trade/trader-filter-fields"
import { FormDropdown, QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { deleteView, updateView } from "@/lib/api/saved-views"
import { getCopyTradeErrorMessage } from "@/lib/api/trade/copy-trade"
import { describeTraderFilters, keptTraderFilters, readTraderFilters } from "@/lib/copy-trade/filters"
import type { TraderRules } from "@/lib/copy-trade/rules"
import type { TraderScan } from "@/lib/copy-trade/scans"
import type { TraderFolder } from "@/lib/copy-trade/trader"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { dropdownRow } from "@/lib/layout/dropdown-look"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { SAVED_VIEW_LIMITS, type SavedView, type SavedViewValues } from "@/lib/saved-views"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/**
 * The saved views at the top of the Traders table's Filter (Tyler, 1 Jan 2027,
 * picking "Saved views open from Filter"). Each is also a scan in the Trader
 * scanner block on the left. A click opens it, the pencil changes its name and
 * filters, and the bin deletes it.
 */
export function TraderViews({
  views,
  openId,
  rules,
  folders,
  onOpen,
}: {
  views: readonly TraderScan[]
  /** The one whose filters are showing. */
  openId: string | null
  rules: TraderRules
  folders: readonly TraderFolder[]
  onOpen: (view: SavedView) => void
}) {
  const router = useRouter()
  const [editing, setEditing] = React.useState<SavedView | null>(null)
  const [deleting, setDeleting] = React.useState<SavedView | null>(null)
  const [run, busy] = useAsyncAction(getCopyTradeErrorMessage)
  const settle = async (work: () => Promise<unknown>, done: () => void) => {
    const ok = await run(work)
    if (!ok) return
    done()
    await router.invalidate()
  }
  return (
    <>
      {views.length ? (
        <section aria-label="Saved views" className="-mx-3 -mt-3 border-b p-1.5">
          <ul>
            {views.map((view) => (
              <li key={view.id} className="group/view flex items-center">
                <button
                  type="button"
                  aria-current={view.id === openId ? "true" : undefined}
                  className={cn(dropdownRow, focusRingInset, "min-w-0 flex-1 gap-2")}
                  onClick={() => onOpen(view)}
                >
                  <span className="truncate">{view.name}</span>
                  <span className="min-w-0 flex-1 truncate text-right text-muted-foreground">
                    {describeTraderFilters(
                      view.filters,
                      rules,
                      typeof view.filters.folder === "string" ? view.names[view.filters.folder] : undefined
                    )}
                  </span>
                  {view.id === openId ? <CheckIcon aria-hidden className="size-4 shrink-0" /> : null}
                </button>
                <span className="hidden shrink-0 group-focus-within/view:flex group-hover/view:flex [@media(hover:none)]:flex">
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Edit ${view.name}`} onClick={() => setEditing(view)}>
                    <PencilIcon className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Delete ${view.name}`}
                    className="hover:text-destructive"
                    onClick={() => setDeleting(view)}
                  >
                    <Trash2Icon className="size-4" />
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {editing ? (
        <EditTraderView
          key={editing.id}
          view={editing}
          rules={rules}
          folders={folders}
          busy={busy}
          onClose={() => setEditing(null)}
          onSave={(name, filters) =>
            void settle(
              () => updateView({ viewId: editing.id, name, filters }),
              () => setEditing(null)
            )
          }
        />
      ) : null}
      <QuestionDropdown
        open={deleting !== null}
        onOpenChange={() => setDeleting(null)}
        title={`Delete ${deleting?.name ?? ""}?`}
        description="It leaves Filter and the Trader scanner. The traders in it stay."
        confirmLabel="Delete view"
        destructive
        loading={busy}
        onConfirm={() => {
          if (!deleting) return
          void settle(
            () => deleteView(deleting.id),
            () => setDeleting(null)
          )
        }}
      />
    </>
  )
}

function EditTraderView({
  view,
  rules,
  folders,
  busy,
  onSave,
  onClose,
}: {
  view: SavedView
  rules: TraderRules
  folders: readonly TraderFolder[]
  busy: boolean
  onSave: (name: string, filters: SavedViewValues) => void
  onClose: () => void
}) {
  const id = React.useId()
  const [name, setName] = React.useState(view.name)
  const [filters, setFilters] = React.useState(() => readTraderFilters(view.filters))
  const kept = keptTraderFilters(filters)
  const dirty = name.trim() !== view.name || JSON.stringify(kept) !== JSON.stringify(keptTraderFilters(view.filters))
  return (
    <FormDropdown
      open
      title="Edit view"
      dirty={dirty}
      busy={busy}
      submitLabel="Save changes"
      onClose={onClose}
      onSubmit={() => {
        if (!name.trim()) return showErrorToast("Give the view a name.")
        if (Object.keys(kept).length === 0) return showErrorToast("Pick a tab or a filter, so the view shows something.")
        onSave(name.trim(), kept)
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-name`}>Name</Label>
        <Input
          id={`${id}-name`}
          className="h-8"
          value={name}
          maxLength={SAVED_VIEW_LIMITS.name}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <TraderFilterFields
        withList
        filters={filters}
        folders={folders}
        rules={rules}
        onChange={(change) => setFilters((was) => readTraderFilters({ ...was, ...change }))}
      />
    </FormDropdown>
  )
}
