import * as React from "react"
import { createPortal } from "react-dom"

import { DayChoices } from "@/components/project/due-day-picker"
import { SaveLine } from "@/components/project/save-line"
import { keepOpenForInnerBoxes } from "@/components/shared/notes/pick-rows"
import { MenuRow } from "@/components/shared/notes/menu-views"
import { MenuViewsContext } from "@/components/shared/notes/menu-views-context"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { useFormAutoSave } from "@/lib/hooks/use-auto-save"
import { useEscaped } from "@/lib/hooks/use-escaped"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/**
 * The rows of a left ⋮ here, in the shell's flat look (Shell look, part 5). A
 * row with a few choices is the shell's `MenuChoiceRow`. These two drop a
 * small box of fields or a list under the row, and the fields save themselves.
 * See `workspace/docs/settings-menus.md`.
 */
type RowLook = {
  icon: React.ReactNode
  label: string
  value: React.ReactNode
  /** Greys the value, as "None" is. */
  empty?: boolean
  /** Can't be changed here. */
  disabled?: boolean
}

/** A row that drops a small box. `list` is for a list or a month, which runs edge to edge. */
export function SettingsBoxRow({
  list = false,
  children,
  disabled,
  ...look
}: RowLook & { list?: boolean; children: React.ReactNode | ((close: () => void, open: boolean) => React.ReactNode) }) {
  const [open, setOpen] = React.useState(false)
  const row = React.useRef<HTMLButtonElement>(null)
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        // Leaving a field saves it, so closing first leaves the field being typed in.
        if (!next && document.activeElement instanceof HTMLElement) document.activeElement.blur()
        setOpen(next)
      }}
    >
      <PopoverTrigger asChild disabled={disabled}>
        <MenuRow ref={row} {...look} />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        side="bottom"
        collisionPadding={16}
        aria-label={look.label}
        // A list opened from inside keeps it open. The ⋮ is a box too, but the one this row
        // stands in, so a click on another of its rows shuts this.
        onInteractOutside={(event) => {
          const around = row.current?.closest('[data-slot="popover-content"]')
          if (!(event.target instanceof Node && around?.contains(event.target))) keepOpenForInnerBoxes(event)
        }}
        className={cn("gap-0 p-0", list ? "w-auto" : "w-[min(20rem,calc(100vw-2rem))]")}
      >
        <ScrollArea className="min-h-0" viewportClassName="max-h-(--radix-popover-content-available-height)">
          <div className={cn("grid grid-cols-[minmax(0,1fr)]", !list && "gap-4 p-3")}>
            {typeof children === "function" ? children(() => setOpen(false), open) : children}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  )
}

/** A row whose month drops at once. A pick saves and closes. */
export function SettingsDayRow({
  day,
  clearLabel,
  onPick,
  ...look
}: RowLook & { day: string | null; clearLabel: string; onPick: (day: string | null) => void }) {
  return (
    <SettingsBoxRow list {...look}>
      {(close, open) => (
        <DayChoices
          value={day}
          quickOn={open}
          clearLabel={clearLabel}
          onPick={(next) => {
            close()
            if (next !== day) onPick(next)
          }}
        />
      )}
    </SettingsBoxRow>
  )
}

/** Longer than any pause: a field that only saves when it is left. */
const WHEN_LEFT = 2 ** 31 - 1

type SavedText = {
  saved: string
  /** Why it can't be saved, or null. */
  wrong?: (value: string) => string | null
  /** Throws, or answers false, when it was refused. */
  onSave: (value: string) => Promise<unknown>
  /** Saves only when it is left, for a value looked up as it is saved, such as a city. */
  whenLeft?: boolean
}

/**
 * Typed words that save themselves the shell's way (Shell look, parts 54 to
 * 56): once the typing stops, one save at a time, and when the box is left or
 * shut. Escape puts back what was there when it was opened. `line` is its
 * Saving…, Saved or Not saved, `problem` why it can't be saved, and `box` goes
 * on the input.
 */
export function useSavedText({ saved, wrong, onSave, whenLeft = false }: SavedText) {
  const [draft, setDraft] = React.useState(saved)
  const [seen, setSeen] = React.useState(saved)
  // What was sent last. A new saved value replaces only that, never words typed since.
  const [sent, setSent] = React.useState(saved)
  const [savedOnce, setSavedOnce] = React.useState(false)
  const value = draft.trim()
  if (seen !== saved) {
    setSeen(saved)
    setSent(saved)
    if (value === sent && value !== saved) setDraft(saved)
  }
  const problem = wrong?.(value) ?? null

  const escaped = useEscaped()
  const now = React.useRef({ saved, problem, onSave })
  const opened = React.useRef(saved)
  const landed = React.useRef(saved)
  React.useLayoutEffect(() => {
    now.current = { saved, problem, onSave }
  })
  const { state, flush } = useFormAutoSave({
    value,
    ready: true,
    delay: whenLeft ? WHEN_LEFT : undefined,
    describeError: getProjectErrorMessage,
    save: async (next) => {
      if (escaped.current || next === now.current.saved) return
      if (now.current.problem) return false
      setSent(next)
      if ((await now.current.onSave(next)) === false) return false
      landed.current = next
      setSavedOnce(true)
    },
  })
  // After the save above, which closing sends first.
  React.useEffect(
    () => () => {
      const { problem: unsaved, onSave: put } = now.current
      if (!escaped.current) {
        if (unsaved) showErrorToast(`${unsaved} It stays as it was.`)
      } else if (landed.current !== opened.current) {
        void put(opened.current)
      }
    },
    [escaped]
  )

  const quiet = problem || state === "waiting" || (state === "saved" && !savedOnce) || typeof state === "object"
  return {
    line: quiet ? null : state,
    problem,
    box: {
      value: draft,
      "aria-invalid": problem ? true : undefined,
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(event.target.value),
      onBlur: () => {
        if (!escaped.current) void flush()
      },
    },
  } as const
}

