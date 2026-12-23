import * as React from "react"
import { Link } from "@tanstack/react-router"
import { Loader2Icon } from "lucide-react"

import { CopyIconButton } from "@/components/content-app/copy-icon-button"
import { DetailNote, DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  buyNumber,
  cancelNumber,
  checkNumber,
  getNumbersErrorMessage,
  loadAccountNumber,
  loadNumber,
  quoteNumber,
  stopRenewingNumber,
  type NumberQuote,
  type NumberTargetInput,
  type NumberView,
} from "@/lib/api/phone-numbers"
import { numbersFailure, type NumbersFailure } from "@/lib/phone-numbers/failure"
import { countryName } from "@/lib/account-emails/mailbox"
import { formatTimeAgo } from "@/lib/format/format-time"
import {
  dollars,
  NUMBER_APP_LABELS,
  NUMBER_APPS,
  NUMBER_KIND_LABELS,
  NUMBER_KINDS,
  NUMBER_SERVICE_NAMES,
  NUMBER_STATUS_LABELS,
  NUMBER_TOP_UP_URLS,
  numberAppForNetwork,
  numberIsLive,
  numberWords,
  type NumberApp,
  type NumberKind,
} from "@/lib/phone-numbers/options"
import { showErrorToast } from "@/lib/toast/error-toast"

/** How often an open box asks about a number waiting for its code, and about a rental. */
const WAITING_CHECK_MS = 5_000
const RENTAL_CHECK_MS = 20_000

/**
 * Refusals about where the account runs, the account itself, or a missing key: no app or kind
 * changes them, so the box shows the sentence alone, without the two dropdowns.
 */
const REFUSED_WHATEVER_IS_PICKED = [
  "Pick a proxy for it first",
  "Pick where the account runs",
  "has its own SIM",
  "Important accounts run on a phone",
  "This account is retired",
  "Numbers are bought for",
  "Settings, Numbers",
]

/** A new choice of app or kind waits this long before the price is asked again. */
const QUOTE_DELAY_MS = 300

/**
 * The Get a number box (`workspace/docs/phone-numbers.md`): on a throwaway's
 * right panel and in the add-account window (Tyler, 14 Dec 2026: "Both").
 *
 * Before buying it shows the balance with Top up, the app, the country from
 * the proxy, One-time or Rent, and the price on the button. After, the number
 * with Copy, then the code large with Copy when it comes. While it waits, the
 * box asks the service every few seconds; the server's upkeep asks as well,
 * so closing the box loses nothing. A number is cancelled only by its Cancel
 * button (Tyler: "Only when I press Cancel").
 */
