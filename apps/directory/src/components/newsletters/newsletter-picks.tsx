import * as React from "react"
import { MailIcon, MailMinusIcon, MailPlusIcon, MailXIcon } from "lucide-react"

import type { RowMenuItem } from "@/components/crm/crm-row"
import { PropertyFact, PropertyRows } from "@/components/directory/property-rows"
import { SelectedMenuRow, type SelectedMenuControls } from "@/components/shared/mass-select"
import { getNewsletterErrorMessage } from "@/lib/api/newsletters/errors"
import { loadNewsletterPicks, setNewsletterPicks, type PickChoice } from "@/lib/api/newsletters/picks"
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
const PUT_IN = { label: "Put in the next newsletter", icon: <MailPlusIcon className={ICON} />, choice: "in" } as const
const DROP = { label: "Not in the next newsletter", icon: <MailMinusIcon className={ICON} />, choice: null } as const
const KEEP_OUT = { label: "Keep out of newsletters", icon: <MailXIcon className={ICON} />, choice: "out" } as const
const ALLOW = { label: "Allow in newsletters", icon: <MailIcon className={ICON} />, choice: null } as const

export function useNewsletterPicks(kind: PlaceKind) {
  const known = useChoices(kind, true)
  const [run] = useAsyncAction(getNewsletterErrorMessage)
  const set = (ids: string[], choice: PickChoice | null) =>
    void run(async () => {
      await setNewsletterPicks(kind, ids, choice)
      const kept = Object.entries(choices.get(kind) ?? NONE).filter(([id]) => !ids.includes(id))
      keep(kind, Object.fromEntries(choice ? [...kept, ...ids.map((id) => [id, choice] as const)] : kept))
    })

  return {
    /** The two rows of a right-click menu. The one that is set offers its way back. */
    items: (id: string): RowMenuItem[] =>
      [known[id] === "in" ? DROP : PUT_IN, known[id] === "out" ? ALLOW : KEEP_OUT].map(({ label, icon, choice }) => ({
        label,
        icon,
        onSelect: () => set([id], choice),
      })),
    /** The page of a "N selected" menu that `NewsletterMenuRow` steps into. */
    page: (ids: string[]) => ({
      title: "Newsletters",
      content: (menu: SelectedMenuControls) => {
        const now = (choice: PickChoice) => ids.filter((id) => known[id] === choice)
        // Each way back is there, and clears, only for the records it is about.
        const rows = [
          { ...PUT_IN, about: ids },
          { ...DROP, about: now("in") },
          { ...KEEP_OUT, about: ids },
          { ...ALLOW, about: now("out") },
        ]
        return rows.flatMap(({ label, icon, choice, about }) =>
          about.length === 0 ? [] : [
            <SelectedMenuRow
              key={label}
              onClick={() => {
                menu.close()
                set(about, choice)
              }}
            >
              {icon}
              {label}
            </SelectedMenuRow>,
          ]
        )
      },
    }),
  }
}

export function NewsletterMenuRow({ menu }: { menu: SelectedMenuControls }) {
  return (
    <SelectedMenuRow page="newsletters" onClick={() => menu.step("newsletters")}>
      <MailIcon className={ICON} />
      Newsletters
    </SelectedMenuRow>
  )
}

/** The open record's line, only while one of the two is set. `alone` is for a record with no lines beside it. */
export function NewsletterPickLine({ kind, id, alone = false }: { kind: PlaceKind; id: string; alone?: boolean }) {
  // Some lists, such as Needs work, have no menu that reads them first.
  const choice = useChoices(kind, !choices.has(kind))[id]
  if (!choice) return null
  const line = (
    <PropertyFact
      icon={<MailIcon />}
      label="Newsletters"
      value={choice === "in" ? "Goes in the next one" : "Kept out"}
    />
  )
  return alone ? <PropertyRows>{line}</PropertyRows> : line
}
