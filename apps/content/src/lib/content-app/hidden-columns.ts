import * as React from "react"

import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"

/**
 * The columns a person hid on a list, kept in this browser (Tyler, 29 Nov 2026:
 * "Add a 3 dot dropdown here that I can hide/unhide a col"). Read a beat after
 * the first render, as every remembered choice is, so the server's page and
 * the browser's agree; a name no longer a column is let go.
 */
export function useHiddenColumns<Column extends string>(storageKey: string, allowed: readonly Column[]): [ReadonlySet<Column>, (column: Column) => void] {
  const [hidden, setHidden] = React.useState<ReadonlySet<Column>>(() => new Set())
  useEffectBeforePaint(() => {
    try {
      const stored: unknown = JSON.parse(window.localStorage.getItem(storageKey) ?? "[]")
      if (Array.isArray(stored)) setHidden(new Set(stored.filter((each): each is Column => (allowed as readonly unknown[]).includes(each))))
    } catch {
      // A hand-edited value leaves every column showing.
    }
  }, [allowed, storageKey])
  const toggle = React.useCallback(
    (column: Column) => {
      const next = new Set(hidden)
      if (next.has(column)) next.delete(column)
      else next.add(column)
      setHidden(next)
      window.localStorage.setItem(storageKey, JSON.stringify([...next]))
    },
    [hidden, storageKey]
  )
  return [hidden, toggle]
}
