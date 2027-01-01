import * as React from "react"

import {
  clearDrawings,
  deleteDrawing,
  getDrawingAlertErrorMessage,
  getDrawingsErrorMessage,
  getDrawingsLoadErrorMessage,
  loadDrawings,
  saveDrawing,
  setDrawingAlert,
  setDrawingAlertBuffer,
  setDrawingAlertRules,
  setDrawingAlertExpiry,
} from "@/lib/api/trade/drawings"
import type { CandleInterval } from "@/lib/protocols/contracts"
import { showErrorToast } from "@/lib/toast/error-toast"
import { onDrawingsCleared } from "@/lib/trade/drawings-cleared"
import { priceAlertDirection } from "@/lib/trade/price-alerts"
import {
  bufferedAlert,
  type DrawingExpiry,
  DEFAULT_DRAWING_BUFFER_PCT,
  DRAWING_ALERT_NO_PRICE,
  drawingAlertArmed,
  extendedRight,
  priceAtTime,
  rearmedAlert,
  ruledAlert,
  type Drawing,
  type DrawingShape,
} from "@/lib/trade/drawings"

/** Which tool the pointer is holding, or none. */
export type PaintTool = DrawingShape["kind"]

const NONE: Drawing[] = []

/**
 * Stamp every line the change added, replaced or removed with the time of
 * the change. Compared by identity: a line the change left alone is the same
 * object, and one it touched is a new one.
 */
function noteTouched(
  touchedAt: Map<string, number>,
  before: readonly Drawing[],
  after: readonly Drawing[]
) {
  const now = Date.now()
  for (const drawing of after) {
    if (!before.includes(drawing)) touchedAt.set(drawing.id, now)
  }
  for (const drawing of before) {
    if (!after.includes(drawing)) touchedAt.set(drawing.id, now)
  }
}

/**
 * The drawings on one market, and the tool in hand.
 *
 * Everything here is about drawings; nothing here is about the chart. The
 * chart is handed shapes to draw and reports where the pointer was — it never
 * learns that a level is a level, and this file never learns how a chart is
 * built. That seam is the whole point of the paint tools being their own
 * module.
 *
 * Saving is optimistic and reverted on failure, the way starring a market is:
 * a line appears the instant it is drawn, and a save that does not land takes
 * it back rather than leaving a line that is not really there.
 */
