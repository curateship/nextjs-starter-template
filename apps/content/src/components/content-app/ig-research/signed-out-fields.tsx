import * as React from "react"
import { Link } from "@tanstack/react-router"

import type { SaveStatus } from "@/components/shell/sticky-header/sticky-header"
import { FieldLabel } from "@/components/ui/field-label"
import { NumberField } from "@/components/ui/number-field"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getIgResearchErrorMessage, saveSignedOutPostsPerDayFn, saveSignedOutProxyFn, type SignedOutSettings } from "@/lib/api/content-app/ig-research"
import { proxyPicks } from "@/lib/browser/proxy-picks"
import { SIGNED_OUT_POSTS_PER_DAY } from "@/lib/content-app/ig-tracker/ig-tally"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

const SAVE_DELAY_MS = 700
const NO_PROXY = "none"

/**
 * IG Account Tracker's reads with no Instagram account
 * (`workspace/docs/ig-account-tracker.md`; Tyler, 24 Dec 2026: "i dont think
 * we need to add an account for it to track"): the proxy they go out through
 * and how many posts a day, at the top of Settings → Behaviour's Instagram
 * card. Each saves itself.
 */
export function SignedOutFields({
  value,
  onChange,
  onSaved,
  setSaveStatus,
}: {
  value: SignedOutSettings
  onChange: (next: SignedOutSettings) => void
  /** Reads the card again, for what today's reads now say. */
  onSaved: () => Promise<void>
  setSaveStatus: (status: SaveStatus) => void
}) {
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const saved = React.useRef(value.postsPerDay)
  React.useEffect(() => () => clearTimeout(timer.current), [])

  async function save(change: () => Promise<void>, back: SignedOutSettings) {
    setSaveStatus("saving")
    dismissErrorToast()
    try {
      await change()
      setSaveStatus("saved")
      await onSaved()
    } catch (failure) {
      setSaveStatus("idle")
      onChange(back)
      showErrorToast(getIgResearchErrorMessage(failure))
    }
  }

  function pickProxy(proxy: string) {
    onChange({ ...value, proxy })
    void save(() => saveSignedOutProxyFn(proxy), value)
  }

  async function savePosts(postsPerDay: number) {
    clearTimeout(timer.current)
    if (postsPerDay === saved.current) return
    await save(
      async () => {
        saved.current = await saveSignedOutPostsPerDayFn(postsPerDay)
      },
      { ...value, postsPerDay: saved.current }
    )
  }

  function changePosts(postsPerDay: number) {
    onChange({ ...value, postsPerDay })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void savePosts(postsPerDay), SAVE_DELAY_MS)
  }

  const picks = [{ value: NO_PROXY, label: "No proxy" }, ...proxyPicks(value.proxies, value.proxy)]
  // A picked proxy that was deleted is on the list no more, so the box asks for another.
  const picked = picks.some((pick) => pick.value === value.proxy) ? (value.proxy ?? "") : ""

  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <p className="text-sm font-medium">Read with no account</p>
        <p className="text-sm text-muted-foreground">
          IG Account Tracker reads public accounts with nobody signed in. It uses a reading account only for what Instagram hides that way.
        </p>
        <p className="text-xs text-muted-foreground tabular-nums">
          {value.postsToday} of {value.postsPerDay} posts today
        </p>
        {value.stoppedReason ? <p className="text-xs text-amber-700 dark:text-amber-400">{value.stoppedReason}</p> : null}
      </div>
      <div className="grid gap-2">
        <FieldLabel
          htmlFor="content-instagram-signed-out-proxy"
          hint="Which address Instagram sees. The live server's own address is refused, so there it needs a proxy. If the one picked goes Bad, expires or fails its test, these reads stop until you pick another."
        >
          Read Instagram through
        </FieldLabel>
        <Select value={picked} onValueChange={pickProxy}>
          <SelectTrigger id="content-instagram-signed-out-proxy" className="w-full sm:w-fit sm:min-w-64">
            <SelectValue placeholder="Pick a proxy" />
          </SelectTrigger>
          <SelectContent>
            {picks.map((pick) => (
              <SelectItem key={pick.value} value={pick.value}>
                {pick.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {value.proxies.length ? null : (
          <p className="text-sm text-muted-foreground">
            Add a proxy on the{" "}
            <Link to="/admin/anti-detect" search={{ section: "proxies" }} className="font-medium text-foreground underline underline-offset-2">
              Anti Detect dashboard&apos;s Proxies
            </Link>
            .
          </p>
        )}
      </div>
      <NumberField
        id="content-instagram-signed-out-posts-per-day"
        label="Posts a day read with no account"
        hint="The most IG Account Tracker opens in a day this way, counting each post and each page of a list. At the number it stops until midnight UTC. 500 is about 80 MB through the proxy. 0 switches it off, and the reading accounts read instead."
        value={value.postsPerDay}
        min={SIGNED_OUT_POSTS_PER_DAY.min}
        max={SIGNED_OUT_POSTS_PER_DAY.max}
        inputClassName="w-full sm:w-32"
        onChange={changePosts}
        onCommit={() => void savePosts(value.postsPerDay)}
      />
    </div>
  )
}
