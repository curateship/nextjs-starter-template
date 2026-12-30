import * as React from "react"
import { Loader2Icon } from "lucide-react"

import {
  CopyAmountFields,
  CopyTradeFields,
} from "@/components/social/copy-fields"
import {
  copyFormOf,
  copySettingsFrom,
  type CopyForm,
} from "@/components/social/copy-form"
import { DropdownView } from "@/components/trade/dropdown-view"
import { OptionCard } from "@/components/trade/option-card"
import { Button } from "@/components/ui/button"
import { getCopyErrorMessage, updateCopying } from "@/lib/api/trade/copy-trading"
import {
  copySettingsProblem,
  type CopyRow,
} from "@/lib/trade/copy/copy-rules"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

const AMOUNTS = ["dollarsPerTrade", "maxOpenUsd", "maxLeverage", "lossLimitUsd"]

/**
 * A running copy's limits, in the dropdown beside its cog on Following. They
 * wait for Save changes, because they decide what is bought next.
 */
export function CopySettingsView({
  handle,
  copy,
  onLeave,
  onSaved,
}: {
  handle: string
  copy: CopyRow
  onLeave: () => void
  /** Called after a save lands, before the dropdown closes. */
  onSaved: () => Promise<void>
}) {
  const [start] = React.useState(() => copyFormOf(copy.settings))
  const [form, setForm] = React.useState(start)
  const [invalid, setInvalid] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  const update = (patch: Partial<CopyForm>) =>
    setForm((current) => ({ ...current, ...patch }))
  const coins = copySettingsFrom(form).coins

  async function save() {
    if (busy) return
    const settings = copySettingsFrom(form)
    const problem = copySettingsProblem(settings)
    if (problem) {
      setInvalid(problem.field)
      showErrorToast(problem.message)
      return
    }
    dismissErrorToast()
    setInvalid(null)
    setBusy(true)
    try {
      await updateCopying(copy.id, settings)
      await onSaved()
      onLeave()
    } catch (error) {
      showErrorToast(getCopyErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <DropdownView
      title={`Copy settings for @${handle}`}
      back={false}
      dirty={JSON.stringify(form) !== JSON.stringify(start)}
      busy={busy}
      onLeave={onLeave}
      onSubmit={() => void save()}
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={onLeave}
          >
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={busy}>
            {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
            Save changes
          </Button>
        </>
      }
    >
      <p className="px-1 text-sm">
        {copy.walletLabel} ·{" "}
        {copy.walletKind === "paper" ? "Practice" : "Real money"}
        <span className="block text-xs text-muted-foreground">
          A copy keeps its wallet. Stop it and start a new one to use another.
        </span>
      </p>
      <OptionCard
        id="copy-how-much"
        title="How much"
        summary={`$${form.dollars} a trade`}
        problem={invalid !== null && AMOUNTS.includes(invalid)}
      >
        <CopyAmountFields form={form} invalid={invalid} update={update} />
      </OptionCard>
      <OptionCard
        id="copy-which-trades"
        title="Which trades"
        summary={
          coins === null
            ? "Every coin"
            : `${coins.length} ${coins.length === 1 ? "coin" : "coins"}`
        }
        defaultOpen={false}
        problem={invalid !== null && !AMOUNTS.includes(invalid)}
      >
        <CopyTradeFields form={form} invalid={invalid} update={update} />
      </OptionCard>
    </DropdownView>
  )
}
