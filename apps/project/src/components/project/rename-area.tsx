import * as React from "react"

import { Input } from "@/components/ui/input"
import { taskUnder } from "@/lib/project/right-click"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** The record whose name is being typed over, and the words it starts from when not its own name. */
type Renaming = { id: string; text?: string }

const Rename = React.createContext<{
  renaming: Renaming | null
  save: (id: string, name: string, text: string) => void
  stop: () => void
} | null>(null)

/** What does a job of its own on a record, so a double-click on it renames nothing. */
const CONTROLS =
  "a, button, input, select, textarea, label, [tabindex], [role=checkbox], [data-column=actions], [data-column=select]"

/** A double-click's two clicks land within this; an older first click belonged to something else. */
const DOUBLE_CLICK_MS = 1000

/** The record a click landed on, or null on empty space or on one of the record's own buttons. */
function clickedId(target: EventTarget | null, area: Element): string | null {
  if (!(target instanceof Element)) return null
  const record = taskUnder(target)
  // A row being ticked is ticked and unticked by two quick clicks, never renamed.
  if (!record || !area.contains(record.element) || record.element.hasAttribute("data-ticks-row")) return null
  const row = record.element
  const control = target.closest(CONTROLS)
  // The button a whole card or name is drawn as opens the record, so it is the record.
  const own = control && control !== row && row.contains(control) && !control.hasAttribute("data-shows-record")
  return own || target.closest("[data-column=actions]") ? null : record.taskId
}

/**
 * A list where a double-click on a record renames it in place (Tyler, 27 Dec
 * 2026: "Double clicking on a task let me rename it"; notes and milestones
 * since 1 Jan 2027). Records are found as a right-click finds them
 * (`taskUnder`), and a row draws `NameField` while `useIsRenaming` is true.
 *
 * The first click still opens the record on the right. When that opens a shut
 * right panel, the list slides under the mouse, so the second click counts for
 * the record the first one landed on, whatever is there by then, and opens
 * nothing.
 */
export function RenameArea({
  readOnly,
  noun,
  onSave,
  onMouseDown,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<"div">, "onSave"> & {
  /** An archived project's records keep their names. */
  readOnly: boolean
  /** "task": what an emptied name is refused for. */
  noun: string
  /** Answers false when it was refused, and the field comes back with its words still in it. */
  onSave: (id: string, name: string) => Promise<boolean>
}) {
  const [renaming, setRenaming] = React.useState<Renaming | null>(null)
  const first = React.useRef<{ id: string | null; at: number }>({ id: null, at: 0 })

  const save = React.useCallback(
    async (id: string, name: string, text: string) => {
      setRenaming(null)
      const next = text.trim()
      if (next === name) return
      if (!next) {
        showErrorToast(`The ${noun}'s name can't be empty.`)
        return
      }
      if (!(await onSave(id, next))) setRenaming((now) => now ?? { id, text })
    },
    [noun, onSave]
  )
  const value = React.useMemo(
    () => ({
      renaming,
      save: (id: string, name: string, text: string) => void save(id, name, text),
      stop: () => setRenaming(null),
    }),
    [renaming, save]
  )

  return (
    <Rename.Provider value={value}>
      <div
        {...props}
        className={cn("[&_tr:has([data-task-name-field])_[data-row-name]]:hidden", className)}
        onMouseDown={(event) => {
          onMouseDown?.(event)
          // The second press would pick the word under it.
          if (event.detail === 2 && !readOnly && clickedId(event.target, event.currentTarget)) event.preventDefault()
        }}
        onClickCapture={(event) => {
          if (readOnly) return
          if (event.detail === 1) {
            first.current = { id: clickedId(event.target, event.currentTarget), at: event.timeStamp }
            return
          }
          const { id, at } = first.current
          first.current = { id: null, at: 0 }
          if (event.detail !== 2 || !id || event.timeStamp - at > DOUBLE_CLICK_MS) return
          event.stopPropagation()
          setRenaming({ id })
        }}
      >
        {children}
      </div>
    </Rename.Provider>
  )
}

/** Whether this record's name is being typed over, so its row draws `NameField` in the name's place. */
export function useIsRenaming(id: string) {
  return React.useContext(Rename)?.renaming?.id === id
}

/**
 * Put beside the name in a `CrmTable` row: the field, while the name is being
 * typed over. `RenameArea` hides the name itself meanwhile.
 */
export function RowNameField(props: { id: string; name: string; maxLength: number }) {
  return useIsRenaming(props.id) ? <NameField {...props} className="w-full" /> : null
}

/**
 * The name as a field, all of it picked. Enter or a click elsewhere saves,
 * Escape puts it back, and an empty one is refused, as the title on the right
 * does.
 */
export function NameField({ id, name, maxLength, className }: { id: string; name: string; maxLength: number; className?: string }) {
  const rename = React.useContext(Rename)
  const field = React.useRef<HTMLInputElement>(null)
  const [text, setText] = React.useState(rename?.renaming?.text ?? name)
  // Enter takes the field away, and a field that goes also loses the keyboard, which would save twice.
  const finished = React.useRef(false)

  React.useEffect(() => {
    field.current?.focus({ preventScroll: true })
    field.current?.select()
  }, [])

  function finish(keep: boolean) {
    if (finished.current) return
    finished.current = true
    if (keep) rename?.save(id, name, text)
    else rename?.stop()
  }

  return (
    <Input
      ref={field}
      aria-label={`Rename ${name}`}
      // Read by the record's own panel, which leaves the keyboard here as it opens.
      data-task-name-field=""
      value={text}
      maxLength={maxLength}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={(event) => {
        // Kept from the page, whose windows and panels listen for Escape too.
        event.stopPropagation()
        // Enter that picks a word while typing Vietnamese or Japanese isn't the end of the name.
        if (event.nativeEvent.isComposing) return
        if (event.key === "Enter") finish(true)
        if (event.key === "Escape") finish(false)
      }}
      className={cn("h-7 min-w-0 px-1.5 font-medium", className)}
    />
  )
}
