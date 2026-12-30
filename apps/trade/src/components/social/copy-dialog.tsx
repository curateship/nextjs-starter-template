import * as React from "react"
import { Loader2Icon } from "lucide-react"

import {
  CopyAmountFields,
  CopyTradeFields,
} from "@/components/social/copy-fields"
import {
  copySettingsFrom,
  newCopyForm,
  type CopyForm,
} from "@/components/social/copy-form"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { FormDialog } from "@/components/ui/form-dialog"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  acceptCopyTerms,
  getCopyErrorMessage,
  sendCopyFeeApproval,
  startCopying,
} from "@/lib/api/trade/copy-trading"
import {
  BrowserWalletError,
  signBuilderApproval,
} from "@/lib/trade/copy/builder-approval"
import {
  builderFeePercent,
  copySettingsProblem,
  HYPERLIQUID_MAX_BUILDER_FEE,
  type CopySettings,
  type ViewerRelation,
} from "@/lib/trade/copy/copy-rules"
import { formatUsd } from "@/lib/trade/format"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/**
 * The Copy window on a public profile. A running copy is changed in a dropdown
 * on the Following page (`copy-settings-view.tsx`).
 *
 * Up to three steps. The member's first copy ever starts on one screen they
 * must accept. Then the form. A real Hyperliquid wallet whose main wallet has
 * not approved Trade's fee gets a last step that asks the browser wallet to
 * sign that approval.
 */
