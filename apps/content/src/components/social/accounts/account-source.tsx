import { PackageIcon, StoreIcon, WalletIcon } from "lucide-react"

import { PropertyMenuRow } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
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

/** Where it came from, as lines of Details that save themselves. Seller and Price show once it was bought. */
export function SourceRows({
  accountId,
  source,
  onSaved,
}: {
  accountId: string
  source: { kind: AccountSource | ""; seller: string; priceCents: number | null }
  onSaved: () => Promise<void> | void
}) {
  async function save(change: Partial<{ source: AccountSource | ""; seller: string; priceCents: number | null }>) {
    try {
      await saveAccountSource(accountId, { source: source.kind, seller: source.seller, priceCents: source.priceCents, ...change })
      await onSaved()
    } catch (error) {
      showErrorToast(getBansErrorMessage(error))
    }
  }

  const price = priceWords(source.priceCents)
  return (
    <>
      <PropertyMenuRow
        icon={<PackageIcon />}
        label="Made or bought"
        value={source.kind ? ACCOUNT_SOURCE_LABELS[source.kind] : "Not said"}
        tone={source.kind ? "plain" : "empty"}
        selected={source.kind || NOT_SAID}
        options={[{ value: NOT_SAID, label: "Not said" }, ...ACCOUNT_SOURCES.map((each) => ({ value: each, label: ACCOUNT_SOURCE_LABELS[each] }))]}
        onPick={(picked) => void save({ source: isAccountSource(picked) ? picked : "" })}
      />
      {source.kind === "bought" ? (
        <>
          <PropertyTextRow icon={<StoreIcon />} label="Seller" value={source.seller} maxLength={120} placeholder="Who sold it" onCommit={(seller) => void save({ seller })} />
          <PropertyTextRow
            icon={<WalletIcon />}
            label="Price"
            value={price}
            shown={price ? `$${price}` : ""}
            before="$"
            inputMode="decimal"
            placeholder="40"
            onCommit={(typed) => {
              const cents = priceCents(typed)
              if (cents === undefined) {
                showErrorToast("The price is dollars, like 40 or 12.50.")
                return false
              }
              void save({ priceCents: cents })
            }}
          />
        </>
      ) : null}
    </>
  )
}
