import * as React from "react"

import { Problem } from "@/components/real-estate/real-estate-form-fields"
import { CollapsibleSettingsCard } from "@/components/settings/collapsible-settings-card"
import { Checkbox } from "@/components/ui/checkbox"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import { describeAuthError } from "@/lib/api/error-message"
import {
  loadRealEstateSettings,
  saveRealEstateSettingsPart,
  type RealEstateSettingsForm,
} from "@/lib/api/real-estate/settings"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { REAL_ESTATE_DAYS } from "@/lib/real-estate/real-estate-fields"
import {
  FEE_MAX_CENTS,
  FEE_MIN_CENTS,
  FREE_PROPERTIES_MAX,
  MORTGAGE_RATE_MAX_BPS,
  MORTGAGE_RATE_MIN_BPS,
  type RealEstateSettings,
} from "@/lib/real-estate/real-estate-settings"
import { useLeftBoxes } from "@/lib/real-estate/use-left-boxes"

const errorMessage = (error: unknown) =>
  describeAuthError(error instanceof Error ? error.message : "") ?? "The Real estate settings could not be saved. Please try again."

const priceBox = (cents: number | null) => (cents === null ? "" : String(cents / 100))

const PRICE_WORDS = "It has to be a price of at least $0.50, such as 40 or 39.99."

/** A typed price in cents, null for an empty box, or "wrong" for anything that is not a price. */
function readPrice(text: string): number | null | "wrong" {
  const typed = text.trim().replace(/^\$/, "")
  if (!typed) return null
  if (!/^\d+(?:\.\d{1,2})?$/.test(typed)) return "wrong"
  const cents = Math.round(Number(typed) * 100)
  return cents >= FEE_MIN_CENTS && cents <= FEE_MAX_CENTS ? cents : "wrong"
}

const rateBox = (bps: number | null) => (bps === null ? "" : String(bps / 100))

/** A typed yearly rate in hundredths of a percent, null for an empty box, or "wrong". */
function readRate(text: string): number | null | "wrong" {
  const typed = text.trim().replace(/%$/, "").trim()
  if (!typed) return null
  if (!/^\d+(?:\.\d{1,2})?$/.test(typed)) return "wrong"
  const bps = Math.round(Number(typed) * 100)
  return bps >= MORTGAGE_RATE_MIN_BPS && bps <= MORTGAGE_RATE_MAX_BPS ? bps : "wrong"
}

/** A typed whole number of free properties, or "wrong". */
function readFree(text: string): number | "wrong" {
  const typed = text.trim()
  const count = Number(typed)
  return typed && Number.isInteger(count) && count >= 0 && count <= FREE_PROPERTIES_MAX ? count : "wrong"
}

/** A typed currency as it is saved, or "wrong", which three letters can never spell. */
function readCurrency(text: string): string {
  const typed = text.trim().toLowerCase()
  return /^[a-z]{3}$/.test(typed) ? typed : "wrong"
}

type Box = "free" | "sale" | "rent" | "currency" | "rate"

/**
 * Settings → Directory → Real estate (task real-estate/01, Parts 10, 12 and
 * 28): which listing Types may add properties, how many each listing has
 * free, what one more costs, and the rate the payment estimate starts from.
 * Every answer saves itself, a tick at once and a typed one when its box is
 * left. A typed answer that can't be saved marks its box with the reason
 * under it, until it is put right (polish/18, Part 21).
 */
