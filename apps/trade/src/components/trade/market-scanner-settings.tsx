import * as React from "react"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
} from "@/components/ui/dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Checkbox } from "@/components/ui/checkbox"
import { DisabledReason } from "@/components/ui/disabled-reason"
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select"
import { CANDLE_INTERVALS, type ProtocolId } from "@/lib/protocols/contracts"
import { getLiveAdapter } from "@/lib/protocols/live-registry"
import { saveMarketScannerSettings } from "@/lib/api/trade/market-scanner"
import {
  scannerSettingsSchema,
  type ScannerSettings,
} from "@/lib/trade/market-scanner"
import { useAutoSave } from "@/lib/hooks/use-auto-save"

/** The two boxes under Price move. Both ticked is the both-ways rule. */
const MOVE_DIRECTIONS = [
  { id: "up" as const, label: "Price rises" },
  { id: "down" as const, label: "Price falls" },
]

/** The boxes a number is typed into. Each keeps its text while it is typed. */
type NumberKey =
  | "priceIncreasePct"
  | "volumeMultiple"
  | "minimumVolumeUsd"
  | "atrPeriod"
  | "volatilityMultiple"

function numbersOf(settings: ScannerSettings): Record<NumberKey, string> {
  return {
    priceIncreasePct: String(settings.priceIncreasePct),
    volumeMultiple: String(settings.volumeMultiple),
    minimumVolumeUsd: String(settings.minimumVolumeUsd),
    atrPeriod: String(settings.atrPeriod),
    volatilityMultiple: String(settings.volatilityMultiple),
  }
}

/** What a box's text means as a setting, or null while it is not one yet. */
function readNumber(key: NumberKey, text: string): number | null {
  if (text.trim() === "") return null
  const parsed = scannerSettingsSchema.shape[key].safeParse(Number(text))
  return parsed.success ? parsed.data : null
}

/**
 * The Scanner's settings window. Every change saves itself, the UI standard's
 * rule for a settings surface (Tyler, 9 Oct 2026, about Pomoder's settings
 * page: "it has to be auto save"), so the window ends with Done and never
 * asks about unsaved edits.
 *
 * `draft` is always a whole set of settings the server would take. A number
 * box holds its own text beside it, and only a number inside the box's range
 * reaches the draft, so a box cleared to type a new figure saves nothing and
 * blocks nothing. A save the server refuses puts the last saved settings back.
 */
