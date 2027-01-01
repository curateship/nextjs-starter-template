import * as React from "react"
import { closestCenter, DndContext, type DragEndEvent } from "@dnd-kit/core"
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { GripVerticalIcon, Loader2Icon, PlusIcon, ShapesIcon, Trash2Icon } from "lucide-react"

import { DRAG_HANDLE_CLASS, reorderByDrag, useNavSensors, useSortableRow } from "@/components/settings/nav-editor-shared"
import { DropdownView, QuestionView } from "@/components/shared/dropdown-view"
import { MenuViewRow } from "@/components/shared/notes/menu-views"
import { TYPE_ICON_COMPONENT } from "@/components/travel/type-icon"
import { typesChanged } from "@/components/travel/use-types-round"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ErrorRow } from "@/components/ui/error-row"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import {
  addActivityType,
  countActivityTypeUse,
  getActivityTypes,
  orderActivityTypes,
  removeActivityType,
  saveActivityType,
} from "@/lib/api/travel/types"
import { useEscaped } from "@/lib/hooks/use-escaped"
import { useLoad } from "@/lib/hooks/use-load"
import {
  MAX_TYPES,
  nextTypeColor,
  TYPE_COLORS,
  TYPE_COLOR_BAR,
  TYPE_COLOR_LABEL,
  TYPE_COLOR_TEXT,
  TYPE_ICONS,
  TYPE_ICON_LABEL,
  type ActivityType,
  type TypeColor,
  type TypeIcon,
} from "@/lib/travel/activity-types"
import { getTravelErrorMessage, TRAVEL_ERRORS } from "@/lib/travel/errors"
import { focusRing } from "@/lib/layout/focus-ring"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** Wait this long after the last letter before a name saves (UI standard, "Settings"). */
const TYPING_SAVE_MS = 700

/**
 * Activity types in the Trips dashboards' left ⋮ (Tyler, 1 Jan 2027: "move
 * this to trips 3 dot dropdown"; 2 Nov 2026: each person edits their own).
 * The row says how many there are and opens the list in the ⋮'s own box.
 *
 * Every change saves itself: a name 700ms after the last letter or when the
 * field is left, an icon, colour or order the moment it's picked. Only
 * removing a type asks first, and with something using it, which type its
 * activities move to: Other unless another is picked (Travel features 9, part
 * 146). Other itself can't be removed, so it has no bin. The handle drags a
 * row, and with it focused Space and the arrow keys move one too (Travel trips
 * 4, part 14).
 */
export function ActivityTypesRow() {
  const read = useLoad(getActivityTypes, getTravelErrorMessage, { remember: "trips-activity-types" })
  return (
    <MenuViewRow
      id="activity-types"
      icon={<ShapesIcon />}
      label="Activity types"
      value={read.data?.length}
      view={(leave) => <ActivityTypesView read={read} onLeave={leave} />}
    />
  )
}

