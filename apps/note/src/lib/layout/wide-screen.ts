import * as React from "react"
import { createIsomorphicFn } from "@tanstack/react-start"
import { getCookie } from "@tanstack/react-start/server"

import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"

/**
 * Whether this window is wide enough for a side-by-side layout — known before
 * the first render, on the server as well as in the browser.
 *
 * The server cannot measure a window it never sees. So the browser writes the
 * answer into a cookie, and both sides read that same cookie for the very first
 * render: they draw the same thing, React hydrates cleanly, and the layout is
 * already right in the frame the page appears in. The hook then measures the
 * window for real before the browser paints, which corrects a window resized
 * since and leaves the cookie ready for next time.
 *
 * A browser that has never been here has no cookie and gets the wide layout —
 * this is admin tooling, opened on a desktop far more often than on a phone.
 *
 * While something is full screen the answer holds still. Full screen makes a
 * narrow window as wide as the screen, and a layout that changed with it drew
 * its panels again from the start, which threw the playing video away and
 * ended full screen as it began (Tyler, 28 Dec 2026: "this wont open
 * fullscreen").
 */
const COOKIE_NAME = "custom-shell-wide"
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365
const WIDE_QUERY = "(min-width: 1280px)"
/** How long a window takes to slide back to its own size after full screen. */
const SETTLE_MS = 1000

const readWideCookie = createIsomorphicFn()
  .server(() => getCookie(COOKIE_NAME) !== "0")
  .client(
    () => !document.cookie.split("; ").some((entry) => entry === `${COOKIE_NAME}=0`)
  )

/**
 * The answer the server drew the page with. Parts of a page start up at
 * different moments, and the first to measure the window rewrites the cookie.
 * A later part that read it then drew something else than the server had, and
 * React threw that part away and drew it again. So the cookie as it was before
 * any of them measured is kept here. In the browser only: a server answers for
 * many people.
 */
let servedWide: boolean | undefined
const readServedWide = createIsomorphicFn()
  .server(readWideCookie)
  .client(() => (servedWide ??= readWideCookie()))

const neverChanges = () => () => {}

export function useWideScreen() {
  // True only while this part takes over what the server drew.
  const takingOver = React.useSyncExternalStore(neverChanges, () => false, () => true)
  const [wide, setWide] = React.useState(() => {
    const served = readServedWide()
    return takingOver ? served : readWideCookie()
  })

  useEffectBeforePaint(() => {
    const media = window.matchMedia(WIDE_QUERY)
    let settling: number | undefined
    const update = () => {
      if (document.fullscreenElement) return
      setWide(media.matches)
      // Only when it has actually changed. Left alone this rewrites, on every
      // single open, a cookie already saying the same thing.
      if (readWideCookie() === media.matches) return
      document.cookie = `${COOKIE_NAME}=${media.matches ? "1" : "0"}; path=/; max-age=${COOKIE_MAX_AGE}; SameSite=Lax`
    }
    // The window may have been moved or resized behind the full screen video.
    const onFullscreen = () => {
      window.clearTimeout(settling)
      if (!document.fullscreenElement) settling = window.setTimeout(update, SETTLE_MS)
    }
    update()
    media.addEventListener("change", update)
    document.addEventListener("fullscreenchange", onFullscreen)
    return () => {
      window.clearTimeout(settling)
      media.removeEventListener("change", update)
      document.removeEventListener("fullscreenchange", onFullscreen)
    }
  }, [])

  return wide
}

/**
 * Whether a three-panel dashboard has its list and the open record on screen
 * together right now. On a wide window it always does. Under 1280px it does
 * from 1000px, where `ThreePanels` stands the two side by side
 * (`min-[1000px]` in `src/components/shared/three-panels.tsx`), and under that
 * one panel shows at a time.
 *
 * For a click to ask, never for drawing: it measures the window as it is, so
 * the server has no answer to it.
 */
export function recordShowsBesideList() {
  return window.matchMedia("(min-width: 1000px)").matches
}
