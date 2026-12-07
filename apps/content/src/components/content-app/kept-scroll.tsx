import * as React from "react"
import { useRouterState } from "@tanstack/react-router"

import { keptKey, readKept, useKeptOwner, writeKept } from "@/lib/content-app/kept-in-browser"

/**
 * A list in the middle comes back scrolled where it was left
 * (`workspace/docs/coming-back.md`; polish batch 2): the Projects list, a
 * project's Content grid, Promote's lists and the rest. The router keeps only
 * the page's own scroll, and these lists scroll inside their panel.
 *
 * It wraps the middle without a box of its own (`display: contents`) and
 * hears every scroll inside it, whichever element scrolls, keeping that
 * element's place in this window per address. A record opened on the right
 * (`open`, `draft`) is not part of the address here, so picking a row keeps
 * the list's place.
 *
 * Coming back, the place is put back as soon as the list is long enough to
 * hold it, which for a list that reads itself is once its rows arrive. A
 * scroll, a wheel or a key from the person first wins, and the wait ends
 * after a few seconds.
 */

type Place = { path: number[]; top: number }

const isPlace = (value: unknown): value is Place =>
  Boolean(value) &&
  typeof value === "object" &&
  Array.isArray((value as Place).path) &&
  (value as Place).path.every((each) => Number.isInteger(each) && each >= 0) &&
  typeof (value as Place).top === "number"

/** Keys that open a record beside the list rather than change the list. */
const RECORD_KEYS = new Set(["open", "draft", "account"])

const GIVE_UP_MS = 4000

function pathTo(root: Element, target: Element): number[] | null {
  const path: number[] = []
  let node: Element | null = target
  while (node && node !== root) {
    const parent: Element | null = node.parentElement
    if (!parent) return null
    path.unshift(Array.prototype.indexOf.call(parent.children, node))
    node = parent
  }
  return node === root ? path : null
}

function elementAt(root: Element, path: number[]): Element | null {
  let node: Element | null = root
  for (const index of path) node = node?.children[index] ?? null
  return node
}

export function KeptScroll({ children }: { children: React.ReactNode }) {
  const root = React.useRef<HTMLDivElement>(null)
  const owner = useKeptOwner()
  const address = useRouterState({
    select: (state) => {
      const search = Object.entries(state.location.search as Record<string, unknown>)
        .filter(([key, value]) => value !== undefined && !RECORD_KEYS.has(key))
        .sort(([a], [b]) => a.localeCompare(b))
      return `${state.location.pathname}?${JSON.stringify(search)}`
    },
  })
  const key = keptKey("scroll", owner, address)

  // Keeps the place of whatever scrolls, once a frame at most.
  React.useEffect(() => {
    const node = root.current
    if (!node) return
    let frame = 0
    const onScroll = (event: Event) => {
      const target = event.target
      if (!(target instanceof Element) || frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const path = pathTo(node, target)
        if (path) writeKept(key, { path, top: Math.round(target.scrollTop) } satisfies Place, "session")
      })
    }
    node.addEventListener("scroll", onScroll, { capture: true, passive: true })
    return () => {
      node.removeEventListener("scroll", onScroll, { capture: true })
      cancelAnimationFrame(frame)
    }
  }, [key])

  // Puts the place back on arriving at an address, once the list can hold it.
  React.useEffect(() => {
    const node = root.current
    const kept = readKept(key, isPlace, "session")
    if (!node || !kept || kept.top <= 0) return
    let done = false
    const stop = () => {
      done = true
      observer.disconnect()
      clearTimeout(timer)
      for (const type of ["wheel", "touchstart", "keydown", "pointerdown"] as const) node.removeEventListener(type, stop, true)
    }
    const tryPlace = () => {
      if (done) return
      const target = elementAt(node, kept.path)
      if (!(target instanceof HTMLElement) || target.scrollHeight - target.clientHeight < kept.top) return
      target.scrollTop = kept.top
      stop()
    }
    const observer = new MutationObserver(tryPlace)
    observer.observe(node, { childList: true, subtree: true })
    const timer = setTimeout(stop, GIVE_UP_MS)
    for (const type of ["wheel", "touchstart", "keydown", "pointerdown"] as const) node.addEventListener(type, stop, true)
    tryPlace()
    return stop
  }, [key])

  return (
    <div ref={root} className="contents">
      {children}
    </div>
  )
}
