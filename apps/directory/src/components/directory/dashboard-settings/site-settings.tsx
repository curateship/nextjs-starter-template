import * as React from "react"

import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { getDirectorySettingsErrorMessage } from "@/lib/api/directory/settings"
import { loadSiteSettings, type SiteSettings } from "@/lib/api/directory/site-settings"
import { useLoad } from "@/lib/hooks/use-load"
import { partOf, withPart, type Part } from "@/lib/directory/settings-part"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * Every setting of the eight dashboards, read in one call as a dashboard opens
 * and shared by everything on it: the rows of its ⋮, its lists' lines such as
 * "Claims are off", and the line that says its public page is off. Kept in
 * this tab, so the next dashboard's ⋮ shows what was just changed here.
 */
type SettingsStore = {
  /** Null until the first read. Never a guess, so nothing reads as off because it couldn't be read. */
  data: SiteSettings | null
  error: string | null
  retry: () => void
  /**
   * Shows `part` at once and saves it behind, one save at a time in the order
   * they were made. A refused one puts back what was there and throws, for a
   * form that says so itself (`useFormAutoSave`).
   */
  save: (part: Part<SiteSettings>, work: () => Promise<unknown>) => Promise<void>
  /** The same for a row: a refusal says why in a message. False when it was refused. */
  change: (part: Part<SiteSettings>, work: () => Promise<unknown>, message?: (error: unknown) => string) => Promise<boolean>
}

const Store = React.createContext<SettingsStore | null>(null)

export function SiteSettingsProvider({ children }: { children: React.ReactNode }) {
  const queue = React.useRef<Promise<unknown>>(Promise.resolve())
  const changes = React.useRef(0)
  const load = async () => {
    // A read that began before a change was saved would show the old answer, so it is read again.
    for (;;) {
      const at = changes.current
      await queue.current
      const fresh = await loadSiteSettings()
      if (at === changes.current) return fresh
    }
  }
  const read = useLoad(load, () => "The settings could not be read.", { remember: "directory-site-settings" })
  const { data, error, retry, setData } = read
  const latest = React.useRef(data)
  React.useEffect(() => {
    latest.current = data
  }, [data])

  const set = React.useCallback((part: Part<SiteSettings>) => setData((now) => now && withPart<SiteSettings>(now, part)), [setData])
  const save = React.useCallback(
    async (part: Part<SiteSettings>, work: () => Promise<unknown>) => {
      const before = latest.current && partOf<SiteSettings>(latest.current, part)
      set(part)
      changes.current += 1
      const run = queue.current.then(work)
      queue.current = run.catch(() => undefined)
      try {
        await run
      } catch (refused) {
        if (before) set(before)
        throw refused
      }
    },
    [set]
  )
  const change = React.useCallback(
    async (part: Part<SiteSettings>, work: () => Promise<unknown>, message = getDirectorySettingsErrorMessage as (error: unknown) => string) => {
      try {
        await save(part, work)
        return true
      } catch (refused) {
        showErrorToast(message(refused))
        return false
      }
    },
    [save]
  )
  const store = React.useMemo(() => ({ data, error, retry, save, change }), [data, error, retry, save, change])
  return <Store.Provider value={store}>{children}</Store.Provider>
}

export function useSiteSettings(): SettingsStore {
  const store = React.useContext(Store)
  if (!store) throw new Error("This needs SiteSettingsProvider above it.")
  return store
}

/** A dashboard's own rows, once the settings are read. When the read fails it says so, with Try again. */
export function SettingRows({ children }: { children: (settings: SiteSettings) => React.ReactNode }) {
  const { data, error, retry } = useSiteSettings()
  return (
    <>
      {error ? <ErrorRow message={error} onRetry={retry} className="p-1.5" /> : null}
      {data ? children(data) : error ? null : <LoadingRow label="Reading the settings…" />}
    </>
  )
}

/** The toggles under them. They wait for the same read, and `SettingRows` has said so already. */
export function SettingToggles({ children }: { children: (settings: SiteSettings) => React.ReactNode }) {
  const { data } = useSiteSettings()
  return data ? children(data) : null
}