export function RealEstateSettingsCard() {
  const [form, setForm] = React.useState<RealEstateSettingsForm | null>(null)
  const [free, setFree] = React.useState("")
  const [sale, setSale] = React.useState("")
  const [rent, setRent] = React.useState("")
  const [currency, setCurrency] = React.useState("")
  const [rate, setRate] = React.useState("")
  const [save, saving] = useAsyncAction(errorMessage)

  const boxes = useLeftBoxes<Box>()
  const read = useLoad(loadRealEstateSettings, () => "The Real estate settings could not be loaded.", {
    onLoad: (loaded) => {
      setForm(loaded)
      setFree(String(loaded.settings.freeProperties))
      setSale(priceBox(loaded.settings.saleFeeCents))
      setRent(priceBox(loaded.settings.rentFeeCents))
      setCurrency(loaded.settings.currency.toUpperCase())
      setRate(rateBox(loaded.settings.mortgageRateBps))
    },
  })

  const card = (children: React.ReactNode) => (
    <CollapsibleSettingsCard
      storageId="directory-real-estate"
      title="Real estate"
      description="Who can add properties besides you, what one costs them, and the rate the payment estimate starts from."
      contentClassName="space-y-6"
    >
      {children}
    </CollapsibleSettingsCard>
  )
  if (!form) {
    return card(read.error ? <ErrorRow message={read.error} onRetry={read.retry} /> : <LoadingRow label="Reading…" />)
  }

  const { settings } = form
  /** Shows the change at once, and puts the old answers back if the save is refused. */
  const persist = (patch: Partial<RealEstateSettings>) => {
    const previous = form
    setForm({ ...form, settings: { ...settings, ...patch } })
    void save(async () => {
      const saved = await saveRealEstateSettingsPart(patch)
      setForm((current) => (current ? { ...current, settings: saved } : current))
    }).then((done) => {
      if (!done) setForm(previous)
    })
  }

  const typed = {
    free: readFree(free),
    sale: readPrice(sale),
    rent: readPrice(rent),
    currency: readCurrency(currency),
    rate: readRate(rate),
  }
  const problems = boxes.shown({
    ...(typed.free === "wrong" ? { free: `It has to be a whole number from 0 to ${FREE_PROPERTIES_MAX}.` } : {}),
    ...(typed.sale === "wrong" ? { sale: PRICE_WORDS } : {}),
    ...(typed.rent === "wrong" ? { rent: PRICE_WORDS } : {}),
    ...(typed.currency === "wrong" ? { currency: "It has to be three letters, such as CAD." } : {}),
    ...(typed.rate === "wrong" ? { rate: "It has to be a percent from 0.01 to 30, such as 4.79." } : {}),
  })
  /** The box was left: one that can be read is saved when it changed, and one that can't is marked. */
  const leave = <Key extends keyof RealEstateSettings>(box: Box, key: Key, value: RealEstateSettings[Key] | "wrong") => {
    boxes.leave(box)
    if (value !== "wrong" && value !== settings[key]) persist({ [key]: value })
  }
  /** What a box says about itself: red, with the reason under it read out with it. */
  const marked = (box: Box, id: string) => ({
    "aria-invalid": Boolean(problems[box]) || undefined,
    "aria-describedby": problems[box] ? `${id}-problem` : undefined,
  })

  const charges = settings.saleFeeCents !== null || settings.rentFeeCents !== null

  return card(
    <>
      <div className="grid gap-2" role="group" aria-labelledby="real-estate-who">
        <FieldLabel
          id="real-estate-who"
          hint="An owner whose listing has one of these Types gets a Properties card on My listings. Tick none and only you add properties. Unticking a Type leaves its properties up until they end."
        >
          Who can add properties
        </FieldLabel>
        {form.types.length ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {form.types.map((type) => {
              const id = `real-estate-type-${type.id}`
              const ticked = settings.posterTypeIds.includes(type.id)
              return (
                <div key={type.id} className="flex items-center gap-2">
                  <Checkbox
                    id={id}
                    checked={ticked}
                    disabled={saving}
                    onCheckedChange={(checked) =>
                      persist({
                        posterTypeIds:
                          checked === true
                            ? [...settings.posterTypeIds, type.id]
                            : settings.posterTypeIds.filter((each) => each !== type.id),
                      })
                    }
                  />
                  <label htmlFor={id} className="text-sm">
                    {type.name}
                  </label>
                </div>
              )
            })}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            This site has no Types yet. Add one on the Types row of Listings, such as Real estate agent.
          </p>
        )}
      </div>

      <div className="grid max-w-xs gap-2">
        <FieldLabel
          htmlFor="real-estate-free"
          hint="How many one listing can have up or waiting before the next one costs. Yours never count."
        >
          Free properties for each listing
        </FieldLabel>
        <Input
          id="real-estate-free"
          type="number"
          min={0}
          max={FREE_PROPERTIES_MAX}
          value={free}
          onChange={(event) => setFree(event.target.value)}
          onBlur={() => leave("free", "freeProperties", typed.free)}
          {...marked("free", "real-estate-free")}
        />
        <Problem id="real-estate-free" words={problems.free} />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="grid gap-2">
          <FieldLabel
            htmlFor="real-estate-sale-price"
            hint={`What one more property for sale costs, for its ${REAL_ESTATE_DAYS.sale} days. Leave it empty and nobody can buy one.`}
          >
            Price, for sale
          </FieldLabel>
          <Input
            id="real-estate-sale-price"
            inputMode="decimal"
            placeholder="No price"
            value={sale}
            onChange={(event) => setSale(event.target.value)}
            onBlur={() => leave("sale", "saleFeeCents", typed.sale)}
            {...marked("sale", "real-estate-sale-price")}
          />
          <Problem id="real-estate-sale-price" words={problems.sale} />
        </div>
        <div className="grid gap-2">
          <FieldLabel
            htmlFor="real-estate-rent-price"
            hint={`What one more rental costs, for its ${REAL_ESTATE_DAYS.rent} days. Leave it empty and nobody can buy one.`}
          >
            Price, for rent
          </FieldLabel>
          <Input
            id="real-estate-rent-price"
            inputMode="decimal"
            placeholder="No price"
            value={rent}
            onChange={(event) => setRent(event.target.value)}
            onBlur={() => leave("rent", "rentFeeCents", typed.rent)}
            {...marked("rent", "real-estate-rent-price")}
          />
          <Problem id="real-estate-rent-price" words={problems.rent} />
        </div>
        <div className="grid gap-2">
          <FieldLabel htmlFor="real-estate-currency" hint="Three letters, such as CAD or USD. Both prices are charged in it.">
            Currency
          </FieldLabel>
          <Input
            id="real-estate-currency"
            maxLength={3}
            value={currency}
            onChange={(event) => setCurrency(event.target.value.toUpperCase())}
            onBlur={() => leave("currency", "currency", typed.currency)}
            {...marked("currency", "real-estate-currency")}
          />
          <Problem id="real-estate-currency" words={problems.currency} />
        </div>
      </div>

      <div className="grid max-w-xs gap-2">
        <FieldLabel
          htmlFor="real-estate-rate"
          hint="A property for sale shows a monthly payment estimate that starts from this yearly rate. A visitor can change it on the page. Leave it empty and no page shows an estimate."
        >
          Rate for the payment estimate, in percent
        </FieldLabel>
        <Input
          id="real-estate-rate"
          inputMode="decimal"
          placeholder="No estimate"
          value={rate}
          onChange={(event) => setRate(event.target.value)}
          onBlur={() => leave("rate", "mortgageRateBps", typed.rate)}
          {...marked("rate", "real-estate-rate")}
        />
        <Problem id="real-estate-rate" words={problems.rate} />
      </div>

      <p className="text-sm text-muted-foreground">
        {charges
          ? form.paymentsReady
            ? "Somebody with no listing pays from their first property, through Post a property."
            : "No price can be charged until your Stripe keys are saved in Settings, Payments. Until then a listing stops at its free properties, and Post a property is off."
          : "With no price, a listing stops at its free properties, and Post a property is off."}
      </p>
    </>
  )
}
