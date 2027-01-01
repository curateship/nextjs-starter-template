import * as React from "react"
import { CheckIcon, ListFilterIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { SectionLabel } from "@/components/video-assets/filter-menu-rows"
import { CollectionRows } from "@/components/video-editor/studio-media-collection-rows"
import type { MediaCollectionSummary } from "@/lib/api/video/media"
import { describeMediaPick, MEDIA_TYPE_LABELS, THIS_VIDEO } from "@/lib/video/media-pick"
import { MEDIA_ORDER_LABELS, MEDIA_ORDERS } from "@/lib/video/media-layout"
import type { MediaOrder } from "@/lib/api/video/media"
import { MEDIA_TYPES, type MediaFilterValue, type MediaType } from "@/lib/video/media-saved-views"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { SetDot } from "@/components/video-assets/set-dot"
import { cn } from "@/lib/utils"

/**
 * The Media panel's filter icon, in its header, and the one menu it opens (Tyler, 5 Dec 2026: "it
 * should all be in a multi-select "All media" dropdown. I can select by
 * collection in the bottom of the dropdown and at the footer of the dropdown
 * add a "Add collection""). Types tick any number, none being every type; one
 * Show row is picked: This video, All files, Uncollected or a
 * collection. A guest has no collections, so only the first two. The search
 * box is at its top since 20 Dec 2026, when the header lost its magnifier.
 *
 * It was a grey dropdown reading "This video" until 24 Dec 2026 (Tyler:
 * "Replace this dropdown with a filter icon instead"). The same words are its
 * tooltip, and it has a dot while it shows anything but This video, which is
 * what a video opens on.
 */
export function MediaPicker({
  value,
  onChange,
  search,
  onSearchChange,
  collections,
  counts,
  guest,
  onRename,
  onDelete,
  onNew,
  order,
  onOrderChange,
}: {
  value: MediaFilterValue
  onChange: (value: MediaFilterValue) => void
  /** Words a file's name must hold, typed at the top of the menu. */
  search: string
  onSearchChange: (search: string) => void
  /** Newest first or Filmed, the list's order (Polish/14 Part 28). */
  order: MediaOrder
  onOrderChange: (order: MediaOrder) => void
  collections: MediaCollectionSummary[]
  /** What each Show row would show, by row id; absent until known. */
  counts: Record<string, number> | undefined
  guest: boolean
  onRename: (collection: MediaCollectionSummary) => void
  onDelete: (collection: MediaCollectionSummary) => void
  onNew: () => void
}) {
  const [open, setOpen] = React.useState(false)
  // The words searched for are named too, so a short list says why.
  const label = describeMediaPick(value, collections) + (search.trim() ? ` · “${search.trim()}”` : "")

  const filtered = value.collection !== THIS_VIDEO || value.types.length > 0 || search.trim() !== ""

  function toggleType(type: MediaType, on: boolean) {
    const next = new Set(value.types)
    if (on) next.add(type)
    else next.delete(type)
    // Every type ticked shows the same as none.
    const types = MEDIA_TYPES.filter((each) => next.has(each))
    onChange({ ...value, types: types.length === MEDIA_TYPES.length ? [] : types })
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Showing ${label}`}
              className={cn("relative shrink-0", open && "bg-accent")}
            >
              <ListFilterIcon />
              {filtered ? <SetDot /> : null}
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>Showing {label}</TooltipContent>
      </Tooltip>
      {/* studio-root brings the editor's accent into the portal. */}
      <PopoverContent
        align="start"
        className="studio-root flex max-h-(--radix-popover-content-available-height) w-56 flex-col gap-0 p-0"
      >
        <div className="flex-none border-b p-2">
          <Input
            type="search"
            value={search}
            placeholder="Search media"
            aria-label="Search media"
            onChange={(event) => onSearchChange(event.target.value)}
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto pb-1">
          <SectionLabel>Type</SectionLabel>
          <div className="grid px-2">
            {MEDIA_TYPES.map((type) => (
              <label
                key={type}
                className="flex h-8 cursor-pointer items-center gap-2.5 rounded-md px-3 text-sm hover:bg-accent"
              >
                <Checkbox
                  checked={value.types.includes(type)}
                  onCheckedChange={(checked) => toggleType(type, checked === true)}
                />
                {MEDIA_TYPE_LABELS[type]}
              </label>
            ))}
          </div>
          <div className="mx-4 mt-1 border-t" />
          <SectionLabel>Order</SectionLabel>
          <div className="grid px-2" role="radiogroup" aria-label="Order">
            {MEDIA_ORDERS.map((each) => (
              <button
                key={each}
                type="button"
                role="radio"
                aria-checked={order === each}
                onClick={() => onOrderChange(each)}
                className="flex h-8 items-center justify-between gap-2.5 rounded-md px-3 text-left text-sm hover:bg-accent"
              >
                {MEDIA_ORDER_LABELS[each]}
                {order === each ? <CheckIcon className="size-4 text-(--acc)" /> : null}
              </button>
            ))}
          </div>
          <div className="mx-4 mt-1 border-t" />
          <SectionLabel>Show</SectionLabel>
          <CollectionRows
            baseRows={[
              { id: THIS_VIDEO, label: "This video" },
              { id: "all", label: "All files" },
              ...(collections.length ? [{ id: "uncollected", label: "Uncollected" }] : []),
            ]}
            collections={collections}
            counts={counts}
            picked={value.collection}
            onPick={(collection) => onChange({ ...value, collection })}
            onRename={onRename}
            onDelete={onDelete}
          />
        </div>
        {guest ? null : (
          <div className="flex-none border-t px-2 py-1">
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                onNew()
              }}
              className="flex h-8 w-full items-center rounded-md px-3 text-left text-sm text-(--acc) hover:bg-accent"
            >
              + Add collection
            </button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