export function MarketScannerSettings({
  settings: opening,
  venues,
  onSaved,
  onClose,
  triggerRef,
}: {
  settings: ScannerSettings
  venues: { protocol: ProtocolId; label: string }[]
  /** Each save's answer, so the list behind the window scans by it at once. */
  onSaved: (next: ScannerSettings) => void
  onClose: () => void
  triggerRef: React.RefObject<HTMLButtonElement | null>
}) {
  // Read once: a save's answer comes back through the same prop, and must not
  // restart the window that is being typed in. Older saved settings take the
  // defaults for newer fields here, before anything is compared.
  const [initial] = React.useState(() => scannerSettingsSchema.parse(opening))
  const lastSaved = React.useRef(initial)
  const [numbers, setNumbers] = React.useState(() => numbersOf(initial))
  const {
    value: draft,
    latest,
    change,
    reset,
  } = useAutoSave(initial, {
    save: async (next) => {
      // A save that waited behind one the server refused belongs to a draft
      // that has since been put back, so it is not sent.
      if (JSON.stringify(next) !== JSON.stringify(latest())) return false
      try {
        const saved = await saveMarketScannerSettings(next)
        lastSaved.current = next
        onSaved(saved)
      } catch (error) {
        reset(lastSaved.current)
        setNumbers(numbersOf(lastSaved.current))
        throw error
      }
    },
    describeError: () =>
      "Could not save Market scanner settings, so the last saved ones are back. Make the change again.",
  })
  const setDraft = (next: ScannerSettings) => change(() => next)
  const numberField = (
    key: NumberKey,
    label: string,
    hint: string,
    min: number,
    max: number,
    step = "any"
  ) => (
    <div className="grid gap-2">
      <FieldLabel htmlFor={`scanner-${key}`} hint={hint}>
        {label}
      </FieldLabel>
      <Input
        id={`scanner-${key}`}
        type="number"
        min={min}
        max={max}
        step={step}
        value={numbers[key]}
        aria-invalid={readNumber(key, numbers[key]) === null || undefined}
        aria-describedby={
          readNumber(key, numbers[key]) === null
            ? `scanner-${key}-range`
            : undefined
        }
        onChange={(event) => {
          setNumbers({ ...numbers, [key]: event.target.value })
          const next = readNumber(key, event.target.value)
          if (next !== null) setDraft({ ...draft, [key]: next })
        }}
        // Left holding something that is not a setting, the box goes back to
        // the figure in force.
        onBlur={() => setNumbers({ ...numbers, [key]: String(draft[key]) })}
      />
      {readNumber(key, numbers[key]) === null ? (
        <p id={`scanner-${key}-range`} className="text-xs text-destructive">
          Enter a {step === "1" ? "whole number" : "number"} from{" "}
          {min.toLocaleString()} to {max.toLocaleString()}. Until then the
          scanner keeps using {draft[key].toLocaleString()}.
        </p>
      ) : null}
    </div>
  )
  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent
        variant="admin"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          triggerRef.current?.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>Market scanner settings</DialogTitle>
          <DialogDescription>
            Choose the move you want to find. Each change saves itself.
            Matches stay in your list until you delete them.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Card size="sm">
            <CardHeader>
              <CardTitle>Scan conditions</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="flex items-center justify-between gap-2">
                <FieldLabel htmlFor="scanner-enabled">
                  Enable scanner
                </FieldLabel>
                <Switch
                  id="scanner-enabled"
                  checked={draft.enabled}
                  onCheckedChange={(enabled) =>
                    setDraft({ ...draft, enabled })
                  }
                />
              </div>
              <div className="grid gap-2">
                <FieldLabel htmlFor="scanner-mode">
                  Find markets by
                </FieldLabel>
                <Select
                  value={draft.mode}
                  onValueChange={(mode: ScannerSettings["mode"]) =>
                    setDraft({ ...draft, mode })
                  }
                >
                  <SelectTrigger id="scanner-mode">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="price">Price move</SelectItem>
                    <SelectItem value="volume">
                      Unusual trading volume
                    </SelectItem>
                    <SelectItem value="volatility">
                      Unusually large candle movement
                    </SelectItem>
                    <SelectItem value="both">
                      Volume and candle movement
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button
                variant="outline"
                onClick={() => {
                  setDraft({
                    ...draft,
                    enabled: true,
                    mode: "price",
                    priceIncreasePct: 5,
                    priceDirection: "up",
                    priceWindowSeconds: 60,
                  })
                  setNumbers({ ...numbers, priceIncreasePct: "5" })
                }}
              >
                Use 5% rise in 1 minute
              </Button>
              <fieldset className="grid gap-4">
                <legend className="mb-2 text-sm font-medium">
                  Exchanges
                </legend>
                {venues.map((venue) => (
                  <div
                    key={venue.protocol}
                    className="flex items-center gap-2"
                  >
                    {/* The last ticked exchange cannot be unticked, as
                        with Which way below: a scanner with no exchange
                        finds nothing, and the server will not save one. */}
                    <DisabledReason
                      disabled={
                        draft.exchanges.length === 1 &&
                        draft.exchanges[0] === venue.protocol
                      }
                      reason="One exchange has to stay ticked. Tick another one first."
                    >
                      <Checkbox
                        id={`scanner-${venue.protocol}`}
                        checked={draft.exchanges.includes(venue.protocol)}
                        disabled={
                          draft.exchanges.length === 1 &&
                          draft.exchanges[0] === venue.protocol
                        }
                        onCheckedChange={(checked) =>
                          setDraft({
                            ...draft,
                            exchanges: checked
                              ? [...draft.exchanges, venue.protocol]
                              : draft.exchanges.filter(
                                  (id) => id !== venue.protocol
                                ),
                          })
                        }
                      />
                    </DisabledReason>
                    <FieldLabel htmlFor={`scanner-${venue.protocol}`}>
                      {venue.label}
                      {!getLiveAdapter(venue.protocol)?.watchFigures
                        ? " · live scanning unavailable"
                        : ""}
                    </FieldLabel>
                  </div>
                ))}
              </fieldset>
            </CardContent>
          </Card>
          {draft.mode === "price" ? (
            <Card size="sm">
              <CardHeader>
                <CardTitle>Price move</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4">
                {numberField(
                  "priceIncreasePct",
                  "Price moves at least (%)",
                  "5 means a market going from $100 to $105, or to $95, qualifies.",
                  0.1,
                  1000
                )}
                {/* Two boxes rather than a third dropdown: both ticked is
                    the both-ways rule, and it reads as one question. The
                    last ticked box cannot be unticked, because a rule that
                    watches for neither direction finds nothing. */}
                <fieldset className="grid gap-4">
                  <legend className="mb-2 text-sm font-medium">
                    Which way
                  </legend>
                  {MOVE_DIRECTIONS.map((option) => {
                    const checked =
                      draft.priceDirection === option.id ||
                      draft.priceDirection === "both"
                    const onlyOne = checked && draft.priceDirection !== "both"
                    return (
                      <div
                        key={option.id}
                        className="flex items-center gap-2"
                      >
                        <DisabledReason
                          disabled={onlyOne}
                          reason="One direction has to stay ticked. Tick the other one first."
                        >
                          <Checkbox
                            id={`scanner-move-${option.id}`}
                            checked={checked}
                            disabled={onlyOne}
                            onCheckedChange={(ticked) =>
                              setDraft({
                                ...draft,
                                priceDirection: ticked
                                  ? "both"
                                  : option.id === "up"
                                    ? "down"
                                    : "up",
                              })
                            }
                          />
                        </DisabledReason>
                        <FieldLabel htmlFor={`scanner-move-${option.id}`}>
                          {option.label}
                        </FieldLabel>
                      </div>
                    )
                  })}
                </fieldset>
                <div className="grid gap-2">
                  <FieldLabel htmlFor="scanner-price-window">
                    Within the last
                  </FieldLabel>
                  <Select
                    value={String(draft.priceWindowSeconds)}
                    onValueChange={(value) =>
                      setDraft({
                        ...draft,
                        priceWindowSeconds: value === "60" ? 60 : 300,
                      })
                    }
                  >
                    <SelectTrigger id="scanner-price-window">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="60">1 minute</SelectItem>
                      <SelectItem value="300">5 minutes</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <p className="text-sm text-muted-foreground">
                  Show a market when its price is at least{" "}
                  {draft.priceIncreasePct}%{" "}
                  {draft.priceDirection === "up"
                    ? "higher than"
                    : draft.priceDirection === "down"
                      ? "lower than"
                      : "higher or lower than"}{" "}
                  {draft.priceWindowSeconds / 60} minute
                  {draft.priceWindowSeconds === 60 ? "" : "s"} ago. The
                  percentage shown is saved when the market is found. Scanning
                  needs that much price history before finding matches.
                </p>
              </CardContent>
            </Card>
          ) : (
            <>
              <Card size="sm">
                <CardHeader>
                  <CardTitle>Volume</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4">
                  {numberField(
                    "volumeMultiple",
                    "At least N times usual volume",
                    "Estimated last-minute volume divided by daily volume / 1,440.",
                    0.1,
                    1000
                  )}
                  {numberField(
                    "minimumVolumeUsd",
                    "Minimum estimated dollars per minute",
                    "Markets below your account's minimum daily volume are also excluded.",
                    0,
                    1e12
                  )}
                </CardContent>
              </Card>
              <Card size="sm">
                <CardHeader>
                  <CardTitle>Volatility and price change</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4">
                  <div className="grid gap-2">
                    <FieldLabel
                      htmlFor="scanner-interval"
                      hint="Candle measurements follow the 20 busiest supported markets across selected exchanges. Other volume matches show a dash for price change. Candles are live and still forming."
                    >
                      Candle timeframe
                    </FieldLabel>
                    <Select
                      value={draft.interval}
                      onValueChange={(
                        interval: ScannerSettings["interval"]
                      ) => setDraft({ ...draft, interval })}
                    >
                      <SelectTrigger id="scanner-interval">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CANDLE_INTERVALS.map((interval) => (
                          <SelectItem key={interval} value={interval}>
                            {interval}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {numberField(
                    "atrPeriod",
                    "Average true range lookback",
                    "Average movement including price gaps across preceding finished candles. The current candle is excluded.",
                    2,
                    100,
                    "1"
                  )}
                  {numberField(
                    "volatilityMultiple",
                    "At least N times normal movement",
                    "Current candle high minus low, divided by preceding average true range. Compares a forming candle with whole finished candles.",
                    0.1,
                    1000
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" onClick={onClose}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
