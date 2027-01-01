import * as React from "react"
import { ChevronRightIcon, Loader2Icon } from "lucide-react"

import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  acceptCopyNote,
  changeCopyTo,
  getCopyTradeErrorMessage,
  loadCopyChoices,
  startCopyOf,
  stopCopy,
  type CopyChoices,
} from "@/lib/api/trade/copy-trade"
import type { CopyListRow, CopyWallet } from "@/lib/copy-trade/copies"
import {
  COIN_CHOICE_LABELS,
  COIN_CHOICES,
  copyChoicesOf,
  copyFormOf,
  newCopyForm,
  typedNumber,
  type CoinChoice,
  type CopyForm,
} from "@/lib/copy-trade/copy-form"
import { hearingWords, type Hearing } from "@/lib/copy-trade/listen-state"
import { traderName } from "@/lib/copy-trade/trader-names"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import {
  allowanceWords,
  COPY_SIDE_LABELS,
  COPY_SIDES,
  copySettingsProblem,
  type CopySide,
} from "@/lib/trade/copy/copy-rules"
import { cn } from "@/lib/utils"

/**
 * The Copy dropdown and the two that change a running copy. Each is a
 * footer action's own view, so it opens from its button or inside the ⋮.
 */

/** What a first copy starts with (`workspace/docs/copy-trade/copying.md`). */
const NOTES = [
  "This is not advice. Nobody at Trade picks traders for you.",
  "Copies can lose money, as much as the trader loses and sometimes more.",
  "Your copies fill a few seconds later and at different prices, so what you make will not match what they make.",
]

/** Copy: three notes before the first one ever, then the wallet and the amounts. */
export function CopyTraderView({
  dropdown,
  address,
  name,
  onStarted,
}: {
  dropdown: ActionView
  address: string
  name: string
  onStarted: () => Promise<unknown>
}) {
  const { data, error, retry } = useLoad(() => loadCopyChoices(address), getCopyTradeErrorMessage)
  const [accepted, setAccepted] = React.useState(false)
  const [run, busy] = useAsyncAction(getCopyTradeErrorMessage)
  const title = `Copy ${name}`

  if (!data) {
    return (
      <DropdownView title={title} back={dropdown.back} onLeave={dropdown.onLeave}>
        {error ? <ErrorRow message={error} onRetry={retry} /> : <LoadingRow label="Reading your wallets" />}
      </DropdownView>
    )
  }
  if (!data.consented && !accepted) {
    return (
      <DropdownView
        title="Before your first copy"
        back={dropdown.back}
        busy={busy}
        onLeave={dropdown.onLeave}
        onSubmit={() =>
          void run(async () => {
            await acceptCopyNote()
            setAccepted(true)
          })
        }
        footer={<FormButtons submitLabel="I understand" busy={busy} onCancel={dropdown.onLeave} />}
      >
        {NOTES.map((note) => (
          <p key={note} className="text-sm">
            {note}
          </p>
        ))}
      </DropdownView>
    )
  }
  return (
    <CopyForms
      dropdown={dropdown}
      title={title}
      submitLabel="Start copying"
      start={newCopyForm(data.defaults, data.wallets)}
      wallets={data.wallets}
      hearing={data.hearing}
      linked={data.linked}
      onSend={async (choices) => {
        await startCopyOf(address, choices)
        await onStarted()
      }}
    />
  )
}

/** Change settings: the same boxes for a running copy. Nothing changes until Save changes. */
export function ChangeCopyView({
  dropdown,
  copy,
  onSaved,
}: {
  dropdown: ActionView
  copy: CopyListRow
  onSaved: () => Promise<unknown>
}) {
  return (
    <CopyForms
      dropdown={dropdown}
      title="Change settings"
      submitLabel="Save changes"
      start={copyFormOf(copy.settings)}
      keeps={copy.walletLabel}
      onSend={async (choices) => {
        await changeCopyTo(copy.id, choices)
        await onSaved()
      }}
    />
  )
}

type Page = "main" | "trades" | "limits"

/** Which page holds the box a send was refused for. */
const PAGE_OF: Partial<Record<keyof CopyChoices, Page>> = {
  side: "trades",
  minTraderUsd: "trades",
  coins: "trades",
  coinsOut: "trades",
  maxLeverage: "limits",
  priceAllowance: "limits",
  lossLimitUsd: "limits",
}

