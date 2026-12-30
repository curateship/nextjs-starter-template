import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import type { CopyForm } from "@/components/social/copy-form"
import { allowanceWords } from "@/lib/trade/copy/copy-rules"

/**
 * The boxes of a copy, shared by the window that starts one and the dropdown
 * that changes one.
 */
export function CopyAmountFields({
  form,
  invalid,
  update,
}: {
  form: CopyForm
  /** The box a save was refused for. */
  invalid: string | null
  update: (patch: Partial<CopyForm>) => void
}) {
  return (
    <>
      <MoneyField
        id="copy-dollars"
        label="Dollars per trade"
        hint="Each trade the trader opens or adds to puts this much into yours."
        value={form.dollars}
        invalid={invalid === "dollarsPerTrade"}
        onChange={(dollars) => update({ dollars })}
      />
      <MoneyField
        id="copy-max-open"
        label="Most in copied positions at once"
        hint="A copy that would take your copied positions past this is skipped."
        value={form.maxOpen}
        invalid={invalid === "maxOpenUsd"}
        onChange={(maxOpen) => update({ maxOpen })}
      />
      <div className="grid gap-2">
        <FieldLabel
          htmlFor="copy-leverage"
          hint="A trade the trader makes with more leverage than this is skipped."
        >
          Highest leverage
        </FieldLabel>
        <Input
          id="copy-leverage"
          inputMode="numeric"
          value={form.maxLeverage}
          aria-invalid={invalid === "maxLeverage" || undefined}
          onChange={(event) =>
            update({ maxLeverage: event.target.value })
          }
        />
      </div>
      <MoneyField
        id="copy-loss-limit"
        label="Pause after losing (optional)"
        hint="Copying pauses once copied trades have lost this many dollars. A pause closes nothing."
        value={form.lossLimit}
        invalid={invalid === "lossLimitUsd"}
        onChange={(lossLimit) => update({ lossLimit })}
      />
    </>
  )
}

export function CopyTradeFields({
  form,
  invalid,
  update,
}: {
  form: CopyForm
  invalid: string | null
  update: (patch: Partial<CopyForm>) => void
}) {
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor="copy-every-coin">Copy every coin</Label>
        <Switch
          id="copy-every-coin"
          checked={form.everyCoin}
          onCheckedChange={(everyCoin) => update({ everyCoin })}
        />
      </div>
      {form.everyCoin ? null : (
        <div className="grid gap-2">
          <Label htmlFor="copy-coins">Coins to copy</Label>
          <Input
            id="copy-coins"
            value={form.coins}
            placeholder="BTC, ETH, SOL"
            spellCheck={false}
            autoCapitalize="characters"
            aria-invalid={invalid === "coins" || undefined}
            onChange={(event) =>
              update({ coins: event.target.value })
            }
          />
        </div>
      )}
      <div className="grid gap-2">
        <FieldLabel
          htmlFor="copy-allowance"
          hint="If the price has moved further than this past the trader's by the time your copy starts, the copy is skipped. It also stops chasing once the price runs that far."
        >
          Price allowance, dollars in every $100
        </FieldLabel>
        <Input
          id="copy-allowance"
          inputMode="decimal"
          value={form.allowance}
          aria-invalid={invalid === "priceAllowance" || undefined}
          onChange={(event) =>
            update({ allowance: event.target.value })
          }
        />
        <p className="text-xs text-muted-foreground">
          {Number(form.allowance) > 0
            ? `The copy is skipped if the price moved more than ${allowanceWords(Number(form.allowance) / 100)} past the trader's.`
            : "Type how far the price may move."}
        </p>
      </div>
    </>
  )
}

function MoneyField({
  id,
  label,
  hint,
  value,
  invalid,
  onChange,
}: {
  id: string
  label: string
  hint: string
  value: string
  invalid: boolean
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
        value={value}
        aria-invalid={invalid || undefined}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  )
}
