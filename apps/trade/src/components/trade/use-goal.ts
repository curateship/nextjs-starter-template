import * as React from "react"

import { getGoalSaveErrorMessage, saveGoalSetting } from "@/lib/api/trade/goal"
import { showErrorToast } from "@/lib/toast/error-toast"
import type { Goal } from "@/lib/trade/goal"

const SETTLE_MS = 500

/**
 * The goal as this tab last knew it, one copy for the header's button and
 * Settings → Goals. Both can be on screen at once, and changing it in one has
 * to show in the other.
 *
 * Changed at once on screen and written once the typing settles, so a number
 * typed digit by digit is one save rather than four. Saves go one after the
 * other, so an older one cannot land last.
 */
let known: Goal | null = null
/** Counts edits, so a read knows whether one was made while it was away. */
let edits = 0
let unsaved = false
let timer: ReturnType<typeof setTimeout> | null = null
let lastSave: Promise<void> = Promise.resolve()
const listeners = new Set<() => void>()
const savedListeners = new Set<() => void>()

function show(goal: Goal) {
  known = goal
  for (const listener of listeners) listener()
}

function write() {
  timer = null
  const goal = known
  const edit = edits
  if (!goal) return
  lastSave = lastSave.then(async () => {
    try {
      await saveGoalSetting(goal)
      if (edit !== edits) return
      unsaved = false
      for (const listener of savedListeners) listener()
    } catch (error) {
      // What was picked stays on screen, and the next change sends all of it.
      showErrorToast(getGoalSaveErrorMessage(error))
    }
  })
}

/**
 * Takes in what the server answered. `begin` is called before the read, and
 * an answer is dropped when the goal was changed here in the meantime: it is
 * about the goal before that change.
 */
export function beginGoalRead(): (goal: Goal) => void {
  const at = edits
  const wasUnsaved = unsaved
  return (goal) => {
    if (unsaved || wasUnsaved || at !== edits) return
    show(goal)
  }
}

/** Runs once a change has been saved, so today's figures can be read again. */
export function onGoalSaved(listener: () => void): () => void {
  savedListeners.add(listener)
  return () => savedListeners.delete(listener)
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useGoal(initial: Goal) {
  const goal =
    React.useSyncExternalStore(
      subscribe,
      () => known,
      () => null
    ) ?? initial

  const setGoal = (patch: Partial<Goal>) => {
    edits += 1
    unsaved = true
    show({ ...(known ?? initial), ...patch })
    if (timer) clearTimeout(timer)
    timer = setTimeout(write, SETTLE_MS)
  }

  return { goal, setGoal }
}
