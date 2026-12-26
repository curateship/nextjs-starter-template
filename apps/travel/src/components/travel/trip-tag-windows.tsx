import * as React from "react"

import { NameDialog } from "@/components/shared/dashboard/name-dialog"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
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

/**
 * The windows behind a tag's Rename and Delete in the Tags block (Travel
 * features 8, part 9). Both change every trip that has the tag. Rename asks
 * once more only when it joins two tags, and Delete always asks, because
 * neither can be taken back.
 */
export function TripTagWindows({
  trips,
  asked,
  activeTag,
  onTag,
  refresh,
  onClose,
}: {
  /** Every trip, Archived and the Bin included, since all of them change. */
  trips: readonly TaggedTrip[]
  asked: TagAsked | null
  /** The tag the Trips table is narrowed to. It follows the new name, or lets go when the tag is deleted. */
  activeTag: string
  onTag: (tag: string) => void
  /** Reads the trips again, and resolves once they are in. */
  refresh: () => Promise<void>
  onClose: () => void
}) {
  const [run, busy] = useAsyncAction(getTravelErrorMessage)
  // The last tag asked about and how many trips had it then, so a window keeps its words while it closes.
  const [last, setLast] = React.useState<TagAsked | null>(null)
  const [howMany, setHowMany] = React.useState("")
  const [name, setName] = React.useState("")
  const [joining, setJoining] = React.useState<string | null>(null)
  const [joinOpen, setJoinOpen] = React.useState(false)
  if (asked && asked !== last) {
    setLast(asked)
    setHowMany(tripsWith(trips, asked.tag))
    setName(asked.tag)
    setJoinOpen(false)
  }
  const tag = last?.tag ?? ""

  async function change(to: string | null) {
    const ok = await run(async () => {
      let now = ""
      if (to === null) await deleteTripTag(tag)
      else now = (await renameTripTag(tag, to)).tag
      // The trips first: a change of address cancels a reload, and the block would keep the old name.
      await refresh()
      if (activeTag && hasTag([activeTag], tag)) onTag(now)
    })
    if (!ok) return
    setJoinOpen(false)
    onClose()
  }

  function submit() {
    const typed = name.trim()
    if (!typed) return showErrorToast("Type a name for the tag.")
    if (typed === tag) return onClose()
    const next = renamedTag(tag, typed, trips.map((trip) => trip.tags))
    if (!next.joins) return void change(typed)
    setJoining(next.tag)
    setJoinOpen(true)
  }

  return (
    <>
      <NameDialog
        open={asked?.what === "rename"}
        title="Rename tag"
        description={`The new name goes on every trip with this tag: ${howMany}.`}
        cardTitle="Tag"
        inputId="rename-tag"
        value={name}
        onValueChange={setName}
        maxLength={MAX_TAG_LENGTH}
        placeholder="Beach"
        dirty={name.trim() !== tag}
        busy={busy}
        submitLabel="Save name"
        onSubmit={submit}
        onClose={onClose}
      />
      <ConfirmDialog
        open={joinOpen}
        onOpenChange={setJoinOpen}
        title={`Join ${tag} with ${joining}?`}
        description={`${howMany} will change from ${tag} to ${joining}. A trip with both keeps one. This can't be undone.`}
        confirmLabel="Join tags"
        loading={busy}
        onConfirm={() => void change(joining)}
      />
      <ConfirmDialog
        open={asked?.what === "delete"}
        onOpenChange={(open) => (open ? undefined : onClose())}
        title={`Delete the tag ${tag}?`}
        description={`${howMany} will lose this tag. No trip is deleted. This can't be undone.`}
        confirmLabel="Delete tag"
        loading={busy}
        onConfirm={() => void change(null)}
      />
    </>
  )
}
