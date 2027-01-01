import * as React from "react"

import { useReportedSaveStatus } from "@/components/settings/use-reported-save-status"
import { loadDatingSettings, saveDatingRulesNow, saveDatingYouNow, saveMovingNow, savePauseSwipingNow, saveSpendCapNow, type DatingSettingsRead } from "@/lib/api/dating/settings"
import { datingErrorMessage } from "@/lib/dating/errors"
import type { AnyApp } from "@/lib/dating/options"
import { datingRulesProblem, datingYouProblem, type DatingMemberSettings, type DatingRules, type DatingYou } from "@/lib/dating/settings"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/** Typing waits this long after the last key, the same as the shell's own Settings. */
const SAVE_DELAY_MS = 700

/** What is saved by itself: You, the cap, Pause swiping at, the chat apps' order with Move at score, or one app's rules. */
type Part = "you" | "cap" | "pause" | "moving" | AnyApp

/** The boxes with one entry a line, where a line can be wrong. */
type TypedList = "knownPeople" | "neverWords" | "usualPlaces"

function partProblem(part: Part, values: DatingSettingsRead): string | null {
  if (part === "cap" || part === "pause" || part === "moving") return null
  if (part === "you") return datingYouProblem(values.you)
  const rules = values.rules[part]
  return rules ? datingRulesProblem(rules) : null
}

async function savePart(part: Part, values: DatingSettingsRead): Promise<unknown> {
  if (part === "you") return saveDatingYouNow(values.you)
  if (part === "cap") return saveSpendCapNow(values.you.spendCapDollars)
  if (part === "pause") return savePauseSwipingNow(values.you.pauseSwipingAt)
  if (part === "moving") return saveMovingNow({ chatAppOrder: values.you.chatAppOrder, moveAtScore: values.you.moveAtScore })
  const rules = values.rules[part]
  return rules ? saveDatingRulesNow(part, rules) : undefined
}

/**
 * The Dating settings, held by the left panel for as long as the dashboard
 * shows, so moving between the ⋮'s tabs draws at once. Each opening of a tab
 * reads them again behind what is drawn, since an answer to the AI's question
 * is added to About me from a chat; a change made meanwhile wins. You, the
 * cap and each app's Rules are saved apart, each after its own wait, and a
 * save still waiting when the dashboard is left goes then.
 */
export function useDatingSettings() {
  const [values, setValues] = React.useState<DatingSettingsRead | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const setSaveStatus = useReportedSaveStatus()
  const latest = React.useRef<DatingSettingsRead | null>(null)
  const waiting = React.useRef(new Map<Part, ReturnType<typeof setTimeout>>())
  /** What is changed here and not saved yet: waiting, on its way, or refused. A read never writes over it. */
  const unsaved = React.useRef(new Set<Part>())
  /** Goes up with every change, so a read knows one was made while it was on its way. */
  const changes = React.useRef(0)
  /** A box with two numbers that have to fit each other is open, and what did not fit yet when it was to be saved. */
  const pairOpen = React.useRef(false)
  const unfit = React.useRef(new Set<Part>())
  const [typedLists, setTypedLists] = React.useState<Partial<Record<TypedList, string>>>({})

  const read = React.useCallback(() => {
    if (unsaved.current.size) return
    const before = changes.current
    setError(null)
    loadDatingSettings().then(
      (next) => {
        if (changes.current !== before) return
        latest.current = next
        setValues(next)
      },
      (failure: unknown) => {
        if (!latest.current) setError(datingErrorMessage(failure))
      }
    )
  }, [])

  React.useEffect(() => {
    const timers = waiting.current
    return () => {
      for (const [part, timer] of timers) {
        clearTimeout(timer)
        if (latest.current) void savePart(part, latest.current).catch(() => {})
      }
      timers.clear()
    }
  }, [])

  const save = React.useCallback(async (part: Part) => {
    clearTimeout(waiting.current.get(part))
    waiting.current.delete(part)
    unfit.current.delete(part)
    if (!latest.current) return
    const problem = partProblem(part, latest.current)
    if (problem && pairOpen.current) {
      unfit.current.add(part)
      return
    }
    if (problem) {
      setSaveStatus({ blocked: problem })
      showErrorToast(problem)
      return
    }
    setSaveStatus("saving")
    dismissErrorToast()
    try {
      await savePart(part, latest.current)
      if (!waiting.current.has(part)) unsaved.current.delete(part)
      setSaveStatus("saved")
    } catch (failure) {
      const words = datingErrorMessage(failure)
      setSaveStatus({ blocked: words })
      showErrorToast(words)
    }
  }, [setSaveStatus])

  /** For the box of two numbers: they are left alone while it is open, and checked when it closes. */
  const openPair = React.useCallback(() => {
    pairOpen.current = true
    return () => {
      pairOpen.current = false
      for (const part of unfit.current) void save(part)
    }
  }, [save])

  function change(part: Part, next: DatingSettingsRead, at: "now" | "soon") {
    changes.current += 1
    unsaved.current.add(part)
    latest.current = next
    setValues(next)
    clearTimeout(waiting.current.get(part))
    if (at === "now") void save(part)
    else waiting.current.set(part, setTimeout(() => void save(part), SAVE_DELAY_MS))
  }

  return {
    values,
    error,
    read,
    setYou: (patch: Partial<DatingYou>, at: "now" | "soon" = "soon") => {
      if (latest.current) change("you", { ...latest.current, you: { ...latest.current.you, ...patch } }, at)
    },
    setCap: (spendCapDollars: number) => {
      if (latest.current) change("cap", { ...latest.current, you: { ...latest.current.you, spendCapDollars } }, "soon")
    },
    setPause: (pauseSwipingAt: number | null) => {
      if (latest.current) change("pause", { ...latest.current, you: { ...latest.current.you, pauseSwipingAt } }, "soon")
    },
    setMoving: (patch: Partial<Pick<DatingMemberSettings, "chatAppOrder" | "moveAtScore">>, at: "now" | "soon" = "soon") => {
      if (latest.current) change("moving", { ...latest.current, you: { ...latest.current.you, ...patch } }, at)
    },
    setRules: (app: AnyApp, patch: Partial<DatingRules>, at: "now" | "soon" = "soon") => {
      const rules = latest.current?.rules[app]
      if (latest.current && rules) change(app, { ...latest.current, rules: { ...latest.current.rules, [app]: { ...rules, ...patch } } }, at)
    },
    /** A field was left: what waits is saved now. */
    commit: () => {
      for (const part of [...waiting.current.keys()]) void save(part)
    },
    openPair,
    /** What was typed in a box of lines and is still wrong, kept for as long as the dashboard shows. */
    typedList: (list: TypedList) => ({
      held: typedLists[list],
      onHold: (text: string | undefined) => setTypedLists((now) => (now[list] === text ? now : { ...now, [list]: text })),
    }),
  }
}

export type DatingSettingsStore = ReturnType<typeof useDatingSettings>
