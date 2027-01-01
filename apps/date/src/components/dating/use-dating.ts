import * as React from "react"

import { loadDatingDashboard, type DatingDashboard } from "@/lib/api/dating/dashboard"
import { datingErrorMessage } from "@/lib/dating/errors"
import type { AnyApp } from "@/lib/dating/options"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

import type { OpenPicture } from "./picture-dialog"
import { useVisiblePolling } from "./use-visible-polling"

/** While the phone or the AI is working, the dashboard looks again this often. */
const BUSY_EVERY_MS = 4_000
/** Otherwise, this often. */
const QUIET_EVERY_MS = 15_000

/** Everything the dashboard read, as it is now, and the one way to change it. */
export function useDatingStore(initial: DatingDashboard) {
  const [data, setData] = React.useState(initial)
  const [busy, setBusy] = React.useState<string | null>(null)
  /** What is read again with the dashboard: the open lead's card and chat, kept there by `useOpenLead`. */
  const alsoReadRef = React.useRef<(() => Promise<unknown>) | null>(null)

  const reload = React.useCallback(async () => {
    const [next] = await Promise.all([loadDatingDashboard(), alsoReadRef.current?.()])
    setData(next)
  }, [])

  /** A call whose answer the caller needs. An error is said in a toast, and the answer is null. */
  const fetchIt = React.useCallback(async <T,>(key: string, work: () => Promise<T>): Promise<T | null> => {
    setBusy(key)
    dismissErrorToast()
    try {
      return await work()
    } catch (error) {
      showErrorToast(datingErrorMessage(error))
      return null
    } finally {
      setBusy(null)
    }
  }, [])

  /** Does it and reads everything again. Resolves false when it was refused, which a toast has said. */
  const act = React.useCallback(
    async (key: string, work: () => Promise<unknown>): Promise<boolean> => {
      const done = await fetchIt(key, async () => {
        await work()
        await reload().catch(() => {})
        return true
      })
      return done !== null
    },
    [fetchIt, reload]
  )

  return { data, busy, reload, act, fetchIt, alsoReadRef }
}

export type DatingStore = ReturnType<typeof useDatingStore>

/** Reads the dashboard again while it is in view, often while something is under way. */
export function useLiveRefresh(reload: () => Promise<unknown>, active: boolean) {
  const failing = React.useRef(false)
  useVisiblePolling(
    React.useCallback(
      (live) =>
        reload().then(
          () => {
            failing.current = false
          },
          (error: unknown) => {
            // Said once, not every few seconds while the server is away.
            if (live() && !failing.current) showErrorToast(datingErrorMessage(error))
            failing.current = true
          }
        ),
      [reload]
    ),
    active ? BUSY_EVERY_MS : QUIET_EVERY_MS
  )
}

/** The dashboard as every part of it sees it: what was read, how to change it, and the places a button can lead to. */
export type Dating = Pick<DatingStore, "data" | "busy" | "reload" | "act" | "fetchIt"> & {
  openPicture: (picture: OpenPicture) => void
  /** Opens a lead beside its list. */
  openLead: (id: string, replace?: boolean) => void
  /** Opens Phone and profile, where a phone is paired. */
  openPhones: () => void
  /** Opens the left ⋮ at a tab, and one of its rows. */
  openMenu: (tab: "settings" | "you", row?: string) => void
  /** Opens an app's own settings in it and one of their rows, or the chat apps. */
  openAppSettings: (of: AnyApp | "chat-apps" | undefined, row?: string) => void
}

const Context = React.createContext<Dating | null>(null)
export const DatingProvider = Context.Provider

/** A dropdown stays as it was when it opened, so what is in one reads what is live from here. */
export function useDating(): Dating {
  const dating = React.useContext(Context)
  if (!dating) throw new Error("This belongs on the Dating dashboard.")
  return dating
}