export function CopyDialog({
  open,
  handle,
  relation,
  onClose,
  onSaved,
}: {
  open: boolean
  handle: string
  relation: ViewerRelation
  onClose: () => void
  /** Called after a save lands, before the window closes. */
  onSaved: () => Promise<void>
}) {
  const [form, setForm] = React.useState(() => newCopyForm(relation))
  const [start, setStart] = React.useState(() => newCopyForm(relation))
  const [step, setStep] = React.useState<"consent" | "form" | "fee">(
    relation.consented ? "form" : "consent"
  )
  const [invalid, setInvalid] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [lastOpen, setLastOpen] = React.useState(open)
  if (open !== lastOpen) {
    setLastOpen(open)
    if (open) {
      const fresh = newCopyForm(relation)
      setForm(fresh)
      setStart(fresh)
      setStep(relation.consented ? "form" : "consent")
      setInvalid(null)
    }
  }

  const traderWallet = relation.traderWallets.find(
    (one) => one.id === form.traderWalletId
  )
  const wallets = relation.myWallets.filter(
    (one) => one.protocol === traderWallet?.protocol
  )
  const wallet = relation.myWallets.find((one) => one.id === form.walletId)
  const dirty = JSON.stringify(form) !== JSON.stringify(start)
  const feeRate = Math.min(relation.feeRate, HYPERLIQUID_MAX_BUILDER_FEE)

  function update(patch: Partial<CopyForm>) {
    setForm((current) => ({ ...current, ...patch }))
  }

  async function accept() {
    setBusy(true)
    try {
      await acceptCopyTerms()
      setStep("form")
    } catch (error) {
      showErrorToast(getCopyErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function save(settings: CopySettings) {
    setBusy(true)
    try {
      await startCopying({
        handle,
        traderWalletId: form.traderWalletId,
        settings,
      })
      await onSaved()
      onClose()
    } catch (error) {
      showErrorToast(getCopyErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  function submit() {
    const settings = copySettingsFrom(form)
    const problem = copySettingsProblem(settings)
    if (problem) {
      setInvalid(problem.field)
      showErrorToast(problem.message)
      return
    }
    if (!wallet) {
      setInvalid("walletId")
      showErrorToast("Pick the wallet the copies go in.")
      return
    }
    if (wallet.refusal) {
      setInvalid("walletId")
      showErrorToast(wallet.refusal)
      return
    }
    dismissErrorToast()
    setInvalid(null)
    if (wallet.needsFeeApproval) {
      setStep("fee")
      return
    }
    void save(settings)
  }

  async function approveFee() {
    if (!wallet?.address || !relation.builderAddress) return
    setBusy(true)
    try {
      const approval = await signBuilderApproval({
        address: wallet.address,
        builder: relation.builderAddress,
        maxFeeRate: builderFeePercent(feeRate),
      })
      await sendCopyFeeApproval({ walletId: wallet.id, approval })
    } catch (error) {
      showErrorToast(
        error instanceof BrowserWalletError
          ? error.message
          : getCopyErrorMessage(error)
      )
      setBusy(false)
      return
    }
    setBusy(false)
    await save(copySettingsFrom(form))
  }

  return (
    <FormDialog open={open} dirty={dirty} busy={busy} onClose={onClose}>
      {(requestClose) => (
        <DialogContent variant="admin" className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Copy @{handle}</DialogTitle>
            <DialogDescription>
              Every trade @{handle} makes is placed on your wallet too, at the
              size you pick here.
            </DialogDescription>
          </DialogHeader>

          {step === "consent" ? (
            <>
              <DialogBody>
                <Card size="sm">
                  <CardHeader>
                    <CardTitle as="h3">Before your first copy</CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-2 text-sm">
                    <p>This is not advice. Nobody at Trade picks traders for you.</p>
                    <p>
                      Copies can lose money, as much as the trader loses and
                      sometimes more.
                    </p>
                    <p>
                      Your copies fill at different prices from the trader&apos;s,
                      a few seconds later, so what you make will not match what
                      they make.
                    </p>
                  </CardContent>
                </Card>
              </DialogBody>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={requestClose}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => void accept()}
                >
                  {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
                  I understand
                </Button>
              </DialogFooter>
            </>
          ) : step === "fee" ? (
            <>
              <DialogBody>
                <Card size="sm">
                  <CardHeader>
                    <CardTitle as="h3">Approve Trade&apos;s fee</CardTitle>
                    <CardDescription>
                      Each copied trade carries a fee of {builderFeePercent(feeRate)}:
                      {" "}
                      {formatUsd(Number(form.dollars) * feeRate)} on a{" "}
                      {formatUsd(Number(form.dollars))} copy. Hyperliquid only
                      takes it once your main wallet approves it, one time.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="grid gap-2 text-sm">
                    <p>
                      Your browser wallet asks you to sign the approval for{" "}
                      <span className="font-mono">{wallet?.address}</span>. It
                      moves no money. Trades you place by hand never carry the
                      fee.
                    </p>
                  </CardContent>
                </Card>
              </DialogBody>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setStep("form")}
                >
                  Back
                </Button>
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => void approveFee()}
                >
                  {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
                  Approve and copy
                </Button>
              </DialogFooter>
            </>
          ) : (
            <form
              // The body scrolls only as a flex child of the window.
              className="flex min-h-0 flex-1 flex-col"
              onSubmit={(event) => {
                event.preventDefault()
                submit()
              }}
            >
              <DialogBody>
                <Card size="sm">
                  <CardHeader>
                    <CardTitle as="h3">Where the copies go</CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-4">
                    {relation.traderWallets.length > 1 ? (
                      <div className="grid gap-2">
                        <Label htmlFor="copy-trader-wallet">
                          @{handle}&apos;s wallet to copy
                        </Label>
                        <Select
                          value={form.traderWalletId}
                          onValueChange={(value) => {
                            const next = relation.traderWallets.find(
                              (one) => one.id === value
                            )
                            const mine = relation.myWallets.find(
                              (one) =>
                                one.protocol === next?.protocol &&
                                one.refusal === null
                            )
                            update({
                              traderWalletId: value,
                              walletId: mine?.id ?? "",
                            })
                          }}
                        >
                          <SelectTrigger
                            id="copy-trader-wallet"
                            className="w-full sm:w-fit"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {relation.traderWallets.map((one) => (
                              <SelectItem key={one.id} value={one.id}>
                                {one.venue}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    ) : null}
                    <div className="grid gap-2">
                      <FieldLabel
                        htmlFor="copy-wallet"
                        hint="A practice wallet copies with pretend money and no fee, so you can try a trader first."
                      >
                        Your wallet
                      </FieldLabel>
                      {wallets.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          You have no wallet on this exchange. Add a practice
                          wallet on its trading page first.
                        </p>
                      ) : (
                        <Select
                          value={form.walletId}
                          onValueChange={(value) => update({ walletId: value })}
                        >
                          <SelectTrigger
                            id="copy-wallet"
                            className="w-full sm:w-fit"
                            aria-invalid={invalid === "walletId" || undefined}
                          >
                            <SelectValue placeholder="Pick a wallet" />
                          </SelectTrigger>
                          <SelectContent>
                            {wallets.map((one) => (
                              <SelectItem key={one.id} value={one.id}>
                                {one.label} ·{" "}
                                {one.kind === "paper" ? "Practice" : "Real money"}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                      {wallet?.refusal ? (
                        <p className="text-xs text-muted-foreground">
                          {wallet.refusal}
                        </p>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>

                <Card size="sm">
                  <CardHeader>
                    <CardTitle as="h3">How much</CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-4 sm:grid-cols-2">
                    <CopyAmountFields
                      form={form}
                      invalid={invalid}
                      update={update}
                    />
                  </CardContent>
                </Card>

                <Card size="sm">
                  <CardHeader>
                    <CardTitle as="h3">Which trades</CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-4">
                    <CopyTradeFields
                      form={form}
                      invalid={invalid}
                      update={update}
                    />
                  </CardContent>
                </Card>
              </DialogBody>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={requestClose}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={busy}>
                  {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
                  Start copying
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      )}
    </FormDialog>
  )
}