export function NumberBox({
  target,
  platform,
  numberId,
  where,
  onNumber,
}: {
  /** The account, the email in the making, or in the add-account window the profile or phone picked. */
  target: NumberTargetInput | null
  platform: string
  /** The number already on the account, or bought in this window. */
  numberId: string | null
  /** Whose proxy the country comes from, in words: "this account's proxy". */
  where: string
  /** Told about a number just bought, so the window can send it with Add account. */
  onNumber?: (number: NumberView) => void
}) {
  const [busy, setBusy] = React.useState<"" | "buy" | "cancel" | "stop">("")
  const accountId = target && "accountId" in target ? target.accountId : null
  const taskId = target && "emailTaskId" in target ? target.emailTaskId : null
  const holder = accountId ?? taskId
  // What the number was read for: an account's own number is read again when the account or its number changes.
  // In the add-account window nothing is read; the number is the one just bought.
  const readFor = holder && numberId ? `${holder}:${numberId}` : ""
  const [held, setHeld] = React.useState<{ readFor: string; number: NumberView | null } | null>(null)
  const loading = Boolean(readFor) && held?.readFor !== readFor
  const number = held && held.readFor === readFor ? held.number : null
  const setNumber = (next: NumberView | null) => setHeld({ readFor, number: next })

  React.useEffect(() => {
    if (!readFor || !numberId) return
    let live = true
    ;(accountId ? loadAccountNumber(accountId) : loadNumber(numberId)).then(
      (view) => {
        if (live) setHeld({ readFor, number: view })
      },
      () => {
        if (live) setHeld({ readFor, number: null })
      }
    )
    return () => {
      live = false
    }
  }, [readFor, accountId, numberId])

  // While a number waits for its code, or is rented, the open box asks about it.
  const waitingId = number && numberIsLive(number.status) ? number.id : null
  const gap = number?.status === "waiting" ? WAITING_CHECK_MS : RENTAL_CHECK_MS
  React.useEffect(() => {
    if (!waitingId) return
    let live = true
    const timer = setInterval(() => {
      checkNumber(waitingId).then(
        (view) => {
          if (live && view) setHeld((current) => (current ? { ...current, number: view } : { readFor: "", number: view }))
        },
        () => undefined
      )
    }, gap)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [waitingId, gap])

  /** True when the number was bought, so the form makes a new purchase key for the next one. */
  async function buy(app: NumberApp, kind: NumberKind, cents: number, purchaseKey: string): Promise<boolean> {
    if (!target) return false
    setBusy("buy")
    try {
      const view = await buyNumber({ target, app, kind, shownCents: cents, purchaseKey })
      setNumber(view)
      onNumber?.(view)
      return true
    } catch (error) {
      showErrorToast(getNumbersErrorMessage(error))
      return false
    } finally {
      setBusy("")
    }
  }

  async function cancel() {
    if (!number) return
    setBusy("cancel")
    try {
      const { refunded } = await cancelNumber(number.id)
      setNumber({ ...number, status: "cancelled" })
      if (!refunded) showErrorToast(`${NUMBER_SERVICE_NAMES[number.service]} did not say the money went back. Check its balance.`)
    } catch (error) {
      showErrorToast(getNumbersErrorMessage(error))
    } finally {
      setBusy("")
    }
  }

  async function stop() {
    if (!number) return
    setBusy("stop")
    try {
      await stopRenewingNumber(number.id)
      setNumber({ ...number, status: "ending", renewing: false })
    } catch (error) {
      showErrorToast(getNumbersErrorMessage(error))
    } finally {
      setBusy("")
    }
  }

  if (loading) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2Icon className="size-4 animate-spin" />
        Reading its number
      </p>
    )
  }

  return (
    <div className="grid gap-3">
      {number ? <NumberFacts number={number} busy={busy} onCancel={() => void cancel()} onStop={() => void stop()} /> : null}
      {/* A number that took a code stays the account's (Part 1); one that never got a code can be replaced. */}
      {number && (numberIsLive(number.status) || number.lastCode) ? null : (
        <BuyForm target={target} platform={platform} where={where} again={Boolean(number)} buying={busy === "buy"} onBuy={buy} />
      )}
    </div>
  )
}