function CopyForms({
  dropdown,
  title,
  submitLabel,
  start: first,
  wallets,
  keeps,
  hearing = "hearing",
  linked = 0,
  onSend,
}: {
  dropdown: ActionView
  title: string
  submitLabel: string
  start: CopyForm
  /** Left out for a running copy, which keeps its wallet. */
  wallets?: readonly CopyWallet[]
  /** The wallet a running copy keeps. */
  keeps?: string
  hearing?: Hearing
  linked?: number
  onSend: (choices: CopyChoices) => Promise<unknown>
}) {
  const id = React.useId()
  const [start] = React.useState(first)
  const [form, setForm] = React.useState(first)
  const [page, setPage] = React.useState<Page>("main")
  const [wrong, setWrong] = React.useState<keyof CopyChoices | null>(null)
  const [run, busy] = useAsyncAction(getCopyTradeErrorMessage)
  const dirty = JSON.stringify(form) !== JSON.stringify(start)
  const update = (change: Partial<CopyForm>) => {
    setWrong(null)
    setForm((current) => ({ ...current, ...change }))
  }
  const wallet = wallets?.find((one) => one.id === form.walletId)

  // Going back puts the keyboard on the row the page came from.
  const mainRef = React.useRef<HTMLDivElement>(null)
  const cameFrom = React.useRef<Page | null>(null)
  React.useEffect(() => {
    if (page !== "main") cameFrom.current = page
    else if (cameFrom.current) {
      mainRef.current?.querySelector<HTMLElement>(`[data-page="${cameFrom.current}"]`)?.focus()
      cameFrom.current = null
    }
  }, [page])

  const refuse = (field: keyof CopyChoices, sentence: string) => {
    setWrong(field)
    setPage(PAGE_OF[field] ?? "main")
    showErrorToast(sentence)
  }
  const send = () => {
    const choices = copyChoicesOf(form)
    const problem = copySettingsProblem(choices)
    if (problem) return refuse(problem.field, problem.message)
    if (wallet?.refusal) return refuse("walletId", wallet.refusal)
    dismissErrorToast()
    void run(async () => {
      await onSend(choices)
      dropdown.onClose()
    })
  }

  if (page === "trades") {
    return (
      <DropdownView title="Which trades" holdOpen={dirty} onLeave={() => setPage("main")}>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-side`}>Copy</Label>
          <Select value={form.side} onValueChange={(side) => update({ side: side as CopySide })}>
            <SelectTrigger id={`${id}-side`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {COPY_SIDES.map((side) => (
                <SelectItem key={side} value={side}>
                  {COPY_SIDE_LABELS[side]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <TypedField
          id={`${id}-least`}
          label="Only trades where the trader puts in at least"
          placeholder="Any amount"
          value={form.minTrader}
          wrong={wrong === "minTraderUsd"}
          onChange={(minTrader) => update({ minTrader })}
        />
        <div className="grid gap-2">
          <Label htmlFor={`${id}-coins`}>Coins</Label>
          <Select value={form.coinChoice} onValueChange={(choice) => update({ coinChoice: choice as CoinChoice })}>
            <SelectTrigger id={`${id}-coins`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {COIN_CHOICES.map((choice) => (
                <SelectItem key={choice} value={choice}>
                  {COIN_CHOICE_LABELS[choice]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {form.coinChoice === "every" ? null : (
            <Input
              aria-label={form.coinChoice === "only" ? "Coins to copy" : "Coins to leave out"}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              placeholder="BTC, ETH, SOL"
              value={form.coins}
              aria-invalid={wrong === "coins" || wrong === "coinsOut" || undefined}
              onChange={(event) => update({ coins: event.target.value })}
            />
          )}
        </div>
      </DropdownView>
    )
  }

  if (page === "limits") {
    const allowance = typedNumber(form.allowance)
    return (
      <DropdownView title="Limits" holdOpen={dirty} onLeave={() => setPage("main")}>
        <TypedField
          id={`${id}-leverage`}
          label="Top leverage"
          note="A trade the trader makes with more leverage is skipped."
          value={form.maxLeverage}
          wrong={wrong === "maxLeverage"}
          onChange={(maxLeverage) => update({ maxLeverage })}
        />
        <TypedField
          id={`${id}-allowance`}
          label="How far the price may move, in every $100"
          note={
            allowance > 0
              ? `A copy is skipped once the price is more than ${allowanceWords(allowance / 100)} worse than the trader's.`
              : undefined
          }
          value={form.allowance}
          wrong={wrong === "priceAllowance"}
          onChange={(next) => update({ allowance: next })}
        />
        <TypedField
          id={`${id}-loss`}
          label="Pause after losing"
          note="A pause closes nothing."
          placeholder="No limit"
          value={form.lossLimit}
          wrong={wrong === "lossLimitUsd"}
          onChange={(lossLimit) => update({ lossLimit })}
        />
      </DropdownView>
    )
  }

  const quiet = hearingWords(hearing)
  return (
    <DropdownView
      title={title}
      back={dropdown.back}
      dirty={dirty}
      busy={busy}
      onLeave={dropdown.onLeave}
      onSubmit={send}
      footer={<FormButtons submitLabel={submitLabel} busy={busy} onCancel={dropdown.onLeave} />}
    >
      <div ref={mainRef} className="grid grid-cols-[minmax(0,1fr)] gap-3">
        {wallets ? (
          <div className="grid gap-2">
            <Label htmlFor={`${id}-wallet`}>Where the copies go</Label>
            {wallets.length ? (
              <Select value={form.walletId} onValueChange={(walletId) => update({ walletId })}>
                <SelectTrigger
                  id={`${id}-wallet`}
                  className="w-full"
                  aria-invalid={wrong === "walletId" || undefined}
                >
                  <SelectValue placeholder="Pick a wallet" />
                </SelectTrigger>
                <SelectContent>
                  {wallets.map((one) => (
                    <SelectItem key={one.id} value={one.id}>
                      {one.money === "practice" ? `${one.label}, practice money` : one.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <p className="text-sm text-muted-foreground">
                You have no Hyperliquid wallet in Trade yet. Try with practice money makes one for you.
              </p>
            )}
            {wallet?.refusal ? <p className="text-sm text-destructive">{wallet.refusal}</p> : null}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {`Copies go in ${keeps}. A copy keeps the wallet it started on.`}
          </p>
        )}
        <TypedField
          id={`${id}-dollars`}
          label="Dollars per trade"
          hint="Each time the trader opens or adds, this much goes into yours."
          value={form.dollars}
          wrong={wrong === "dollarsPerTrade"}
          onChange={(dollars) => update({ dollars })}
        />
        <TypedField
          id={`${id}-most`}
          label="Most in copied positions at once"
          hint="A copy that would take this copy's positions past this is skipped."
          value={form.maxOpen}
          wrong={wrong === "maxOpenUsd"}
          onChange={(maxOpen) => update({ maxOpen })}
        />
        <div className="-mx-1 grid border-t pt-2">
          <PageRow
            page="trades"
            label="Which trades"
            value={form.side === "both" ? COIN_CHOICE_LABELS[form.coinChoice] : COPY_SIDE_LABELS[form.side]}
            onOpen={setPage}
          />
          <PageRow
            page="limits"
            label="Limits"
            value={typedNumber(form.maxLeverage) > 0 ? `Up to ${typedNumber(form.maxLeverage)}x` : "Not set"}
            onOpen={setPage}
          />
        </div>
        {linked > 0 ? (
          <p className="text-xs text-muted-foreground">
            {`The figures count ${linked} linked ${linked === 1 ? "wallet" : "wallets"} too. A copy follows this one wallet only.`}
          </p>
        ) : null}
        {quiet ? <p className="text-xs text-amber-700 dark:text-amber-300">{`${quiet} Nothing is copied until then.`}</p> : null}
      </div>
    </DropdownView>
  )
}

function PageRow({
  page,
  label,
  value,
  onOpen,
}: {
  page: Page
  label: string
  value: string
  onOpen: (page: Page) => void
}) {
  return (
    <button
      type="button"
      data-page={page}
      className={cn(
        "flex min-h-8 min-w-0 cursor-pointer items-center gap-2 rounded-md px-1 text-left text-sm hover:bg-muted",
        focusRingInset
      )}
      onClick={() => onOpen(page)}
    >
      <span className="shrink-0">{label}</span>
      <span className="ml-auto truncate text-muted-foreground">{value}</span>
      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
    </button>
  )
}

function TypedField({
  id,
  label,
  hint,
  note,
  placeholder,
  value,
  wrong,
  onChange,
}: {
  id: string
  label: string
  hint?: string
  note?: string
  placeholder?: string
  value: string
  wrong: boolean
  onChange: (value: string) => void
}) {
  return (
    <div className="grid gap-2">
      <FieldLabel htmlFor={id} hint={hint}>
        {label}
      </FieldLabel>
      <Input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        aria-invalid={wrong || undefined}
        aria-describedby={note ? `${id}-note` : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {note ? (
        <p id={`${id}-note`} className="text-xs text-muted-foreground">
          {note}
        </p>
      ) : null}
    </div>
  )
}

type Failed = { copy: CopyListRow; why: string }

/**
 * Stop copying, for one copy or for several: one question, asked once. They
 * stop one after another, so the closes go out inside Hyperliquid's limits,
 * and one that can't be stopped is named with its reason and holds up nobody.
 */
export function StopCopiesView({
  dropdown,
  copies,
  all = false,
  onDone,
}: {
  dropdown: ActionView
  copies: readonly CopyListRow[]
  /** Every copy there is, so the title says so. */
  all?: boolean
  onDone: () => Promise<unknown>
}) {
  const [closing, setClosing] = React.useState(false)
  const [at, setAt] = React.useState<{ nth: number; of: number; name: string } | null>(null)
  const [failed, setFailed] = React.useState<Failed[] | null>(null)
  // The list behind is read again while they stop, so the question keeps the copies it was asked about.
  const [asked] = React.useState(copies)
  const busy = at !== null

  const stop = async (list: readonly CopyListRow[], closePositions: boolean) => {
    setClosing(closePositions)
    const left: Failed[] = []
    for (const [index, copy] of list.entries()) {
      setAt({ nth: index + 1, of: list.length, name: traderName(copy) })
      try {
        await stopCopy(copy.id, closePositions)
      } catch (error) {
        left.push({ copy, why: getCopyTradeErrorMessage(error) })
      }
    }
    await onDone().catch(() => undefined)
    setAt(null)
    if (left.length) setFailed(left)
    else dropdown.onClose()
  }

  const one = asked.length === 1
  const title = failed
    ? `${failed.length} ${failed.length === 1 ? "copy" : "copies"} could not be stopped`
    : one
      ? `Stop copying ${traderName(asked[0])}`
      : all
        ? `Stop all ${asked.length} copies`
        : `Stop ${asked.length} copies`
  return (
    <DropdownView
      title={title}
      back={dropdown.back}
      busy={busy}
      onLeave={dropdown.onLeave}
      footer={
        failed ? (
          <>
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={dropdown.onClose}>
              Done
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => void stop(failed.map(({ copy }) => copy), closing)}
            >
              Try again
            </Button>
          </>
        ) : (
          <>
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void stop(asked, false)}>
              {busy && !closing ? <Loader2Icon className="size-4 animate-spin" /> : null}
              Leave them open
            </Button>
            <Button type="button" size="sm" disabled={busy} onClick={() => void stop(asked, true)}>
              {busy && closing ? <Loader2Icon className="size-4 animate-spin" /> : null}
              Close them now
            </Button>
          </>
        )
      }
    >
      {at && at.of > 1 ? (
        <p role="status" className="text-sm">
          {`Stopping ${at.nth} of ${at.of}. ${at.name}`}
        </p>
      ) : failed ? (
        <ul className="grid gap-2 text-sm">
          {failed.map(({ copy, why }) => (
            <li key={copy.id} className="grid gap-0.5">
              <span className="font-medium">{traderName(copy)}</span>
              <span className="text-muted-foreground">{why}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          {`New trades stop being copied either way. What should happen to the positions ${one ? "this copy holds" : "these copies hold"}?`}
        </p>
      )}
    </DropdownView>
  )
}