/** Enter in a box of one line leaves it, which saves it. */
export const leaveOnEnter = (event: React.KeyboardEvent<HTMLInputElement>) => {
  if (event.key === "Enter") event.currentTarget.blur()
}

/** A named box for `useSavedText`: its save sign beside its name, and why it can't be saved in red under it. */
export function SavedField({
  id,
  label,
  hint,
  saved,
  wrong,
  onSave,
  whenLeft,
  after,
  ...input
}: {
  id: string
  label: React.ReactNode
  /** Behind an "i" beside the name. */
  hint?: string
  /** On the field's own line, after it, such as "late tasks". */
  after?: React.ReactNode
} & SavedText &
  Omit<React.ComponentProps<typeof Input>, "id" | "value" | "onChange" | "onBlur" | "onKeyDown">) {
  const { line, problem, box } = useSavedText({ saved, wrong, onSave, whenLeft })
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <FieldLabel htmlFor={id} hint={hint}>
          {label}
        </FieldLabel>
        <SaveLine state={line} />
      </div>
      <div className="flex items-center gap-2">
        <Input {...input} id={id} {...box} aria-describedby={problem ? `${id}-wrong` : undefined} onKeyDown={leaveOnEnter} />
        {after}
      </div>
      {problem ? (
        <p id={`${id}-wrong`} role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      ) : null}
    </div>
  )
}

/** `wrong` for a time of day. */
export const wrongTime = (time: string) =>
  /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(time) ? null : "Pick a time like 09:00."

/** `wrong` for a whole number from 1 to `most`. */
export const wholeNumber = (most: number, empty?: string) => (value: string) => {
  const number = Number(value)
  if (empty && value === "") return null
  return value !== "" && Number.isInteger(number) && number >= 1 && number <= most
    ? null
    : `Type a whole number from 1 to ${most}${empty ? `, or ${empty}` : ""}.`
}

/** Nothing waits on an answer where no address can ask for a row. */
const noAnswer = () => {}

/**
 * The same settings opened from a table's row: the ⋮'s rows with no tabs over
 * them, each big part opening in the same dropdown under a back arrow (Shell
 * look, part 11). Drawn as a `ViewDropdown`'s view.
 */
export function SettingsRows({ title, children }: { title: string; children: React.ReactNode }) {
  const [spot, setSpot] = React.useState<HTMLElement | null>(null)
  const [shown, show] = React.useState<string | null>(null)
  // No address opens a row here: these rows drop from a table's own row, and a link only reaches a left ⋮.
  const views = React.useMemo(() => ({ spot, shown, show, asked: null, answered: noAnswer }), [spot, shown])
  return (
    <MenuViewsContext.Provider value={views}>
      <div ref={setSpot} className={shown ? "flex min-h-0 flex-1 flex-col" : "hidden"} />
      <div className={shown ? "hidden" : "flex min-h-0 flex-1 flex-col"}>
        <div className="flex shrink-0 items-center border-b bg-muted px-1 py-2">
          <h2 className="min-w-0 px-2 py-1.5 text-sm font-medium wrap-break-word">{title}</h2>
        </div>
        <ScrollArea className="min-h-0 flex-1" viewportClassName="max-h-[min(75vh,40rem)]">
          <div className="grid grid-cols-[minmax(0,1fr)]">{children}</div>
        </ScrollArea>
      </div>
    </MenuViewsContext.Provider>
  )
}

/**
 * Anything in a ⋮ that opens a view in the same box and isn't a row, such as
 * a person's name in Members. What opened it stays drawn behind, so the
 * keyboard lands back on it, as on the shell's `MenuViewRow`.
 */
export function MenuViewButton({
  id,
  view,
  ...button
}: { id: string; view: (leave: () => void) => React.ReactNode } & Omit<React.ComponentProps<"button">, "id" | "onClick" | "type">) {
  const views = React.useContext(MenuViewsContext)
  const ref = React.useRef<HTMLButtonElement>(null)
  const open = views?.shown === id
  const wasOpen = React.useRef(false)
  React.useEffect(() => {
    if (wasOpen.current && !open) ref.current?.focus()
    wasOpen.current = open
  }, [open])
  return (
    <>
      <button ref={ref} type="button" {...button} onClick={() => views?.show(id)} />
      {open && views?.spot ? createPortal(view(() => views.show(null)), views.spot) : null}
    </>
  )
}
