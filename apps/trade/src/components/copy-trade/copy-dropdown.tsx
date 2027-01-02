import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { RuleMainFields, RulePageView, rulePageOf, useRulePages } from "@/components/copy-trade/copy-rule-fields"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView, QuestionView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  acceptCopyNote,
  changeCopyTo,
  getCopyTradeErrorMessage,
  goRealFrom,
  loadCopyChoices,
  startCopyOf,
  stopCopy,
  type CopyChoices,
  type CopyStart,
} from "@/lib/api/trade/copy-trade"
import type { CopyListRow, CopyWallet } from "@/lib/copy-trade/copies"
import { copyChoicesOf, copyFormOf, newCopyForm, rulesFormOf, type CopyForm } from "@/lib/copy-trade/copy-form"
import { hearingWords, type Hearing } from "@/lib/copy-trade/listen-state"
import { COPY_RULES, defaultRuleSet, type CopyRuleSet } from "@/lib/copy-trade/rule-sets"
import { traderName } from "@/lib/copy-trade/trader-names"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { copySettingsProblem } from "@/lib/trade/copy/copy-rules"

/**
 * The Copy dropdown, Go real, and the two that change a running copy. Each is a
 * footer action's own view, so it opens from its button or inside the ⋮.
 */

/** What a first copy starts with (`workspace/docs/copy-trade/copying.md`). */
const NOTES = [
  "This is not advice. Nobody at Trade picks traders for you.",
  "Copies can lose money, as much as the trader loses and sometimes more.",
  "Your copies fill a few seconds later and at different prices, so what you make will not match what they make.",
]

/** Copy: the wallet and the amounts, filled in from a set of trade rules. */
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
  const title = `Copy ${name}`
  return (
    <BeforeFirstCopy dropdown={dropdown} title={title} address={address}>
      {(data) => (
        <CopyForms
          dropdown={dropdown}
          title={title}
          submitLabel="Start copying"
          start={newCopyForm(defaultRuleSet(data.sets)?.rules ?? COPY_RULES, data.wallets)}
          sets={data.sets}
          wallets={data.wallets}
          hearing={data.hearing}
          linked={data.linked}
          onSend={async (choices) => {
            await startCopyOf(address, choices)
            await onStarted()
          }}
        />
      )}
    </BeforeFirstCopy>
  )
}

/** Go real: the Copy form with a practice copy's own choices, for a real wallet. */
export function GoRealView({
  dropdown,
  copy,
  onStarted,
}: {
  dropdown: ActionView
  copy: CopyListRow
  /** The new copy's id. */
  onStarted: (id: string) => Promise<unknown>
}) {
  const title = "Go real"
  const stops = copy.status === "stopped" ? "" : " Your practice copy stops once this one has started, and closes what it holds."
  return (
    <BeforeFirstCopy dropdown={dropdown} title={title} address={copy.address}>
      {(data) => {
        const wallets = data.wallets.filter((wallet) => wallet.money === "real")
        const first = wallets.find((wallet) => wallet.refusal === null) ?? wallets[0]
        return (
          <CopyForms
            dropdown={dropdown}
            title={title}
            submitLabel="Start with real money"
            start={{ ...copyFormOf(copy.settings), walletId: first?.id ?? "" }}
            wallets={wallets}
            noWallets="You have no real Hyperliquid wallet in Trade yet. Add one on the Trade dashboard first."
            hearing={data.hearing}
            linked={data.linked}
            note={`It follows new trades only. What ${traderName(copy)} already holds is not bought.${stops}`}
            onSend={async (choices) => {
              const { id, practiceStopped } = await goRealFrom(copy.id, choices)
              await onStarted(id)
              if (!practiceStopped) {
                showErrorToast("The real copy has started, and the practice copy could not be stopped. Stop it in Copying.")
              }
            }}
          />
        )
      }}
    </BeforeFirstCopy>
  )
}

/** Reads what a new copy can go into, and shows three notes before the first one ever. */
function BeforeFirstCopy({
  dropdown,
  title,
  address,
  children,
}: {
  dropdown: ActionView
  title: string
  address: string
  children: (data: CopyStart) => React.ReactNode
}) {
  const { data, error, retry } = useLoad(() => loadCopyChoices(address), getCopyTradeErrorMessage)
  const [accepted, setAccepted] = React.useState(false)
  const [run, busy] = useAsyncAction(getCopyTradeErrorMessage)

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
  return children(data)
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
      keeps={{ label: copy.walletLabel, money: copy.money }}
      onSend={async (choices) => {
        await changeCopyTo(copy.id, choices)
        await onSaved()
      }}
    />
  )
}

