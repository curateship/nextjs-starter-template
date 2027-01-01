import type * as React from "react"
import { FolderPlusIcon, SettingsIcon, Trash2Icon } from "lucide-react"
import { ContextMenu as ContextMenuPrimitive } from "radix-ui"

import { ChoiceRow } from "@/components/video-assets/filter-menu-rows"
import {
  CONTEXT_MENU_CONTENT_CLASS,
  CONTEXT_MENU_DESTRUCTIVE_ITEM_CLASS,
  CONTEXT_MENU_ITEM_CLASS,
} from "@/components/shared/editor-media-context-menu"
import type { MediaCollectionSummary } from "@/lib/api/video/media"

/**
 * A media library's collections as a list to pick from: the rows above them
 * (All files and Uncollected in the video editor, This carousel in the
 * carousel editor), one row per collection with its count, Rename and Delete
 * on a collection's right-click (`use-collection-actions.tsx` holds their
 * windows), and New collection last when `onNew` is given. The video editor's
 * Media panel shows it in its one dropdown, which has Add collection in a
 * footer of its own; the carousel editor's Image panel in its filter menu
 * (`workspace/docs/media-panel.md`).
 */
export function CollectionRows({
  baseRows,
  collections,
  counts,
  picked,
  onPick,
  onRename,
  onDelete,
  onNew,
}: {
  baseRows: { id: string; label: string }[]
  collections: MediaCollectionSummary[]
  /** What each row would show, by row id; absent until known. */
  counts: Record<string, number> | undefined
  /** The row showing. */
  picked: string
  onPick: (id: string) => void
  onRename: (collection: MediaCollectionSummary) => void
  onDelete: (collection: MediaCollectionSummary) => void
  /** Draws "+ New collection" under the rows. */
  onNew?: () => void
}) {
  return (
    <div className="grid px-2">
      {baseRows.map((row) => (
        <ChoiceRow
          key={row.id}
          label={row.label}
          count={counts?.[row.id]}
          on={picked === row.id}
          onSelect={() => onPick(row.id)}
        />
      ))}
      {collections.map((collection) => (
        <RowMenu
          key={collection.id}
          onRename={() => onRename(collection)}
          onDelete={() => onDelete(collection)}
        >
          <div>
            <ChoiceRow
              label={collection.name}
              count={counts ? (counts[collection.id] ?? 0) : undefined}
              on={picked === collection.id}
              onSelect={() => onPick(collection.id)}
            />
          </div>
        </RowMenu>
      ))}
      {onNew ? (
        <button
          type="button"
          onClick={onNew}
          className="flex h-8 items-center gap-2 rounded-md px-3 text-left text-sm text-(--acc) hover:bg-accent"
        >
          <FolderPlusIcon className="size-4 shrink-0" aria-hidden />
          New collection
        </button>
      ) : null}
    </div>
  )
}

/** Right-click on a row, a collection's or a saved view's: Rename and Delete. */
export function RowMenu({
  children,
  onRename,
  onDelete,
}: {
  children: React.ReactElement
  onRename: () => void
  onDelete: () => void
}) {
  return (
    <ContextMenuPrimitive.Root>
      <ContextMenuPrimitive.Trigger asChild>{children}</ContextMenuPrimitive.Trigger>
      <ContextMenuPrimitive.Portal>
        <ContextMenuPrimitive.Content className={CONTEXT_MENU_CONTENT_CLASS}>
          <ContextMenuPrimitive.Item className={CONTEXT_MENU_ITEM_CLASS} onSelect={onRename}>
            <SettingsIcon />
            Rename
          </ContextMenuPrimitive.Item>
          <ContextMenuPrimitive.Item className={CONTEXT_MENU_DESTRUCTIVE_ITEM_CLASS} onSelect={onDelete}>
            <Trash2Icon />
            Delete
          </ContextMenuPrimitive.Item>
        </ContextMenuPrimitive.Content>
      </ContextMenuPrimitive.Portal>
    </ContextMenuPrimitive.Root>
  )
}