export function useChartDrawings(
  marketKey: string | null,
  initial?: {
    marketKey: string | null
    rows: Drawing[]
    error: string | null
  },
  /** Told after a line's alert has been switched on or off and saved. */
  onAlertChange?: () => void,
  /** The buffer a line with no earlier alert starts with. */
  defaultBuffer: number | null = DEFAULT_DRAWING_BUFFER_PCT,
  /** Told after a buffer saves, so the next line starts with the same value. */
  onBufferPreference?: (buffer: number | null) => void,
  defaultAlertOn = true,
  onAlertPreference?: (on: boolean) => void
) {
  // Tagged with the market it belongs to, so an answer that lands after
  // another market was picked is dropped rather than drawn on the wrong chart.
  const [answer, setAnswer] = React.useState<{
    key: string
    drawings: Drawing[]
  } | null>(() =>
    marketKey && initial?.marketKey === marketKey
      ? { key: marketKey, drawings: initial.rows }
      : null
  )
  const [attempt, setAttempt] = React.useState(0)
  const [tool, setTool] = React.useState<PaintTool | null>(null)
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const showedInitialError = React.useRef(false)
  const handledInitial = React.useRef(false)
  // The buffer field appears with the optimistic alert. If somebody types in
  // it straight away, its write must wait until that alert exists in storage.
  const pendingAlertSaves = React.useRef(new Map<string, Promise<boolean>>())
  // When each line was last changed on this screen, so a read that was
  // already on its way when the change was made cannot put the old copy back.
  const touchedAt = React.useRef(new Map<string, number>())
  // When the left ⋮ last cleared every market, 0 for never.
  const clearedAt = React.useRef(0)

  React.useEffect(
    () =>
      onDrawingsCleared(() => {
        clearedAt.current = Date.now()
        setSelectedId(null)
        setAttempt((count) => count + 1)
      }),
    []
  )

  const drawings = answer && answer.key === marketKey ? answer.drawings : NONE

  React.useEffect(() => {
    if (!marketKey) return
    if (
      !handledInitial.current &&
      attempt === 0 &&
      initial?.marketKey === marketKey
    ) {
      handledInitial.current = true
      if (initial.error && !showedInitialError.current) {
        showedInitialError.current = true
        showErrorToast(initial.error, {
          label: "Try again",
          onClick: () => setAttempt((count) => count + 1),
        })
      }
      return
    }
    let stale = false
    const startedAt = Date.now()
    loadDrawings(marketKey)
      .then((result) => {
        if (stale) return
        // Merged rather than replaced: the database is a long way off, so a
        // line can be drawn before this answer lands, and a first draw that
        // silently disappeared a second later would be the worst kind of bug.
        // The same goes for a line changed meanwhile: the window opening
        // asks for this read, and a switch flipped in the half second before
        // the answer lands must not be flipped back by it. The answer was
        // read before the change was saved, so the copy here is the newer one.
        setAnswer((current) => {
          const local = current?.key === marketKey ? current.drawings : NONE
          const changedMeanwhile = (id: string) =>
            (touchedAt.current.get(id) ?? 0) >= startedAt
          const fromServer = result.drawings.flatMap((saved) => {
            if (!changedMeanwhile(saved.id)) return [saved]
            const mine = local.find((candidate) => candidate.id === saved.id)
            // Deleted meanwhile: it stays deleted.
            return mine ? [mine] : []
          })
          const drawnMeanwhile = local.filter(
            (candidate) =>
              !result.drawings.some((saved) => saved.id === candidate.id) &&
              // After a clear, a line left from before it is one that went.
              (touchedAt.current.get(candidate.id) ?? 0) >= clearedAt.current
          )
          return {
            key: marketKey,
            drawings: [...fromServer, ...drawnMeanwhile],
          }
        })
      })
      .catch((error: unknown) => {
        if (stale) return
        // The chart itself is fine — only the lines on it are missing — so
        // this is said in a toast with a way to try again rather than by
        // replacing the chart with a banner.
        setAnswer({ key: marketKey, drawings: [] })
        showErrorToast(getDrawingsLoadErrorMessage(error), {
          label: "Try again",
          onClick: () => setAttempt((count) => count + 1),
        })
      })
    return () => {
      stale = true
    }
  }, [marketKey, attempt, initial])

  // A tool in hand and a picked line both belong to the market on screen.
  // Cleared during the render that brings the new market in, so the toolbar
  // never shows a bin for a line that is no longer there.
  const [lastKey, setLastKey] = React.useState(marketKey)
  if (marketKey !== lastKey) {
    setLastKey(marketKey)
    setTool(null)
    setSelectedId(null)
  }

  /**
   * Change the list, but only while the same market is still on screen — a
   * revert must never land on the market somebody switched to meanwhile.
   *
   * The one exception is the very first change, before any answer has come
   * back at all: that is a line drawn while the load was still in flight, and
   * it starts the list rather than being thrown away. The load above then
   * merges rather than replaces, so it survives.
   */
  const revise = React.useCallback(
    (key: string, change: (current: Drawing[]) => Drawing[]) => {
      setAnswer((current) => {
        if (current === null || current.key === key) {
          const before = current?.drawings ?? NONE
          const after = change(before)
          noteTouched(touchedAt.current, before, after)
          return { key, drawings: after }
        }
        return current
      })
    },
    []
  )

  const put = React.useCallback(
    async (key: string, drawing: Drawing) => {
      try {
        await saveDrawing(key, drawing)
        return true
      } catch (error) {
        revise(key, (current) =>
          current.filter((candidate) => candidate.id !== drawing.id)
        )
        showErrorToast(getDrawingsErrorMessage(error))
        return false
      }
    },
    [revise]
  )

  /** Draw a new one, then enable its alert using the remembered choice. */
  const create = React.useCallback(
    (shape: DrawingShape, currentPrice: number | null = null) => {
      if (!marketKey) return
      const key = marketKey
      const now = Date.now()
      const linePrice = priceAtTime(shape, now)
      const wantsAlert = defaultAlertOn && shape.kind !== "fib"
      const canAlert = wantsAlert && linePrice !== null && currentPrice !== null
      const drawing: Drawing = {
        id: crypto.randomUUID(),
        shape: canAlert ? extendedRight(shape) : shape,
        alert: canAlert
          ? bufferedAlert(
              {
                direction: priceAlertDirection(linePrice, currentPrice),
                armedAt: now,
                firedAt: null,
              },
              defaultBuffer
            )
          : null,
      }
      revise(key, (current) => [...current, drawing])
      setSelectedId(drawing.id)
      setTool(null)
      const request = put(key, drawing).then(async (saved) => {
        if (!saved) return false
        if (!wantsAlert) return true
        if (!canAlert) {
          showErrorToast(
            getDrawingAlertErrorMessage(new Error(DRAWING_ALERT_NO_PRICE))
          )
          return false
        }
        try {
          const savedDrawing = await setDrawingAlert(
            drawing.id,
            true,
            currentPrice,
            defaultBuffer
          )
          revise(key, (current) =>
            current.map((candidate) =>
              candidate.id === drawing.id
                ? { ...candidate, alert: savedDrawing.alert }
                : candidate
            )
          )
          onAlertChange?.()
          return true
        } catch (error) {
          revise(key, (current) =>
            current.map((candidate) =>
              candidate.id === drawing.id
                ? { ...candidate, alert: null }
                : candidate
            )
          )
          showErrorToast(getDrawingAlertErrorMessage(error))
          return false
        }
      })
      pendingAlertSaves.current.set(drawing.id, request)
      void request.finally(() => {
        if (pendingAlertSaves.current.get(drawing.id) === request) {
          pendingAlertSaves.current.delete(drawing.id)
        }
      })
    },
    [marketKey, put, revise, defaultAlertOn, defaultBuffer, onAlertChange]
  )

  /** Take in a line the server has already saved, and pick it out. */
  const adopt = React.useCallback(
    (key: string, drawing: Drawing) => {
      revise(key, (current) => [...current, drawing])
      setSelectedId(drawing.id)
      if (drawing.alert) onAlertChange?.()
    },
    [revise, onAlertChange]
  )

  /**
   * Where a line ended up after being dragged. The live price goes with it
   * only when the line carries an armed alert, which then points itself at
   * the price again; every other move is the one write it always was.
   */
  const move = React.useCallback(
    (id: string, shape: DrawingShape, currentPrice: number | null = null) => {
      if (!marketKey) return
      const key = marketKey
      const previous = drawings.find((candidate) => candidate.id === id)
      if (!previous) return
      revise(key, (current) =>
        current.map((candidate) =>
          candidate.id === id ? { ...candidate, shape } : candidate
        )
      )
      Promise.resolve(pendingAlertSaves.current.get(id))
        .then(() =>
          saveDrawing(
            key,
            { id, shape },
            drawingAlertArmed(previous.alert) ? currentPrice : null
          )
        )
        .catch((error: unknown) => {
          revise(key, (current) =>
            current.map((candidate) =>
              candidate.id === id ? previous : candidate
            )
          )
          showErrorToast(getDrawingsErrorMessage(error))
        })
    },
    [drawings, marketKey, revise]
  )

  /**
   * Switch a line's alert on or off. The switch flips at once, with the
   * direction worked out here the same way the server will, and the server's
   * answer replaces it; a refused save puts the switch back and says why.
   * Switching on also draws a trendline on to the right edge, the same way
   * the server does, so the two never disagree about the line's shape.
   */
  const setAlert = React.useCallback(
    (id: string, on: boolean, currentPrice: number | null) => {
      if (!marketKey) return
      const key = marketKey
      const previous = drawings.find((candidate) => candidate.id === id)
      if (!previous) return
      const now = Date.now()
      const linePrice = priceAtTime(previous.shape, now)
      const guess =
        on && linePrice !== null && currentPrice !== null
          ? rearmedAlert(
              {
                direction: priceAlertDirection(linePrice, currentPrice),
                armedAt: now,
                firedAt: null,
              },
              previous.alert,
              defaultBuffer
            )
          : null
      const shape = guess ? extendedRight(previous.shape) : previous.shape
      revise(key, (current) =>
        current.map((candidate) =>
          candidate.id === id
            ? { ...candidate, shape, alert: guess }
            : candidate
        )
      )
      const request = Promise.resolve(pendingAlertSaves.current.get(id))
        .then(() => setDrawingAlert(id, on, currentPrice, defaultBuffer))
        .then((saved) => {
          revise(key, (current) =>
            current.map((candidate) =>
              candidate.id === id
                ? { ...candidate, shape: saved.shape, alert: saved.alert }
                : candidate
            )
          )
          onAlertChange?.()
          onAlertPreference?.(on)
          return true
        })
        .catch((error: unknown) => {
          revise(key, (current) =>
            current.map((candidate) =>
              candidate.id === id ? previous : candidate
            )
          )
          showErrorToast(getDrawingAlertErrorMessage(error))
          return false
        })
      pendingAlertSaves.current.set(id, request)
      void request.finally(() => {
        if (pendingAlertSaves.current.get(id) === request) {
          pendingAlertSaves.current.delete(id)
        }
      })
    },
    [
      drawings,
      marketKey,
      revise,
      onAlertChange,
      defaultBuffer,
      onAlertPreference,
    ]
  )

  /**
   * Set or clear how far past the line an armed alert waits, as a percentage.
   * The number shows at once and the server's answer replaces it; a refused
   * save puts the old one back and says why.
   */
  const setBuffer = React.useCallback(
    (id: string, buffer: number | null) => {
      if (!marketKey) return
      const key = marketKey
      const previous = drawings.find((candidate) => candidate.id === id)
      if (!previous?.alert) return
      const guess = bufferedAlert(previous.alert, buffer)
      revise(key, (current) =>
        current.map((candidate) =>
          candidate.id === id ? { ...candidate, alert: guess } : candidate
        )
      )
      void (async () => {
        const alertSaved = await pendingAlertSaves.current.get(id)
        if (alertSaved === false) return
        try {
          const saved = await setDrawingAlertBuffer(id, buffer)
          revise(key, (current) =>
            current.map((candidate) =>
              candidate.id === id
                ? { ...candidate, shape: saved.shape, alert: saved.alert }
                : candidate
            )
          )
          onBufferPreference?.(buffer)
          onAlertChange?.()
        } catch (error) {
          revise(key, (current) =>
            current.map((candidate) =>
              candidate.id === id ? previous : candidate
            )
          )
          showErrorToast(getDrawingAlertErrorMessage(error))
        }
      })()
    },
    [drawings, marketKey, revise, onAlertChange, onBufferPreference]
  )

  /** Save expiry after the initial alert exists, then show the server answer. */
  const setExpiry = React.useCallback(
    async (id: string, expiry: DrawingExpiry) => {
      if (!marketKey) return false
      const key = marketKey
      if ((await pendingAlertSaves.current.get(id)) === false) return false
      try {
        const saved = await setDrawingAlertExpiry(id, expiry)
        revise(key, (current) =>
          current.map((candidate) => (candidate.id === id ? saved : candidate))
        )
        onAlertChange?.()
        return true
      } catch (error) {
        showErrorToast(getDrawingAlertErrorMessage(error))
        return false
      }
    },
    [marketKey, revise, onAlertChange]
  )

  /**
   * Set or clear what an armed alert waits for: a finished candle on a
   * timeframe, and the volume that candle has to carry. Shown at once and
   * replaced by the server's answer; a refused save puts the old rule back
   * and says why.
   *
   * The same shape as `setBuffer`, including waiting on the arming save: a
   * rule sent while the switch's own write is still in the air would be
   * refused as not-armed, because the alert does not exist yet.
   */
  const setRules = React.useCallback(
    (
      id: string,
      rules: {
        closeInterval: CandleInterval | null
        volumeMultiple: number | null
        retest?: boolean
      }
    ) => {
      if (!marketKey) return
      const key = marketKey
      const previous = drawings.find((candidate) => candidate.id === id)
      if (!previous?.alert) return
      const guess = ruledAlert(previous.alert, rules)
      revise(key, (current) =>
        current.map((candidate) =>
          candidate.id === id ? { ...candidate, alert: guess } : candidate
        )
      )
      void (async () => {
        const alertSaved = await pendingAlertSaves.current.get(id)
        if (alertSaved === false) return
        try {
          const saved = await setDrawingAlertRules(id, rules)
          revise(key, (current) =>
            current.map((candidate) =>
              candidate.id === id
                ? { ...candidate, shape: saved.shape, alert: saved.alert }
                : candidate
            )
          )
          onAlertChange?.()
        } catch (error) {
          revise(key, (current) =>
            current.map((candidate) =>
              candidate.id === id ? previous : candidate
            )
          )
          showErrorToast(getDrawingAlertErrorMessage(error))
        }
      })()
    },
    [drawings, marketKey, revise, onAlertChange]
  )

  /**
   * Read this market's lines again. The popover asks for this as it opens,
   * because an alert fires in the engine and the chart only hears about it by
   * asking; without this the switch could read on for a line that already
   * rang the bell.
   */
  const refresh = React.useCallback(() => {
    setAttempt((count) => count + 1)
  }, [])

  /** Throw one away at once, restoring it only if the delete fails. */
  const remove = React.useCallback(
    (id: string) => {
      if (!marketKey) return
      const key = marketKey
      const removed = drawings.find((candidate) => candidate.id === id)
      if (!removed) return
      revise(key, (current) =>
        current.filter((candidate) => candidate.id !== id)
      )
      setSelectedId((current) => (current === id ? null : current))
      Promise.resolve(pendingAlertSaves.current.get(id))
        .then(() => deleteDrawing(id))
        .catch((error: unknown) => {
          revise(key, (current) => [...current, removed])
          showErrorToast(getDrawingsErrorMessage(error))
        })
    },
    [drawings, marketKey, revise]
  )

  /**
   * Clear this market's chart. One request, not one per line: a loop can stop
   * half way with nothing to say about it, and it only knows about the lines
   * this screen happens to be showing.
   *
   * There is no Undo on this one — the question is asked before it runs
   * instead, which is the right way round for something that takes everything.
   */
  const clearAll = React.useCallback(async () => {
    if (!marketKey) return
    const key = marketKey
    const previous = drawings
    if (previous.length === 0) return
    revise(key, () => [])
    setSelectedId(null)
    try {
      await Promise.all(
        previous.map(({ id }) => pendingAlertSaves.current.get(id))
      )
      await clearDrawings(key)
    } catch (error) {
      revise(key, () => previous)
      showErrorToast(getDrawingsErrorMessage(error))
    }
  }, [drawings, marketKey, revise])

  // Escape puts the tool down, and puts the picked line back if there is no
  // tool in hand. A window listener because neither the chart nor a line
  // drawn on it is necessarily what the keyboard is pointed at — clicking a
  // line leaves the focus wherever it was.
  React.useEffect(() => {
    if (!tool && !selectedId) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      // An open window over a line takes the Escape for itself and marks it
      // handled. The line then stays picked, with the keyboard back on it.
      if (event.defaultPrevented) return
      if (tool) setTool(null)
      else setSelectedId(null)
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [selectedId, tool])

  // Pressing anywhere that is not a line and not the tool rail lets the
  // picked line go. The chart's own canvas swallows those presses — the layer
  // above it deliberately lets them through — so this listens on the document
  // rather than waiting for an event that never arrives.
  React.useEffect(() => {
    if (!selectedId) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target
      if (
        target instanceof Element &&
        target.closest("[data-chart-paint]") !== null
      ) {
        return
      }
      setSelectedId(null)
    }
    document.addEventListener("pointerdown", onPointerDown)
    return () => document.removeEventListener("pointerdown", onPointerDown)
  }, [selectedId])

  return {
    drawings,
    tool,
    setTool,
    selectedId,
    setSelectedId,
    create,
    adopt,
    move,
    remove,
    setAlert,
    setBuffer,
    setRules,
    setExpiry,
    refresh,
    clearAll,
  }
}