/** The number, its code when one came, and its Cancel or Stop renewing. */
function NumberFacts({
  number,
  busy,
  onCancel,
  onStop,
}: {
  number: NumberView
  busy: "" | "buy" | "cancel" | "stop"
  onCancel: () => void
  onStop: () => void
}) {
  const typed = number.codeTypedTo === "browser" ? "Sent to its browser to be typed" : number.codeTypedTo === "phone" ? "Typed on the phone" : ""
  return (
    <div className="grid gap-2">
      <div className="divide-y overflow-hidden rounded-xl border bg-muted/50">
        <div className="flex min-h-11 items-center gap-3 px-3 py-1.5 text-sm">
          <span className="shrink-0 text-muted-foreground">Number</span>
          <span className="min-w-0 flex-1 text-right font-mono tabular-nums">{numberWords(number.digits)}</span>
          <CopyIconButton
            text={number.digits}
            label="Copy the number"
            failed="This browser would not copy. Select the number and copy it by hand."
          />
        </div>
        {number.lastCode ? (
          <div className="flex min-h-14 items-center gap-3 px-3 py-2 text-sm">
            <span className="shrink-0 text-muted-foreground">Code</span>
            <span className="flex min-w-0 flex-1 flex-col items-end">
              <span className="font-mono text-2xl tracking-widest tabular-nums">{number.lastCode}</span>
              <span className="text-xs text-muted-foreground">
                {[number.lastCodeAt ? `Came ${formatTimeAgo(new Date(number.lastCodeAt))}` : "", typed].filter(Boolean).join(". ")}
              </span>
            </span>
            <CopyIconButton
              text={number.lastCode}
              label="Copy the code"
              failed="This browser would not copy. Select the code and copy it by hand."
            />
          </div>
        ) : null}
      </div>
      <DetailRows>
        <DetailRow
          label="State"
          value={
            number.status === "waiting" ? (
              <span className="inline-flex items-center gap-1.5">
                <Loader2Icon className="size-3.5 animate-spin" />
                {NUMBER_STATUS_LABELS.waiting}
              </span>
            ) : (
              NUMBER_STATUS_LABELS[number.status]
            )
          }
        />
        <DetailRow label="From" value={`${countryName(number.country)}, ${NUMBER_SERVICE_NAMES[number.service]}`} />
        <DetailRow label={number.kind === "rented" ? "Paid so far" : "Cost"} value={dollars(number.costCents)} />
        {number.kind === "rented" && number.endsAt ? (
          <DetailRow label={number.status === "active" ? "Renews" : "Ends"} value={new Date(number.endsAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} />
        ) : null}
      </DetailRows>
      {number.status === "waiting" ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" disabled={busy !== ""} onClick={onCancel}>
            {busy === "cancel" ? <Loader2Icon className="animate-spin" /> : null}
            Cancel
          </Button>
          <span className="text-xs text-muted-foreground">Cancelling before a code comes puts the money back.</span>
        </div>
      ) : null}
      {number.kind === "rented" && number.status === "active" ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" disabled={busy !== ""} onClick={onStop}>
            {busy === "stop" ? <Loader2Icon className="animate-spin" /> : null}
            Stop renewing
          </Button>
          <span className="text-xs text-muted-foreground">It keeps taking texts to the end of its month.</span>
        </div>
      ) : null}
    </div>
  )
}

