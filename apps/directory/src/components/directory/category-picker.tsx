import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors } from "@dnd-kit/core"
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { GripVerticalIcon, PlusIcon, XIcon } from "lucide-react"

import { ChoiceDropdown } from "@/components/shared/property-rows"
import { Button } from "@/components/ui/button"
import { DisabledReason } from "@/components/ui/disabled-reason"
import { FieldLabel } from "@/components/ui/field-label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { Category } from "@/lib/api/directory/categories"
import {
  DIRECTORY_CATEGORY_SOURCES,
  DIRECTORY_CATEGORY_SOURCE_HINTS,
  DIRECTORY_CATEGORY_SOURCE_LABELS,
  MAX_DIRECTORY_CATEGORY_CARDS,
  type DirectoryCategorySource,
} from "@/lib/directory/category-cards"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * Which categories a row of cards shows: the top-level ones, or a hand-picked
 * set in a chosen order.
 *
 * One picker, used in both places a row can go — a home page row's window and
 * the browse page's settings card — because the choice is the same choice. Two
 * copies would drift, and an admin would find the same question answered two
 * slightly different ways.
 *
 * The chosen ones are a list dragged by its grips rather than a multi-select,
 * because the order is part of the answer and no multi-select can express it.
 * From the keyboard, Space on a grip picks its card up, the arrows move it and
 * Space puts it down.
 */
export function CategoryPicker({
  idPrefix,
  categories,
  source,
  pickedIds,
  disabled = false,
  onSourceChange,
  onPickedChange,
}: {
  /** Keeps the labels' `htmlFor` unique when two pickers share a screen. */
  idPrefix: string
  categories: Pick<Category, "id" | "name">[]
  source: DirectoryCategorySource
  pickedIds: string[]
  disabled?: boolean
  onSourceChange: (source: DirectoryCategorySource) => void
  onPickedChange: (ids: string[]) => void
}) {
  const names = new Map(categories.map((category) => [category.id, category.name]))
  const picked = pickedIds.filter((id) => names.has(id))
  const available = categories.filter((category) => !pickedIds.includes(category.id))
  const full = picked.length >= MAX_DIRECTORY_CATEGORY_CARDS
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <FieldLabel
          htmlFor={`${idPrefix}-source`}
          hint={DIRECTORY_CATEGORY_SOURCE_HINTS[source]}
        >
          Which categories
        </FieldLabel>
        <Select
          value={source}
          disabled={disabled}
          onValueChange={(value) =>
            onSourceChange(value as DirectoryCategorySource)
          }
        >
          <SelectTrigger
            id={`${idPrefix}-source`}
            className="w-full"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DIRECTORY_CATEGORY_SOURCES.map((value) => (
              <SelectItem key={value} value={value}>
                {DIRECTORY_CATEGORY_SOURCE_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {source === "picked" ? (
        <div className="grid gap-2">
          <FieldLabel
            htmlFor={`${idPrefix}-add`}
            hint="A category with nothing published under it is left off the page, however it was chosen."
          >
            Chosen categories
          </FieldLabel>

          {picked.length ? (
            <DndContext
              id={`${idPrefix}-cards`}
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={({ active, over }) => {
                const from = picked.indexOf(String(active.id))
                const to = over ? picked.indexOf(String(over.id)) : -1
                if (from >= 0 && to >= 0 && from !== to) onPickedChange(arrayMove(picked, from, to))
              }}
            >
              <SortableContext items={picked} strategy={verticalListSortingStrategy}>
                <ul className="grid gap-1.5">
                  {picked.map((id) => (
                    <PickedCard
                      key={id}
                      id={id}
                      name={names.get(id) ?? ""}
                      disabled={disabled}
                      onRemove={() => onPickedChange(picked.filter((entry) => entry !== id))}
                    />
                  ))}
                </ul>
              </SortableContext>
            </DndContext>
          ) : (
            <p className="text-sm text-muted-foreground">None chosen yet. Add the first one below.</p>
          )}

          <DisabledReason
            disabled={full}
            reason={`A row shows at most ${MAX_DIRECTORY_CATEGORY_CARDS} cards. Remove one before adding another.`}
          >
            <ChoiceDropdown
              label="Categories to add"
              searchLabel="Find a category"
              noMatch="No category by that name."
              empty="Every category is added."
              options={available.map((category) => ({ value: category.id, label: category.name }))}
              selected=""
              busy={disabled || full}
              onPick={(id) => onPickedChange([...picked, id])}
            >
              {() => (
                <Button id={`${idPrefix}-add`} type="button" variant="outline" className="justify-self-start" disabled={disabled || full}>
                  <PlusIcon className="size-4" />
                  Add a category
                </Button>
              )}
            </ChoiceDropdown>
          </DisabledReason>
        </div>
      ) : null}
    </div>
  )
}

/** One chosen card, dragged by its grip. */
function PickedCard({ id, name, disabled, onRemove }: { id: string; name: string; disabled: boolean; onRemove: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id, disabled })
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("flex min-h-9 items-center gap-1 rounded-md border bg-background px-1", isDragging && "relative z-10 shadow-sm")}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        aria-label={`Move ${name}`}
        className={cn("grid size-7 shrink-0 cursor-grab touch-none place-items-center rounded-md text-muted-foreground active:cursor-grabbing", focusRing)}
        {...attributes}
        {...listeners}
      >
        <GripVerticalIcon className="size-4" />
      </button>
      <span className="min-w-0 flex-1 truncate text-sm">{name}</span>
      <Button type="button" variant="ghost" size="icon-sm" disabled={disabled} aria-label={`Remove ${name}`} onClick={onRemove}>
        <XIcon className="size-4" />
      </Button>
    </li>
  )
}
