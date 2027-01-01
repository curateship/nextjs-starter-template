import * as React from "react"
import { EyeIcon, EyeOffIcon, Loader2Icon } from "lucide-react"

import { CopyIconButton } from "@/components/content-app/copy-icon-button"
import { Hint } from "@/components/social/hint"
import { Button } from "@/components/ui/button"
import { useNow } from "@/components/video-assets/use-time-so-far"
import { useAsyncAction } from "@/lib/hooks/use-async-action"

/** A stored password behind the eye (Tyler, 29 Nov 2026: "After pressing the eye"), with Copy while it shows. */
export function StoredPassword({
  read,
  describeError,
  onGone,
}: {
  read: () => Promise<{ password: string | null }>
  describeError: (error: unknown) => string
  /** It was removed since the list was read. */
  onGone?: () => Promise<unknown>
}) {
  const [password, setPassword] = React.useState<string | null>(null)
  const [run, busy] = useAsyncAction(describeError)
  const words = password === null ? "Show the password" : "Hide the password"

  function toggle() {
    if (password !== null) return setPassword(null)
    void run(async () => {
      const stored = (await read()).password
      if (stored) setPassword(stored)
      else await onGone?.()
    })
  }

  return (
    <div className="flex min-w-0 items-center gap-1 text-sm">
      <span className="min-w-0 flex-1 font-mono wrap-anywhere">{password ?? "••••••••"}</span>
      {password ? <CopyIconButton text={password} label="Copy the password" failed="This browser would not copy. Select the password and copy it by hand." /> : null}
      <Hint label={words}>
        <Button type="button" variant="ghost" size="icon-sm" disabled={busy} onClick={toggle} aria-label={words}>
          {busy ? <Loader2Icon className="animate-spin" /> : password === null ? <EyeIcon /> : <EyeOffIcon />}
        </Button>
      </Hint>
    </div>
  )
}

/** An authenticator's six digits now, read again each time they run out. The secret itself never leaves the server. */
export function AuthenticatorCode({
  id,
  read,
  describeError,
}: {
  /** What it is the code of. Another one is read afresh. */
  id: string
  read: (id: string) => Promise<{ code: string; secondsLeft: number } | null>
  describeError: (error: unknown) => string
}) {
  const [code, setCode] = React.useState<{ code: string; secondsLeft: number; until: number } | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [tick, setTick] = React.useState(0)
  const now = useNow(code !== null)
  const readNow = React.useEffectEvent(read)
  const wordsOf = React.useEffectEvent(describeError)

  React.useEffect(() => {
    let live = true
    let timer: ReturnType<typeof setTimeout> | undefined
    readNow(id).then(
      (next) => {
        if (!live) return
        setCode(next ? { ...next, until: Date.now() + next.secondsLeft * 1000 } : null)
        setError(null)
        if (next) timer = setTimeout(() => setTick((count) => count + 1), next.secondsLeft * 1000 + 250)
      },
      (failure: unknown) => {
        if (live) setError(wordsOf(failure))
      }
    )
    return () => {
      live = false
      if (timer) clearTimeout(timer)
    }
  }, [id, tick])

  if (error) return <span className="text-destructive">{error}</span>
  if (!code) return <Loader2Icon className="size-4 animate-spin" />
  return (
    <span className="flex items-center gap-1 font-mono">
      {code.code}{" "}
      <span className="font-sans text-xs text-muted-foreground tabular-nums">
        {now === null ? code.secondsLeft : Math.max(0, Math.min(code.secondsLeft, Math.ceil((code.until - now) / 1000)))}s
      </span>
      <CopyIconButton text={code.code} label="Copy the code" failed="This browser would not copy. Select the code and copy it by hand." />
    </span>
  )
}
