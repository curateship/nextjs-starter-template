import * as React from "react"
import { ArrowDownIcon, ArrowUpIcon, Loader2Icon, PlusIcon, Trash2Icon } from "lucide-react"

import { useReportedSaveStatus } from "@/components/settings/use-reported-save-status"
import { TYPE_ICON_COMPONENT } from "@/components/travel/type-icon"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { DisabledReason } from "@/components/ui/disabled-reason"
import { Input } from "@/components/ui/input"
import { ErrorRow } from "@/components/ui/error-row"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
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
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** Wait this long after the last letter before a name saves (UI standard, "Settings"). */
const TYPING_SAVE_MS = 700

// Held for the page's life, so moving between Settings tabs never shows a load (UI standard, "Settings").
let heldTypes: ActivityType[] | null = null

/**
 * Settings → App settings → Activity types (task part 19; Tyler, 2 Nov 2026:
 * each person edits their own). Every change saves itself: a name 700ms after
 * the last letter or when the field is left, an icon, colour or order the
 * moment it's picked. Only removing a type asks first, and with something
 * using it, which type its activities move to: Other unless another is picked
 * (Travel features 9, part 146). Other itself can't be removed.
 */
export default function ActivityTypesSettings() {
  const [types, setTypesState] = React.useState<ActivityType[] | null>(heldTypes)
  const setTypes = React.useCallback((next: ActivityType[]) => {
    heldTypes = next
    setTypesState(next)
  }, [])
  const setStatus = useReportedSaveStatus()
  const [removing, setRemoving] = React.useState<{ type: ActivityType; uses: string | null; moveTo: string } | null>(null)
  const [busy, setBusy] = React.useState(false)
  // The type Add type just made, whose row takes the cursor.
  const [madeId, setMadeId] = React.useState<string | null>(null)
  // A failed first read says why, with Try again, rather than loading for good.
  const [failed, setFailed] = React.useState<string | null>(null)
  const [ask, setAsk] = React.useState(0)

  React.useEffect(() => {
    let alive = true
    getActivityTypes()
      .then((loaded) => {
        if (!alive) return
        setFailed(null)
        setTypes(loaded)
      })
      .catch((error: unknown) => {
        if (alive) setFailed(getTravelErrorMessage(error))
      })
    return () => {
      alive = false
    }
  }, [setTypes, ask])

  /** Runs one save, says Saving… then Saved, and on a refusal puts the list back, says why and answers false. */
  const saveWith = React.useCallback(
    async (next: ActivityType[], work: () => Promise<unknown>) => {
      const before = heldTypes ?? []
      setTypes(next)
      setStatus("saving")
      try {
        await work()
        setStatus("saved")
        return true
      } catch (error) {
        setTypes(before)
        setStatus({ blocked: getTravelErrorMessage(error) })
        showErrorToast(getTravelErrorMessage(error))
        return false
      }
    },
    [setStatus, setTypes]
  )

  if (!types && failed) return <ErrorRow message={failed} onRetry={() => {
        setFailed(null)
        setAsk((was) => was + 1)
      }} />
  if (!types) return <LoadingRow label="Loading activity types…" />

  const change = (type: ActivityType, patch: Partial<Pick<ActivityType, "name" | "icon" | "color">>) =>
    saveWith(
      types.map((item) => (item.id === type.id ? { ...item, ...patch } : item)),
      () => saveActivityType({ typeId: type.id, ...patch })
    )

  const move = (index: number, by: -1 | 1) => {
    const next = [...types]
    const [moved] = next.splice(index, 1)
    next.splice(index + by, 0, moved)
    void saveWith(next, () => orderActivityTypes(next.map((type) => type.id)))
  }

  async function add() {
    setBusy(true)
    setStatus("saving")
    try {
      const made = await addActivityType({ name: "New type", icon: "star", color: nextTypeColor(heldTypes ?? []) })
      setTypes([...(heldTypes ?? []), made])
      setMadeId(made.id)
      setStatus("saved")
    } catch (error) {
      setStatus({ blocked: getTravelErrorMessage(error) })
      showErrorToast(getTravelErrorMessage(error))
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
      const other = (heldTypes ?? []).find((item) => item.builtin === "other")
      setRemoving({ type, uses: uses.join(" and ") || null, moveTo: other?.id ?? "" })
    } catch (error) {
      showErrorToast(getTravelErrorMessage(error))
    }
  }

  async function remove(type: ActivityType, moveTo: string) {
    setRemoving(null)
    const removed = await saveWith(
      (heldTypes ?? []).filter((item) => item.id !== type.id),
      () => removeActivityType(type.id, moveTo)
    )
    // Refused because a type went on another device, so the list shows the ones there are.
    if (!removed) setAsk((was) => was + 1)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Activity types</CardTitle>
        <CardDescription>
          The kinds of activity on your trips, each with its own icon and colour on the cards. Removing one asks where
          its activities go. Other always stays.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-2">
        <ul className="grid gap-2">
          {types.map((type, index) => (
            <TypeRow
              key={type.id}
              type={type}
              justMade={type.id === madeId}
              first={index === 0}
              last={index === types.length - 1}
              onChange={(patch) => change(type, patch)}
              onMove={(by) => move(index, by)}
              onRemove={() => void askRemove(type)}
            />
          ))}
        </ul>
        <div>
          {/* At 30 it stays clickable and the click says why (Travel polish 4, part 15), never grey with no reason. */}
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => (types.length >= MAX_TYPES ? showErrorToast(TRAVEL_ERRORS.tooManyTypes) : void add())}
          >
            {busy ? <Loader2Icon className="size-4 animate-spin" /> : <PlusIcon className="size-4" />}
            Add type
          </Button>
        </div>
      </CardContent>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => (open ? undefined : setRemoving(null))}
        title={`Remove ${removing?.type.name ?? "this type"}?`}
        description={removing?.uses ? "Its activities stay on your trips and take another type." : "No activity uses it."}
        confirmLabel="Remove type"
        destructive
        onConfirm={() => (removing ? void remove(removing.type, removing.moveTo) : undefined)}
      >
        {removing?.uses ? (
          <div className="grid gap-2">
            <Label htmlFor="remove-type-move-to">Move its {removing.uses} to</Label>
            <Select value={removing.moveTo} onValueChange={(moveTo) => setRemoving({ ...removing, moveTo })}>
              <SelectTrigger id="remove-type-move-to" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {types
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
      </ConfirmDialog>
    </Card>
  )
}

function TypeRow({
  type,
  justMade,
  first,
  last,
  onChange,
  onMove,
  onRemove,
}: {
  type: ActivityType
  /** Comes into view with its name selected, ready to type over (Travel polish 3, part 27). */
  justMade: boolean
  first: boolean
  last: boolean
  onChange: (patch: Partial<Pick<ActivityType, "name" | "icon" | "color">>) => Promise<boolean>
  onMove: (by: -1 | 1) => void
  onRemove: () => void
}) {
  const [name, setName] = React.useState(type.name)
  const timer = React.useRef<number | null>(null)
  const box = React.useRef<HTMLInputElement>(null)
  const idBase = `type-${type.id}`
  const isOther = type.builtin === "other"

  React.useEffect(() => {
    if (!justMade) return
    box.current?.scrollIntoView({ block: "nearest" })
    box.current?.focus()
    box.current?.select()
  }, [justMade])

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
    if (name.trim()) {
      void commit(name)
      return
    }
    // Left blank, the box goes back to the saved name (Travel polish 3, part 28).
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
    setName(type.name)
  }

  return (
    <li className="flex flex-wrap items-center gap-2">
      <Select value={type.icon} onValueChange={(value) => onChange({ icon: value as TypeIcon })}>
        <SelectTrigger id={`${idBase}-icon`} aria-label={`${type.name} icon`} className="w-16">
          <SelectValue>
            <IconOf icon={type.icon} color={type.color} />
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {TYPE_ICONS.map((icon) => (
            <SelectItem key={icon} value={icon}>
              <span className="flex items-center gap-2">
                <IconOf icon={icon} color={type.color} />
                {TYPE_ICON_LABEL[icon]}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={type.color} onValueChange={(value) => onChange({ color: value as TypeColor })}>
        <SelectTrigger id={`${idBase}-color`} aria-label={`${type.name} colour`} className="w-28">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {TYPE_COLORS.map((color) => (
            <SelectItem key={color} value={color}>
              <span className="flex items-center gap-2">
                <span aria-hidden className={cn("size-3 rounded-full", TYPE_COLOR_BAR[color])} />
                {TYPE_COLOR_LABEL[color]}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input
        ref={box}
        id={`${idBase}-name`}
        aria-label="Type name"
        className="min-w-32 flex-1"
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
      <div className="flex items-center">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button type="button" variant="ghost" size="icon" aria-label={`Move ${type.name} up`} disabled={first} onClick={() => onMove(-1)}>
              <ArrowUpIcon className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Move up</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button type="button" variant="ghost" size="icon" aria-label={`Move ${type.name} down`} disabled={last} onClick={() => onMove(1)}>
              <ArrowDownIcon className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Move down</TooltipContent>
        </Tooltip>
        {/* Other's bin can never be used, so its reason shows on hover and on keyboard focus. */}
        {isOther ? (
          <DisabledReason reason={TRAVEL_ERRORS.otherTypeStays} disabled>
            <Button type="button" variant="ghost" size="icon" aria-label="Other can't be removed" disabled>
              <Trash2Icon className="size-4" />
            </Button>
          </DisabledReason>
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${type.name}`} onClick={onRemove}>
                <Trash2Icon className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Remove</TooltipContent>
          </Tooltip>
        )}
      </div>
    </li>
  )
}

function IconOf({ icon, color }: { icon: TypeIcon; color: TypeColor }) {
  const Icon = TYPE_ICON_COMPONENT[icon]
  return <Icon aria-hidden className={cn("size-4", TYPE_COLOR_TEXT[color])} />
}