function ActivityTypesView({
  read,
  onLeave,
}: {
  read: ReturnType<typeof useLoad<ActivityType[]>>
  onLeave: () => void
}) {
  const { data: types, error, retry, setData } = read
  // The list as it is now, for a save that ends after another change.
  const latest = React.useRef<ActivityType[]>([])
  React.useLayoutEffect(() => {
    latest.current = types ?? []
  }, [types])
  const setTypes = (next: ActivityType[]) => {
    latest.current = next
    setData(next)
  }
  const [removing, setRemoving] = React.useState<{ type: ActivityType; uses: string | null; moveTo: string } | null>(null)
  const [busy, setBusy] = React.useState(false)
  // The type Add type just made, until its row has taken the cursor.
  const [madeId, setMadeId] = React.useState<string | null>(null)
  const sensors = useNavSensors()

  /** Shows the change at once and saves it. A refusal puts the list back, says why and answers false. */
  async function saveWith(next: ActivityType[], work: () => Promise<unknown>) {
    const before = latest.current
    setTypes(next)
    try {
      await work()
      typesChanged()
      return true
    } catch (reason) {
      setTypes(before)
      showErrorToast(getTravelErrorMessage(reason))
      return false
    }
  }

  const change = (type: ActivityType, patch: Partial<Pick<ActivityType, "name" | "icon" | "color">>) =>
    saveWith(
      latest.current.map((item) => (item.id === type.id ? { ...item, ...patch } : item)),
      () => saveActivityType({ typeId: type.id, ...patch })
    )

  const ids = (types ?? []).map((type) => type.id)
  const drop = (event: DragEndEvent) => {
    const next = reorderByDrag(latest.current, ids, event)
    if (next) void saveWith(next, () => orderActivityTypes(next.map((type) => type.id)))
  }

  async function add() {
    setBusy(true)
    try {
      const made = await addActivityType({ name: "New type", icon: "star", color: nextTypeColor(latest.current) })
      setTypes([...latest.current, made])
      setMadeId(made.id)
      typesChanged()
    } catch (reason) {
      showErrorToast(getTravelErrorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  async function askRemove(type: ActivityType) {
    try {
      const { activities, places } = await countActivityTypeUse(type.id)
      const uses = [
        activities ? `${activities} ${activities === 1 ? "activity" : "activities"}` : null,
        places ? `${places} saved ${places === 1 ? "place" : "places"}` : null,
      ].filter(Boolean)
      const other = latest.current.find((item) => item.builtin === "other")
      setRemoving({ type, uses: uses.join(" and ") || null, moveTo: other?.id ?? "" })
    } catch (reason) {
      showErrorToast(getTravelErrorMessage(reason))
    }
  }

  async function remove(type: ActivityType, moveTo: string) {
    setRemoving(null)
    const removed = await saveWith(
      latest.current.filter((item) => item.id !== type.id),
      () => removeActivityType(type.id, moveTo)
    )
    // Refused because a type went on another device, so the list shows the ones there are.
    if (!removed) retry()
  }

  if (removing) {
    return (
      <QuestionView
        title={`Remove ${removing.type.name}?`}
        description={removing.uses ? "Its activities stay on your trips and take another type." : "No activity uses it."}
        confirmLabel="Remove type"
        onLeave={() => setRemoving(null)}
        onConfirm={() => void remove(removing.type, removing.moveTo)}
      >
        {removing.uses ? (
          <div className="grid gap-2">
            <Label htmlFor="remove-type-move-to" className="leading-snug">Move its {removing.uses} to</Label>
            <Select value={removing.moveTo} onValueChange={(moveTo) => setRemoving({ ...removing, moveTo })}>
              <SelectTrigger id="remove-type-move-to" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(types ?? [])
                  .filter((type) => type.id !== removing.type.id)
                  .map((type) => (
                    <SelectItem key={type.id} value={type.id}>
                      <span className="flex items-center gap-2">
                        <IconOf icon={type.icon} color={type.color} />
                        {type.name}
                      </span>
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
      </QuestionView>
    )
  }

  return (
    <DropdownView
      title="Activity types"
      tip="The kinds of activity on your trips, each with its own icon and colour on the cards. Removing one asks where its activities go. Other always stays."
      onLeave={() => {
        // Escape puts back a row being moved from the keyboard, and nothing more.
        if (document.activeElement?.matches('[aria-roledescription="sortable"][aria-pressed="true"]')) return
        onLeave()
      }}
      footer={
        types ? (
          // At 30 it stays clickable and the click says why (Travel polish 4, part 15), never grey with no reason.
          <Button
            type="button"
            size="sm"
            disabled={busy}
            onClick={() => (types.length >= MAX_TYPES ? showErrorToast(TRAVEL_ERRORS.tooManyTypes) : void add())}
          >
            {busy ? <Loader2Icon className="size-4 animate-spin" /> : <PlusIcon className="size-4" />}
            Add type
          </Button>
        ) : undefined
      }
    >
      {types ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={drop}>
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
              {types.map((type) => (
                <TypeRow
                  key={type.id}
                  type={type}
                  justMade={type.id === madeId}
                  onShown={() => setMadeId(null)}
                  onChange={(patch) => change(type, patch)}
                  onRemove={() => void askRemove(type)}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      ) : error ? (
        <ErrorRow message={error} onRetry={retry} />
      ) : (
        <LoadingRow label="Loading activity types…" />
      )}
    </DropdownView>
  )
}

function TypeRow({
  type,
  justMade,
  onShown,
  onChange,
  onRemove,
}: {
  type: ActivityType
  /** Comes into view with its name selected, ready to type over (Travel polish 3, part 27). */
  justMade: boolean
  /** It has, so coming back to the list doesn't take the cursor again. */
  onShown: () => void
  onChange: (patch: Partial<Pick<ActivityType, "name" | "icon" | "color">>) => Promise<boolean>
  onRemove: () => void
}) {
  const [name, setName] = React.useState(type.name)
  const timer = React.useRef<number | null>(null)
  const box = React.useRef<HTMLInputElement>(null)
  // The list shuts on Escape before the box hears the key.
  const escaped = useEscaped()
  const { attributes, listeners, setNodeRef, style, isDragging } = useSortableRow(type.id)

  React.useEffect(() => {
    if (!justMade) return
    box.current?.scrollIntoView({ block: "nearest" })
    box.current?.focus()
    box.current?.select()
    onShown()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [justMade])

  // Words still waiting to save are saved after the list shuts, unless Escape shut it or the box is blank.
  const typed = React.useRef(name)
  React.useEffect(() => {
    typed.current = name
  }, [name])
  React.useEffect(
    () => () => {
      if (timer.current !== null && (escaped.current || !typed.current.trim())) window.clearTimeout(timer.current)
    },
    [escaped]
  )

  async function commit(next: string) {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
    if (!next.trim()) {
      showErrorToast("Give the type a name.")
      return
    }
    const saved = type.name
    if (next.trim() === saved || (await onChange({ name: next.trim() }))) return
    // Refused: the saved name comes back once the box is left, never under the cursor.
    if (document.activeElement !== box.current) setName((was) => (was === next ? saved : was))
  }

  function leave() {
    if (name.trim() && !escaped.current) {
      void commit(name)
      return
    }
    // Left blank, or with Escape, the box goes back to the saved name (Travel polish 3, part 28).
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
    setName(type.name)
  }

  return (
    <li ref={setNodeRef} style={style} className={cn("flex items-center gap-1", isDragging && "relative z-10 rounded-lg bg-muted")}>
      <button type="button" className={cn(DRAG_HANDLE_CLASS, "w-6 shrink-0", focusRing)} {...attributes} {...listeners} aria-label={`Move ${type.name}`}>
        <GripVerticalIcon className="size-4" />
      </button>
      <TypeLook type={type} onChange={onChange} />
      <Input
        ref={box}
        id={`type-${type.id}-name`}
        aria-label="Type name"
        className="mx-1 h-8 min-w-0 flex-1"
        value={name}
        maxLength={40}
        aria-invalid={!name.trim() || undefined}
        onChange={(event) => {
          const next = event.target.value
          setName(next)
          if (timer.current !== null) window.clearTimeout(timer.current)
          timer.current = window.setTimeout(() => void commit(next), TYPING_SAVE_MS)
        }}
        onBlur={leave}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault()
            void commit(name)
          }
        }}
      />
      {type.builtin === "other" ? null : (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${type.name}`} onClick={onRemove}>
              <Trash2Icon className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Remove</TooltipContent>
        </Tooltip>
      )}
    </li>
  )
}

/** A type's icon and colour behind one button (Travel trips 4, part 12). It stays open, so both can be picked in one go. */
function TypeLook({ type, onChange }: { type: ActivityType; onChange: (patch: { icon?: TypeIcon; color?: TypeColor }) => void }) {
  const tile = "flex size-8 items-center justify-center rounded-md hover:bg-accent aria-pressed:bg-muted aria-pressed:ring-1 aria-pressed:ring-foreground/40"
  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button type="button" variant="outline" size="icon-sm" aria-label={`Icon and colour of ${type.name}`}>
              <IconOf icon={type.icon} color={type.color} />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>Icon and colour</TooltipContent>
      </Tooltip>
      <PopoverContent align="start" aria-label={`Icon and colour of ${type.name}`} className="grid w-max gap-3 p-3">
        <div role="group" aria-label="Icon" className="grid grid-cols-6 gap-1">
          {TYPE_ICONS.map((icon) => (
            <button
              key={icon}
              type="button"
              aria-label={TYPE_ICON_LABEL[icon]}
              aria-pressed={icon === type.icon}
              className={cn(tile, focusRing)}
              onClick={() => (icon === type.icon ? undefined : onChange({ icon }))}
            >
              <IconOf icon={icon} color={type.color} />
            </button>
          ))}
        </div>
        <div role="group" aria-label="Colour" className="grid grid-cols-6 gap-1 border-t pt-3">
          {TYPE_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={TYPE_COLOR_LABEL[color]}
              aria-pressed={color === type.color}
              className={cn(tile, focusRing)}
              onClick={() => (color === type.color ? undefined : onChange({ color }))}
            >
              <span aria-hidden className={cn("size-4 rounded-full", TYPE_COLOR_BAR[color])} />
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}

function IconOf({ icon, color }: { icon: TypeIcon; color: TypeColor }) {
  const Icon = TYPE_ICON_COMPONENT[icon]
  return <Icon aria-hidden className={cn("size-4", TYPE_COLOR_TEXT[color])} />
}
