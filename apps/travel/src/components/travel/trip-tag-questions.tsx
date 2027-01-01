import * as React from "react"

import { FormButtons, ViewDropdown } from "@/components/shared/clicked-dropdown"
import { DropdownView, QuestionView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { deleteTripTag, renameTripTag } from "@/lib/api/travel/trip-tags"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { showErrorToast } from "@/lib/toast/error-toast"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { MAX_TAG_LENGTH } from "@/lib/travel/rules"
import { hasTag, renamedTag } from "@/lib/travel/tags"

/** What was picked for a tag in the Tags block. */
export type TagAsked = { tag: string; what: "rename" | "delete" }

type TaggedTrip = { tags: string[]; deletedAt: string | null }

/** "3 trips (1 in the Bin)". The Tags block's own count leaves the Bin out, so a different number here says why. */
function tripsWith(trips: readonly TaggedTrip[], tag: string) {
  const having = trips.filter((trip) => hasTag(trip.tags, tag))
  const inBin = having.filter((trip) => trip.deletedAt).length
  return `${having.length} ${having.length === 1 ? "trip" : "trips"}${inBin ? ` (${inBin} in the Bin)` : ""}`
}

type Props = {
  /** Every trip, Archived and the Bin included, since all of them change. */
  trips: readonly TaggedTrip[]
  /** The tag the Trips table is narrowed to. It follows the new name, or lets go when the tag is deleted. */
  activeTag: string
  onTag: (tag: string) => void
  /** Reads the trips again, and resolves once they are in. */
  refresh: () => Promise<void>
}

/**
 * What a tag's Rename and Delete ask in the Tags block (Travel features 8,
 * part 9), in a dropdown from its ⋮. Both change every trip that has the tag.
 * Rename asks once more only when it joins two tags, and Delete always asks,
 * because neither can be taken back.
 */
export function TripTagQuestions({ asked, onClose, ...props }: Props & { asked: TagAsked | null; onClose: () => void }) {
  if (!asked) return null
  return (
    <ViewDropdown
      label={`${asked.what === "rename" ? "Rename" : "Delete"} ${asked.tag}`}
      onClose={onClose}
      view={(dropdown) => <TagQuestion asked={asked} {...props} {...dropdown} />}
    />
  )
}

function TagQuestion({ asked: { tag, what }, trips, activeTag, onTag, refresh, back, onLeave, onClose }: Props & ActionView & { asked: TagAsked }) {
  const [run, busy] = useAsyncAction(getTravelErrorMessage)
  // As it was asked, so the words stay while the trips are read again.
  const [howMany] = React.useState(() => tripsWith(trips, tag))
  const [name, setName] = React.useState(tag)
  const [joining, setJoining] = React.useState<string | null>(null)

  async function change(to: string | null) {
    const ok = await run(async () => {
      let now = ""
      if (to === null) await deleteTripTag(tag)
      else now = (await renameTripTag(tag, to)).tag
      // The trips first: a change of address cancels a reload, and the block would keep the old name.
      await refresh()
      if (activeTag && hasTag([activeTag], tag)) onTag(now)
    })
    if (ok) onClose()
  }

  function submit() {
    const typed = name.trim()
    if (!typed) return showErrorToast("Type a name for the tag.")
    if (typed === tag) return onClose()
    const next = renamedTag(tag, typed, trips.map((trip) => trip.tags))
    if (next.joins) setJoining(next.tag)
    else void change(typed)
  }

  if (what === "delete") {
    return (
      <QuestionView
        title={`Delete the tag ${tag}?`}
        description={`${howMany} will lose this tag. No trip is deleted. This can't be undone.`}
        confirmLabel="Delete tag"
        back={back}
        busy={busy}
        onLeave={onLeave}
        onConfirm={() => void change(null)}
      />
    )
  }
  if (joining !== null) {
    return (
      <QuestionView
        title={`Join ${tag} with ${joining}?`}
        description={`${howMany} will change from ${tag} to ${joining}. A trip with both keeps one. This can't be undone.`}
        confirmLabel="Join tags"
        busy={busy}
        holdOpen
        onLeave={() => setJoining(null)}
        onConfirm={() => void change(joining)}
      />
    )
  }
  return (
    <DropdownView
      title="Rename tag"
      back={back}
      dirty={name.trim() !== tag}
      busy={busy}
      onLeave={onLeave}
      onSubmit={submit}
      footer={<FormButtons submitLabel="Save name" busy={busy} onCancel={onLeave} />}
    >
      <div className="grid gap-2">
        <Label htmlFor="rename-tag">Tag</Label>
        <Input
          id="rename-tag"
          autoFocus
          value={name}
          maxLength={MAX_TAG_LENGTH}
          placeholder="Beach"
          onFocus={(event) => event.target.select()}
          onChange={(event) => setName(event.target.value)}
        />
        <p className="text-xs text-muted-foreground">The new name goes on every trip with this tag: {howMany}.</p>
      </div>
    </DropdownView>
  )
}
