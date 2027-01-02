import * as React from "react"

import type { RecordWork } from "@/components/shared/three-panel/record-actions"

/**
 * The order on screen once the list was read again: what was there stays where
 * it was, a new one stands after the row it follows on the server, and one that
 * is gone leaves, unless `stays` says it was only changed out of the list.
 */
export function heldOrder(shown: string[], read: string[], stays: (id: string) => boolean): string[] {
  const held = shown.filter((id) => read.includes(id) || stays(id))
  read.forEach((id, index) => {
    if (held.includes(id)) return
    held.splice(index === 0 ? 0 : held.indexOf(read[index - 1]) + 1, 0, id)
  })
  return held
}

const same = (one: readonly string[], other: readonly string[]) => one.length === other.length && one.every((id, index) => id === other[index])

/**
 * A changed row stays where it is until somebody sorts, filters or leaves the
 * list (Tyler's polish pick, 1 Jan 2027), so for a while the list isn't
 * strictly in order. `listKey` is the list: another one starts as it was read.
 * The open record's row stays as well, since its own panel can change it.
 */
export function useHeldOrder(read: string[], listKey: string, openId: string | undefined, changed: RecordWork["changed"]) {
  const [held, setHeld] = React.useState({ listKey, read, ids: read })
  /** Deleted, answered or moved on purpose, so no longer held. */
  const [gone, setGone] = React.useState<ReadonlySet<string>>(() => new Set())
  let ids = held.ids
  if (held.listKey !== listKey || !same(held.read, read)) {
    ids =
      held.listKey === listKey
        ? heldOrder(held.ids, read, (id) => !gone.has(id) && (id === openId || Boolean(changed?.has(id))))
        : read
    setHeld({ listKey, read, ids })
  }
  return {
    ids,
    letGo: (these: readonly string[]) => setGone((before) => new Set([...before, ...these])),
  }
}
