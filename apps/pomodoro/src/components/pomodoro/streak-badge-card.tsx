import * as React from "react"
import { Loader2Icon, RefreshCwIcon } from "lucide-react"

import { FieldLabel } from "@/components/ui/field-label"
import { CopyLinkButton } from "@/components/pomodoro/copy-link-button"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { InlineError } from "@/components/ui/inline-error"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  loadStreakBadge,
  turnOffStreakBadge,
  turnOnStreakBadge,
} from "@/lib/api/pomodoro/streak-badge"
import { browserTimezone } from "@/lib/pomodoro/timer"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/**
 * The streak badge's controls, on Settings → Profile.
 *
 * Off until turned on, and the address only exists while it is on. The
 * switch is the whole model: on writes a new secret address, off clears it
 * and the old address stops working. "New link" is the same pair in one
 * press, for a link that has been shared somewhere it should not have been.
 */
export default function StreakBadgeCard() {
  const [token, setToken] = React.useState<string | null>(null)
  const [loaded, setLoaded] = React.useState(false)
  // A failed read shows in the card with Try again, never a switch left grey
  // for good with no reason once the toast is gone.
  const [loadFailed, setLoadFailed] = React.useState(false)
  // Bumped by Try again, which runs the same read once more.
  const [attempt, setAttempt] = React.useState(0)
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    let live = true
    loadStreakBadge(browserTimezone())
      .then((result) => {
        if (!live) return
        setToken(result.token)
        setLoaded(true)
      })
      .catch(() => {
        if (live) setLoadFailed(true)
      })
    return () => {
      live = false
    }
  }, [attempt])

  const badgeUrl = token
    ? `${typeof window === "undefined" ? "" : window.location.origin}/badge/streak/${token}.svg`
    : ""

  // New link and switching off both break the old address wherever it is
  // embedded, so each asks first. Switching on breaks nothing.
  const [asking, setAsking] = React.useState<"new" | "off" | null>(null)

  const change = async (next: "on" | "off") => {
    setBusy(true)
    try {
      const result =
        next === "on"
          ? await turnOnStreakBadge(browserTimezone())
          : await turnOffStreakBadge()
      setToken(result.token)
    } catch {
      showErrorToast(
        next === "on"
          ? "The streak badge could not be turned on. Try again."
          : "The streak badge could not be turned off. Try again."
      )
    } finally {
      setBusy(false)
    }
  }

  if (loadFailed)
    return (
      <Card size="sm">
        <CardHeader>
          <CardTitle>Streak badge</CardTitle>
        </CardHeader>
        <CardContent>
          <ErrorRow
            message="Your streak badge settings could not be loaded."
            onRetry={() => {
              dismissErrorToast()
              setLoadFailed(false)
              setAttempt((count) => count + 1)
            }}
          />
        </CardContent>
      </Card>
    )

  return (
    <Card size="sm">
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={(open) => {
          if (!open) setAsking(null)
        }}
        loading={busy}
        title={
          asking === "new"
            ? "Make a new badge address?"
            : "Turn the streak badge off?"
        }
        description="The old address stops working everywhere you've put it, so the badge on your blog or Notion page goes blank until you paste the new one in."
        confirmLabel={asking === "new" ? "Make a new address" : "Turn it off"}
        onConfirm={async () => {
          await change(asking === "new" ? "on" : "off")
          setAsking(null)
        }}
      />
      <CardHeader>
        <CardTitle>Streak badge</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="flex items-center gap-2">
          <Switch
            id="streak-badge"
            checked={!!token}
            disabled={!loaded || busy}
            onCheckedChange={(next) =>
              next ? void change("on") : setAsking("off")
            }
          />
          <FieldLabel
            htmlFor="streak-badge"
            hint="Gives you a small image you can put on a blog or a Notion page. It shows your current streak and your display name, and nothing else about your account. Anyone with the address can see it, so treat it like a link to an unlisted page. Turning this off, or asking for a new link, stops the old one working."
          >
            Publish my streak at a secret address
          </FieldLabel>
        </div>

        {token ? (
          <>
            <div className="grid gap-2">
              <Label htmlFor="streak-badge-url">Badge address</Label>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  id="streak-badge-url"
                  className="min-w-0 flex-1"
                  readOnly
                  value={badgeUrl}
                  onFocus={(event) => event.currentTarget.select()}
                />
                {/* Keyed by the address so a new link never reads Copied. */}
                <CopyLinkButton key={badgeUrl} link={badgeUrl} />
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => setAsking("new")}
                >
                  <RefreshCwIcon aria-hidden="true" />
                  New link
                </Button>
              </div>
            </div>

            <div className="grid gap-2">
              <span className="text-sm font-medium">Preview</span>
              {/* Keyed by the address so a new link starts loading afresh. */}
              <BadgePreview key={badgeUrl} src={badgeUrl} />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="streak-badge-embed">To embed it</Label>
              <Input
                id="streak-badge-embed"
                className="font-mono text-xs"
                readOnly
                value={`<img src="${badgeUrl}" width="220" height="56" alt="focus streak">`}
                onFocus={(event) => event.currentTarget.select()}
              />
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  )
}

/**
 * The real address, drawn the way another site would draw it, so what is on
 * screen here is literally what a reader gets. While it loads, the badge's own
 * 220×56 frame holds a spinner. If it fails, a sentence says so instead of the
 * browser's broken-image glyph.
 */
function BadgePreview({ src }: { src: string }) {
  const [state, setState] = React.useState<"loading" | "ready" | "failed">(
    "loading"
  )

  if (state === "failed") {
    return (
      <InlineError>
        Your badge could not be drawn just now. The address above has not
        changed, so click New link only if this keeps happening.
      </InlineError>
    )
  }

  return (
    <div className="relative h-14 w-[220px]">
      {state === "loading" ? (
        <span
          role="status"
          aria-label="Drawing your badge"
          className="absolute inset-0 grid place-items-center rounded-md border"
        >
          <Loader2Icon
            className="size-4 animate-spin text-muted-foreground"
            aria-hidden="true"
          />
        </span>
      ) : null}
      <img
        src={src}
        width={220}
        height={56}
        alt="Your streak badge"
        className={cn(state === "loading" && "invisible")}
        onLoad={() => setState("ready")}
        onError={() => setState("failed")}
      />
    </div>
  )
}