/** App, One-time or Rent, the country and the price, and the button that buys. */
function BuyForm({
  target,
  platform,
  where,
  again,
  buying,
  onBuy,
}: {
  target: NumberTargetInput | null
  platform: string
  where: string
  again: boolean
  buying: boolean
  onBuy: (app: NumberApp, kind: NumberKind, cents: number, purchaseKey: string) => Promise<boolean>
}) {
  const own = numberAppForNetwork(platform)
  // The app picked for this network; a change of network starts again from its own app.
  const [picked, setPicked] = React.useState<{ platform: string; app: NumberApp } | null>(null)
  const app: NumberApp = picked?.platform === platform ? picked.app : (own ?? "instagram")
  const setApp = (next: NumberApp) => setPicked({ platform, app: next })
  const [kind, setKind] = React.useState<NumberKind>("one_time")
  const key = target ? JSON.stringify(target) : ""
  // The price is kept with what it was asked for, so a stale answer is never shown for a new choice.
  const askedFor = `${key}|${app}|${kind}`
  // Try again asks for the same choice once more, so each go is told apart from the last.
  const [tries, setTries] = React.useState(0)
  const asking = `${askedFor}|${tries}`
  const [answer, setAnswer] = React.useState<{ askedFor: string; quote: NumberQuote | null; failure: NumbersFailure | null } | null>(null)
  const current = answer?.askedFor === asking ? answer : null
  const quote = current?.quote ?? null
  const failure = current?.failure ?? null
  const refusal = failure?.message ?? null
  const quoting = Boolean(key) && !current
  // One purchase key per price shown, kept until that purchase succeeds: a press repeated after a failure is the same order.
  const pending = React.useRef<{ asked: string; key: string } | null>(null)
  function press(price: number) {
    const asked = `${askedFor}|${price}`
    if (pending.current?.asked !== asked) pending.current = { asked, key: crypto.randomUUID() }
    void onBuy(app, kind, price, pending.current.key).then((bought) => {
      if (bought) pending.current = null
    })
  }

  React.useEffect(() => {
    if (!key) return
    let live = true
    const timer = setTimeout(() => {
      quoteNumber({ target: JSON.parse(key) as NumberTargetInput, app, kind }).then(
        (next) => {
          if (live) setAnswer({ askedFor: asking, quote: next, failure: null })
        },
        (error: unknown) => {
          if (live) setAnswer({ askedFor: asking, quote: null, failure: numbersFailure(error) })
        }
      )
    }, QUOTE_DELAY_MS)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [key, app, kind, asking])

  if (!target) return <DetailNote>Pick where it runs first. The number comes from that proxy&apos;s country.</DetailNote>
  // Until the first answer for this account comes, nothing is shown that the answer might take away:
  // a refusal shows its sentence alone, with no dropdowns or button.
  if (!answer?.askedFor.startsWith(`${key}|`)) return <LoadingRow label="Reading the price" />

  // Its own network first, then the rest (Numbers task, part 3).
  const apps = own ? [own, ...NUMBER_APPS.filter((one) => one !== own)] : [...NUMBER_APPS]
  const short = quote && quote.balanceCents !== null && quote.balanceCents < quote.priceCents
  return (
    <div className="grid gap-3">
      {quote ? (
        <p className="text-sm text-muted-foreground">
          {NUMBER_SERVICE_NAMES[quote.service]} balance{" "}
          <span className="text-foreground">{quote.balanceCents === null ? "not read" : dollars(quote.balanceCents)}</span>
          {" · "}
          <a href={NUMBER_TOP_UP_URLS[quote.service]} target="_blank" rel="noreferrer" className="font-medium text-foreground underline underline-offset-2">
            Top up
          </a>
        </p>
      ) : null}
      {/* One under the other: side by side they ran into each other on the narrow right panel. */}
      {refusal && REFUSED_WHATEVER_IS_PICKED.some((words) => refusal.includes(words)) ? null : (
      // Columns no wider than the panel, so a long choice is cut inside its own box.
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
          <Label htmlFor={`number-app-${key}`}>App</Label>
          <Select value={app} onValueChange={(value) => setApp(value as NumberApp)}>
            <SelectTrigger id={`number-app-${key}`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {apps.map((one) => (
                <SelectItem key={one} value={one}>
                  {NUMBER_APP_LABELS[one]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
          <Label htmlFor={`number-kind-${key}`}>Kind</Label>
          <Select value={kind} onValueChange={(value) => setKind(value as NumberKind)}>
            <SelectTrigger id={`number-kind-${key}`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {NUMBER_KINDS.map((one) => (
                <SelectItem key={one} value={one}>
                  {NUMBER_KIND_LABELS[one]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      )}
      {refusal ? (
        <DetailNote>
          {refusal}
          {refusal.includes("Settings, Numbers") ? (
            <>
              {" "}
              <Link to="/admin/settings/$tab" params={{ tab: "numbers" }} className="font-medium text-foreground underline underline-offset-2">
                Open Settings, Numbers
              </Link>
            </>
          ) : null}
        </DetailNote>
      ) : quote ? (
        <p className="text-sm text-muted-foreground">
          {countryName(quote.country)}, from {where}.
          {kind === "one_time" ? " One code, then the number is done." : " Yours for a month, and renews monthly until you stop it."}
          {short ? " The balance is under the price: top up first." : ""}
        </p>
      ) : null}
      {/* A read that failed is asked again from here, where before only a change of dropdown did it
          (Polish/18 Part 9). While it is read again the buy button below shows it, as for a new choice. */}
      {failure?.kind === "failed" ? (
        <div>
          <Button type="button" variant="outline" size="sm" onClick={() => setTries((count) => count + 1)}>
            Try again
          </Button>
        </div>
      ) : null}
      {/* Refused, the note says why and there is no button to press. */}
      {refusal ? null : (
      <div>
        <Button
          type="button"
          variant={again ? "outline" : "default"}
          disabled={buying || quoting}
          onClick={() => {
            if (quote) press(quote.priceCents)
          }}
        >
          {buying || quoting ? <Loader2Icon className="animate-spin" /> : null}
          {kind === "rented" ? "Rent" : again ? "Get a new number" : "Get a number"}
          {quote ? ` · ${dollars(quote.priceCents)}${kind === "rented" ? " a month" : ""}` : ""}
        </Button>
      </div>
      )}
    </div>
  )
}
