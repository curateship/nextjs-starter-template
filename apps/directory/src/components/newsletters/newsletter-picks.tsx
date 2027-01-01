import * as React from "react"
import { type LucideIcon, MailIcon, MailMinusIcon, MailPlusIcon, MailXIcon } from "lucide-react"

import { type SelectedMenuControls, SelectedMenuRow } from "@/components/shared/mass-select"
import { PropertyFact } from "@/components/shared/property-rows"
import type { RecordAction } from "@/components/shared/record-footer"
import type { BulkPick } from "@/components/shared/three-panel/records-list"
import { getNewsletterErrorMessage } from "@/lib/api/newsletters/errors"
import { loadNewsletterPicks, type PickChoice, setNewsletterPicks } from "@/lib/api/newsletters/picks"
import { BULK_LIMIT } from "@/lib/bulk-change"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import type { PlaceKind } from "@/lib/newsletters/block-types"

/**
 * "Put in the next newsletter" and "Keep out of newsletters" on a record's row
 * and for many at once (task newsletters/01, Part 33). One reading per content
 * type is shared by its list and its open record, so a choice made on the row
 * shows in the record beside it at once.
 */

type Choices = Readonly<Record<string, PickChoice>>
const NONE: Choices = {}
const choices = new Map<PlaceKind, Choices>()
const watching = new Set<() => void>()

function keep(kind: PlaceKind, next: Choices) {
  choices.set(kind, next)
  for (const tell of watching) tell()
}
const watch = (tell: () => void) => {
  watching.add(tell)
  return () => void watching.delete(tell)
}

const reading = new Map<PlaceKind, Promise<void>>()
/** A list and its open record that ask at the same moment share one reading. A failed one only leaves the words of a row as they start. */
function readChoices(kind: PlaceKind) {
  if (reading.has(kind)) return
  const asked = loadNewsletterPicks(kind)
    .then((next) => keep(kind, next))
    .catch(() => undefined)
    .finally(() => reading.delete(kind))
  reading.set(kind, asked)
}

/** Read again each time a dashboard opens: a newsletter that went out since uses "Put in" up. */
function useChoices(kind: PlaceKind, read: boolean): Choices {
  const known = React.useSyncExternalStore(watch, () => choices.get(kind) ?? NONE, () => NONE)
  React.useEffect(() => {
    if (read) readChoices(kind)
  }, [kind, read])
  return known
}

const ICON = "size-4"
const PUT_IN = { label: "Put in the next newsletter", icon: MailPlusIcon, choice: "in" } as const
const DROP = { label: "Not in the next newsletter", icon: MailMinusIcon, choice: null } as const
const KEEP_OUT = { label: "Keep out of newsletters", icon: MailXIcon, choice: "out" } as const
const ALLOW = { label: "Allow in newsletters", icon: MailIcon, choice: null } as const

const actionOf = ({ label, icon }: { label: string; icon: LucideIcon }) => ({ label, icon })

export type NewsletterPicks = ReturnType<typeof useNewsletterPicks>

export function useNewsletterPicks(kind: PlaceKind) {
  const known = useChoices(kind, true)
  const [run] = useAsyncAction(getNewsletterErrorMessage)
  const set = (ids: string[], choice: PickChoice | null) =>
    void run(async () => {
      // Everything a search finds can be more than one save takes.
      for (let start = 0; start < ids.length; start += BULK_LIMIT) await setNewsletterPicks(kind, ids.slice(start, start + BULK_LIMIT), choice)
      const kept = Object.entries(choices.get(kind) ?? NONE).filter(([id]) => !ids.includes(id))
      keep(kind, Object.fromEntries(choice ? [...kept, ...ids.map((id) => [id, choice] as const)] : kept))
    })

  return {
    /** A record's two actions, in its footer and its right-click menu. The one that is set offers its way back. */
    actions: (id: string): RecordAction[] => [
      { tick: "newsletter", short: "Newsletter", ...actionOf(known[id] === "in" ? DROP : PUT_IN), act: () => set([id], known[id] === "in" ? null : "in") },
      { tick: "keep-out", short: "Keep out", ...actionOf(known[id] === "out" ? ALLOW : KEEP_OUT), act: () => set([id], known[id] === "out" ? null : "out") },
    ],
    /** The same for the ticked rows. */
    pick: (ids: string[]): BulkPick => ({
      key: "newsletters",
      label: "Newsletters",
      icon: MailIcon,
      content: (menu: SelectedMenuControls) => {
        const now = (choice: PickChoice) => ids.filter((id) => known[id] === choice)
        // Each way back is there, and clears, only for the records it is about.
        const rows = [
          { ...PUT_IN, about: ids },
          { ...DROP, about: now("in") },
          { ...KEEP_OUT, about: ids },
          { ...ALLOW, about: now("out") },
        ]
        return rows.flatMap(({ label, icon: Icon, choice, about }) =>
          about.length === 0 ? [] : [
            <SelectedMenuRow
              key={label}
              onClick={() => {
                menu.close()
                set(about, choice)
              }}
            >
              <Icon className={ICON} />
              {label}
            </SelectedMenuRow>,
          ]
        )
      },
    }),
  }
}

/** The open record's line, only while one of the two is set. */
export function NewsletterPickLine({ kind, id }: { kind: PlaceKind; id: string }) {
  // A record opened from a link can be drawn before its list has read them.
  const choice = useChoices(kind, !choices.has(kind))[id]
  if (!choice) return null
  return <PropertyFact icon={<MailIcon />} label="Newsletters" value={choice === "in" ? "Goes in the next one" : "Kept out"} />
}
