import * as React from "react"
import { LinkIcon } from "lucide-react"

import { useLeaveWhenGone } from "@/components/directory/listings-dashboard/section-parts"
import { BoxProblem } from "@/components/shared/box-problem"
import { PropertyBoxRow } from "@/components/shared/property-rows"
import { FormCell } from "@/components/shared/table-cells"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { slugFromTitle, slugProblem } from "@/lib/directory/slugs"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * A record's web address, saved on its own when its box is left.
 *
 * It is never part of the record's own save. When it was, an address that was
 * already taken made the server refuse everything sent with it, so nothing
 * else changed on that record saved either (task polish/38, Part 3). Every
 * record that saves itself draws its address with these.
 *
 * - `address` is the one the server last took. The header, the page link and
 *   its line in Details show it, so they never point at a page that isn't there.
 * - A refused one stays in the box with the reason under it.
 */
type AddressPart = {
  /** The box's id. */
  id: string
  address: string
  /** What the box shows: the words being typed, or the address. */
  typed: string
  /** Why the address in the box was not saved. */
  problem: string | null
  saving: boolean
  type: (words: string) => void
  /** The box was left: saves the address, or one made from the title when the box is empty. */
  leave: (title: string) => void
  /** Waits for every address on its way. False while the one in the box was refused. */
  settled: () => Promise<boolean>
}

/** What the state line says while the address in the box was refused. */
export const ADDRESS_WHY = "Fix the address to save it"

export function useAddressPart({
  id,
  saved,
  save,
  message,
}: {
  id: string
  /** The address the record opened with. */
  saved: string
  /** Saves only the address, and answers with the one now in use. */
  save: (slug: string) => Promise<string>
  message: (error: unknown) => string
}): AddressPart {
  const [address, setAddress] = React.useState(saved)
  const [typed, setTyped] = React.useState<string | null>(null)
  const [problem, setShownProblem] = React.useState<string | null>(null)
  /** The same words, for `settled`, which runs before the next draw. */
  const problemNow = React.useRef<string | null>(null)
  const setProblem = (words: string | null) => {
    problemNow.current = words
    setShownProblem(words)
  }
  const [saving, setSaving] = React.useState(false)
  // One save at a time, so an earlier address can never land after a later one.
  const queue = React.useRef<Promise<void>>(Promise.resolve())
  const newest = React.useRef(0)
  /** The last address sent and not answered yet, so leaving the box twice sends it once. */
  const sending = React.useRef<{ slug: string; turn: number } | null>(null)
  const gone = React.useRef(false)
  React.useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
    }
  }, [])

  const leave = (title: string) => {
    if (typed === null) return
    const wanted = typed.trim() || slugFromTitle(title)
    if (wanted === sending.current?.slug) {
      // Back to the one on its way, so its answer is the one to show.
      newest.current = sending.current.turn
      setTyped(wanted)
      return
    }
    const turn = ++newest.current
    if (wanted === address && sending.current === null) {
      setTyped(null)
      setProblem(null)
      return
    }
    setTyped(wanted)
    const wrong = slugProblem(wanted)
    setProblem(wrong)
    if (wrong) return
    setSaving(true)
    sending.current = { slug: wanted, turn }
    queue.current = queue.current.then(async () => {
      try {
        const now = await save(wanted)
        setAddress(now)
        // Words typed since this save began are kept.
        if (turn === newest.current) setTyped((words) => (words === wanted ? null : words))
      } catch (error) {
        const words = message(error)
        // The record was closed before the answer came, so there is no box to say it under.
        if (gone.current) showErrorToast(words)
        else if (turn === newest.current) setProblem(words)
      } finally {
        // Not `newest`: the box may have been left since with one that is never sent.
        if (turn === sending.current?.turn) {
          setSaving(false)
          sending.current = null
        }
      }
    })
  }

  const settled = React.useCallback(async () => {
    await queue.current
    return problemNow.current === null
  }, [])

  return {
    id,
    address,
    typed: typed ?? address,
    problem,
    saving,
    type: (words) => {
      setTyped(words)
      setProblem(null)
    },
    leave,
    settled,
  }
}

/** The address's box, with why it was refused under it. */
export function AddressPartBox({
  part,
  title,
  hint,
  disabled,
}: {
  part: AddressPart
  /** The record's title, which an emptied box takes its address from. */
  title: string
  hint: string
  disabled?: boolean
}) {
  useLeaveWhenGone(() => part.leave(title))
  return (
    <div className="grid gap-2">
      <FieldLabel htmlFor={part.id} hint={hint}>
        Page address
      </FieldLabel>
      {/* Never mid-word: a half-typed address would move the public page with every key. */}
      <Input
        id={part.id}
        value={part.typed}
        disabled={disabled}
        aria-invalid={part.problem ? true : undefined}
        aria-describedby={part.problem ? `${part.id}-problem` : undefined}
        onChange={(event) => part.type(event.target.value)}
        onBlur={() => part.leave(title)}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur()
        }}
      />
      {part.problem ? (
        <p id={`${part.id}-problem`} role="alert" className="text-xs text-destructive">
          {part.problem}
        </p>
      ) : null}
    </div>
  )
}

/**
 * The web address as a line of Details, red while the one in its box was
 * refused. "Address" means the street, so this one is "Page address" (Tyler's
 * polish pick, 31 Dec 2026).
 */
export function PageAddressRow({
  open,
  onOpenChange,
  ...box
}: React.ComponentProps<typeof AddressPartBox> & { open?: boolean; onOpenChange?: (open: boolean) => void }) {
  const { part } = box
  return (
    <PropertyBoxRow
      icon={<LinkIcon />}
      label="Page address"
      value={part.problem ? "Not saved" : part.address}
      tone={part.problem ? "wrong" : "plain"}
      open={open}
      onOpenChange={onOpenChange}
    >
      <AddressPartBox {...box} />
    </PropertyBoxRow>
  )
}

/**
 * A record's page address in its row (Tyler, 1 Jan 2027: "All tables col value
 * should be editable"). What is wrong with it is said as it is typed, and one
 * that is taken is refused by the server in words. Emptied, it is made from
 * the title, as in the open record.
 */
export function AddressCell({
  of,
  slug,
  title,
  hint,
  onSave,
}: {
  /** The record's name. */
  of: string
  slug: string
  title: string
  hint: string
  onSave: (slug: string) => Promise<unknown>
}) {
  const wanted = (words: string) => words.trim() || slugFromTitle(title)
  return (
    <FormCell<{ words: string }>
      label={`Page address of ${of}`}
      value={{ words: slug }}
      problem={({ words }) => slugProblem(wanted(words))}
      onSave={({ words }) => onSave(wanted(words))}
      box={({ words }, update) => {
        const wrong = slugProblem(wanted(words))
        return (
          <div className="grid gap-2">
            <FieldLabel htmlFor="address-cell" hint={hint}>
              Page address
            </FieldLabel>
            <Input
              id="address-cell"
              autoFocus
              value={words}
              aria-invalid={Boolean(wrong) || undefined}
              aria-describedby={wrong ? "address-cell-problem" : undefined}
              onChange={(event) => update({ words: event.target.value })}
            />
            <BoxProblem id="address-cell" words={wrong ?? undefined} />
          </div>
        )
      }}
    >
      {({ words }) => <span className="truncate">{wanted(words)}</span>}
    </FormCell>
  )
}
