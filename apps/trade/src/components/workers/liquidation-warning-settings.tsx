import * as React from "react"
import { TriangleAlertIcon } from "lucide-react"

import { BoxRow } from "@/components/trade/setting-rows"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  getLiquidationWarningSaveErrorMessage,
  saveLiquidationWarningSettings,
} from "@/lib/api/trade/liquidation-warning-settings"
import { useAutoSave } from "@/lib/hooks/use-auto-save"
import type { LiquidationWarning } from "@/lib/trade/liquidation-warning"
import { showErrorToast } from "@/lib/toast/error-toast"

/** The most each box takes. */
const MOST = { usd: 1_000_000_000, pct: 100 }

type Box = keyof LiquidationWarning

/** The number typed, null for an empty box (off), undefined when wrong. */
function readBox(
  box: Box,
  { value: text, validity }: HTMLInputElement
): number | null | undefined {
  if (validity.badInput) return undefined
  if (text.trim() === "") return null
  const number = Number(text)
  return Number.isFinite(number) && number > 0 && number <= MOST[box]
    ? number
    : undefined
}

/** What the row says: "$50 or 5 of 100", or Off with both boxes blank. */
function warningWords({ usd, pct }: LiquidationWarning) {
  const words = [
    usd === null ? null : `$${usd.toLocaleString("en-US")}`,
    pct === null ? null : `${pct.toLocaleString("en-US")} of 100`,
  ].filter((part) => part !== null)
  return words.length ? words.join(" or ") : "Off"
}

/** The account's own liquidation warning, two distances in the small box its row drops. */
export function LiquidationWarningRow({
  saved,
  onSaved,
}: {
  saved: LiquidationWarning
  onSaved: (warning: LiquidationWarning) => void
}) {
  return (
    <BoxRow
      icon={<TriangleAlertIcon />}
      label="Liquidation warning"
      value={warningWords(saved)}
      empty={saved.usd === null && saved.pct === null}
      tip="Sends one notice when a worked position crosses either distance. Used for every wallet whose own warning fields are blank. Leave both blank to switch it off."
    >
      <WarningDistances saved={saved} onSaved={onSaved} />
    </BoxRow>
  )
}

function WarningDistances({
  saved,
  onSaved,
}: {
  saved: LiquidationWarning
  onSaved: (warning: LiquidationWarning) => void
}) {
  // What has been typed in each box. One that is missing shows what the
  // account holds.
  const [typed, setTyped] = React.useState<Partial<Record<Box, string>>>({})
  // What the account holds, for the box that is untouched or wrong.
  const account = React.useRef(saved)
  React.useEffect(() => {
    account.current = saved
  }, [saved])
  // The draft holds only the boxes typed in, undefined while one is wrong. Both
  // distances are saved together, so a wrong one goes as the account has it and
  // never holds up the other.
  const {
    value: draft,
    change,
    saveNow,
  } = useAutoSave<Partial<LiquidationWarning>>(
    {},
    {
      save: async ({ usd, pct }) => {
        const before = account.current
        const warning = {
          usd: usd === undefined ? before.usd : usd,
          pct: pct === undefined ? before.pct : pct,
        }
        if (warning.usd === before.usd && warning.pct === before.pct)
          return false
        await saveLiquidationWarningSettings(warning)
        account.current = warning
        onSaved(warning)
      },
      describeError: getLiquidationWarningSaveErrorMessage,
    }
  )

  const boxProps = (box: Box) => {
    const finish = (input: HTMLInputElement) => {
      if (typed[box] === undefined) return
      if (readBox(box, input) === undefined) {
        showErrorToast(
          "Enter positive amounts. Out of 100 cannot be above 100."
        )
        return
      }
      void saveNow()
    }
    return {
      id: `liquidation-warning-${box}`,
      type: "number",
      inputMode: "decimal" as const,
      min: 0.01,
      max: MOST[box],
      step: "any",
      placeholder: "Off",
      value: typed[box] ?? String(saved[box] ?? ""),
      "aria-invalid": (box in draft && draft[box] === undefined) || undefined,
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
        const input = event.target
        const value = readBox(box, input)
        setTyped((now) => ({ ...now, [box]: input.value }))
        change((now) => ({ ...now, [box]: value }))
      },
      onBlur: (event: React.FocusEvent<HTMLInputElement>) =>
        finish(event.currentTarget),
      onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Enter") finish(event.currentTarget)
      },
    }
  }

  return (
    <fieldset className="grid grid-cols-2 items-end gap-2">
      <legend className="sr-only">Liquidation warning distances</legend>
      <div className="grid gap-1">
        <Label htmlFor="liquidation-warning-usd">Dollars away</Label>
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">
            $
          </span>
          <Input className="pl-7" {...boxProps("usd")} />
        </div>
      </div>
      <div className="grid gap-1">
        <Label htmlFor="liquidation-warning-pct">Out of 100 away</Label>
        <div className="relative">
          <Input className="pr-12" {...boxProps("pct")} />
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
            /100
          </span>
        </div>
      </div>
    </fieldset>
  )
}
