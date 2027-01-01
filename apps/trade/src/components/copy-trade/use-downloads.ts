import * as React from "react"

import { loadDownloadsOf } from "@/lib/api/trade/copy-trade"
import { isOnItsWay, type TraderDownload } from "@/lib/copy-trade/download-status"
import type { TraderRow } from "@/lib/copy-trade/trader"

/** While a trader in the table is on its way, and while none is. */
const MOVING_MS = 3_000
const STILL_MS = 15_000
/** The figures of a wallet that has just arrived come with the whole list, which is read again at most this often. */
const LIST_MS = 30_000

/**
 * How the download of every trader in the table stands, kept up to date from
 * Trade's own database while the browser tab shows. When one finishes, the
 * list is read again for its figures. Nothing here asks Hyperliquid anything.
 */
export function useDownloads(rows: readonly TraderRow[], onFinished: () => unknown) {
  const [held, setHeld] = React.useState<{ rows: readonly TraderRow[]; news: Record<string, TraderDownload> }>({ rows, news: {} })
  if (held.rows !== rows) setHeld({ rows, news: {} })
  const news = held.rows === rows ? held.news : {}
  const statusOf = (row: TraderRow) => news[row.address] ?? row.download
  // One question holds 50 traders, so the ones being read now come first.
  const moving = rows
    .filter((row) => isOnItsWay(statusOf(row)))
    .sort((a, b) => Number(statusOf(b).state === "downloading") - Number(statusOf(a).state === "downloading"))
    .map((row) => row.address)

  const latest = React.useRef({ rows, moving, onFinished })
  React.useEffect(() => {
    latest.current = { rows, moving, onFinished }
  })
  const listReadAt = React.useRef(0)
  const arrived = React.useRef(false)
  const busy = moving.length > 0
  React.useEffect(() => {
    let stopped = false
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return
      const { rows: asked, moving: going, onFinished: readList } = latest.current
      loadDownloadsOf(going)
        .then((answer) => {
          if (stopped || latest.current.rows !== asked) return
          const here = new Set(asked.map((row) => row.address))
          const fresh = Object.fromEntries(Object.entries(answer).filter(([address]) => here.has(address)))
          if (Object.keys(fresh).length) {
            setHeld((now) => (now.rows === asked ? { rows: asked, news: { ...now.news, ...fresh } } : now))
          }
          if (going.some((address) => fresh[address] && !isOnItsWay(fresh[address]))) arrived.current = true
          if (arrived.current && Date.now() - listReadAt.current > LIST_MS) {
            arrived.current = false
            listReadAt.current = Date.now()
            readList()
          }
        })
        // The last answer stays, and the next one is seconds away.
        .catch(() => undefined)
    }, busy ? MOVING_MS : STILL_MS)
    return () => {
      stopped = true
      window.clearInterval(timer)
    }
  }, [busy])
  return statusOf
}