function CopyForms({
  dropdown,
  title,
  submitLabel,
  start: first,
  sets,
  wallets,
  keeps,
  noWallets = "You have no Hyperliquid wallet in Trade yet. Try with practice money makes one for you.",
  hearing = "hearing",
  linked = 0,
  note,
  onSend,
}: {
  dropdown: ActionView
  title: string
  submitLabel: string
  start: CopyForm
  /** The sets of trade rules a new copy can be filled in from. The default one filled `start`. */
  sets?: readonly CopyRuleSet[]
  /** Left out for a running copy, which keeps its wallet. */
  wallets?: readonly CopyWallet[]
  /** The wallet a running copy keeps. */
  keeps?: Pick<CopyWallet, "label" | "money">
  /** What stands in place of the wallets when there are none to pick from. */
  noWallets?: string
  hearing?: Hearing
  linked?: number
  /** What to know before starting, under the boxes. */
  note?: string
  onSend: (choices: CopyChoices) => Promise<unknown>
}) {
  const id = React.useId()
  const [start, setStart] = React.useState(first)
  const [form, setForm] = React.useState(first)
  const [setId, setSetId] = React.useState(() => (sets ? defaultRuleSet(sets)?.id : undefined))
  /** Another set was picked over something typed, and the question is open. */
  const [asked, setAsked] = React.useState<CopyRuleSet | null>(null)
  const { page, setPage, mainRef } = useRulePages()
  const [wrong, setWrong] = React.useState<keyof CopyChoices | null>(null)
  const [run, busy] = useAsyncAction(getCopyTradeErrorMessage)
  const dirty = JSON.stringify(form) !== JSON.stringify(start)
  const update = (change: Partial<CopyForm>) => {
    setWrong(null)
    setForm((current) => ({ ...current, ...change }))
  }
  const wallet = wallets?.find((one) => one.id === form.walletId)

  const fillFrom = (set: CopyRuleSet) => {
    setSetId(set.id)
    setAsked(null)
    setWrong(null)
    setForm({ walletId: form.walletId, ...rulesFormOf(set.rules) })
    setStart({ walletId: start.walletId, ...rulesFormOf(set.rules) })
  }
  const pickSet = (picked: string) => {
    const set = sets?.find((one) => one.id === picked)
    if (!set) return
    // The wallet is no part of a set, so picking one first is nothing to lose.
    if (JSON.stringify({ ...form, walletId: start.walletId }) === JSON.stringify(start)) fillFrom(set)
    else setAsked(set)
  }

  const refuse = (field: keyof CopyChoices, sentence: string) => {
    setWrong(field)
    setPage(rulePageOf(field))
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

  if (asked) {
    return (
      <QuestionView
        title={`Fill in the rules of ${asked.name}?`}
        description="They replace what you typed here. The wallet stays."
        confirmLabel="Fill in"
        destructive={false}
        holdOpen
        onLeave={() => setAsked(null)}
        onConfirm={() => fillFrom(asked)}
      />
    )
  }
  if (page !== "main") {
    return (
      <RulePageView page={page} boxes={{ form, wrong, update }} holdOpen={dirty} onLeave={() => setPage("main")} />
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
        {sets ? (
          <div className="grid gap-2">
            <FieldLabel htmlFor={`${id}-rules`} hint="Your sets are under Trade rules, in the left ⋮. What you change here is for this copy only.">
              Rules
            </FieldLabel>
            <Select value={setId} onValueChange={pickSet}>
              <SelectTrigger id={`${id}-rules`} className="w-full">
                <SelectValue placeholder="Pick a set" />
              </SelectTrigger>
              <SelectContent>
                {sets.map((set) => (
                  <SelectItem key={set.id} value={set.id}>
                    {set.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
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
              <p className="text-sm text-muted-foreground">{noWallets}</p>
            )}
            {wallet?.refusal ? <p className="text-sm text-destructive">{wallet.refusal}</p> : null}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {`Copies go in ${keeps?.label}. A copy keeps the wallet it started on.`}
          </p>
        )}
        <RuleMainFields
          form={form}
          wrong={wrong}
          update={update}
          // With no wallet picked there is no practice trade to ring for.
          money={wallet?.money ?? keeps?.money ?? "real"}
          onOpen={setPage}
        />
        {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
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
