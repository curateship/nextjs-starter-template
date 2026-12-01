import * as React from "react"

import { TextPickRow } from "@/components/dashboard-page/text-pick-row"
import { PickGroup, PickMenuRow } from "@/components/shared/notes/pick-rows"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getBansErrorMessage, saveAccountSource } from "@/lib/api/bans"
import { ACCOUNT_SOURCE_LABELS, ACCOUNT_SOURCES, isAccountSource, priceCents, priceWords, type AccountSource } from "@/lib/bans/options"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * Where an account came from (Bans task, part 16): made or bought, the
 * seller's name and the price in dollars. The Bans dashboard groups bans by
 * seller with the dollars lost, so you stop buying from sellers whose
 * accounts get banned.
 */

export type SourceValue = { source: AccountSource | ""; seller: string; price: string }

const NOT_SAID = "none"

export function SourceFields({
  idPrefix,
  value,
  onChange,
  onCommit,
  priceInvalid,
}: {
  idPrefix: string
  value: SourceValue
  onChange: (next: SourceValue) => void
  /** Called when a field is left or a pick is made, for a window that saves as it goes. */
  onCommit?: (next: SourceValue) => void
  priceInvalid?: boolean
}) {
  return (
    <>
      <div className="grid gap-2">
        <Label htmlFor={`${idPrefix}-source`}>Made or bought</Label>
        <Select
          value={value.source || NOT_SAID}
          onValueChange={(picked) => {
            const next = { ...value, source: isAccountSource(picked) ? picked : ("" as const) }
            onChange(next)
            onCommit?.(next)
          }}
        >
          <SelectTrigger id={`${idPrefix}-source`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NOT_SAID}>Not said</SelectItem>
            {ACCOUNT_SOURCES.map((source) => (
              <SelectItem key={source} value={source}>
                {ACCOUNT_SOURCE_LABELS[source]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {value.source === "bought" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor={`${idPrefix}-seller`}>Seller</Label>
            <Input
              id={`${idPrefix}-seller`}
              value={value.seller}
              maxLength={120}
              placeholder="Who sold it"
              onChange={(event) => onChange({ ...value, seller: event.target.value })}
              onBlur={() => onCommit?.(value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${idPrefix}-price`}>Price in dollars</Label>
            <Input
              id={`${idPrefix}-price`}
              inputMode="decimal"
              value={value.price}
              placeholder="40"
              aria-invalid={priceInvalid || undefined}
              onChange={(event) => onChange({ ...value, price: event.target.value })}
              onBlur={() => onCommit?.(value)}
            />
          </div>
        </div>
      ) : null}
    </>
  )
}

/**
 * The account ⋮'s Setup group, each row saving itself: Made or bought picks
 * at once, and Seller and Price, shown once it was bought, save when their
 * box is left. Grey grouped rows as the ⋮'s General tab is, never a white
 * card (Tyler, 1 Dec 2026: "wrong ui").
 */
export function AccountSourceCard({
  accountId,
  initial,
  onSaved,
}: {
  accountId: string
  initial: { kind: AccountSource | ""; seller: string; priceCents: number | null }
  onSaved: () => Promise<void> | void
}) {
  const [saved, setSaved] = React.useState<SourceValue>({ source: initial.kind, seller: initial.seller, price: priceWords(initial.priceCents) })

  async function commit(next: SourceValue): Promise<boolean> {
    const cents = priceCents(next.price)
    if (next.source === "bought" && cents === undefined) {
      showErrorToast("The price is dollars, like 40 or 12.50.")
      return false
    }
    try {
      await saveAccountSource(accountId, { source: next.source, seller: next.seller, priceCents: cents ?? null })
      setSaved(next)
      await onSaved()
      return true
    } catch (error) {
      showErrorToast(getBansErrorMessage(error))
      return false
    }
  }

  return (
    <PickGroup title="Where it came from">
      <PickMenuRow
        label="Made or bought"
        value={saved.source ? ACCOUNT_SOURCE_LABELS[saved.source] : "Not said"}
        empty={!saved.source}
        selected={saved.source || NOT_SAID}
        options={[{ value: NOT_SAID, label: "Not said" }, ...ACCOUNT_SOURCES.map((source) => ({ value: source, label: ACCOUNT_SOURCE_LABELS[source] }))]}
        onPick={(picked) => void commit({ ...saved, source: isAccountSource(picked) ? picked : "" })}
      />
      {saved.source === "bought" ? (
        <>
          <TextPickRow
            id={`account-${accountId}-seller`}
            label="Seller"
            value={saved.seller}
            placeholder="Who sold it"
            onSave={(seller) => commit({ ...saved, seller })}
          />
          <TextPickRow
            id={`account-${accountId}-price`}
            label="Price in dollars"
            value={saved.price}
            shown={saved.price ? "$" + saved.price : ""}
            placeholder="40"
            inputMode="decimal"
            onSave={(price) => commit({ ...saved, price })}
          />
        </>
      ) : null}
    </PickGroup>
  )
}
