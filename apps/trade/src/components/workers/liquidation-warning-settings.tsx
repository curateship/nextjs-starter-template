import * as React from "react"
import { useRouter } from "@tanstack/react-router"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  getLiquidationWarningLoadErrorMessage,
  getLiquidationWarningSaveErrorMessage,
  loadLiquidationWarningSettings,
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

export function LiquidationWarningSettings({
  initialValue,
}: {
  initialValue?: LiquidationWarning
}) {
  const [read, setRead] = React.useState<LiquidationWarning>()
  const saved = initialValue ?? read
  const [loadFailed, setLoadFailed] = React.useState(false)

  const load = React.useCallback(() => {
    void loadLiquidationWarningSettings()
      .then(setRead)
      .catch((error) => {
        setLoadFailed(true)
        showErrorToast(getLiquidationWarningLoadErrorMessage(error))
      })
  }, [])

  const missing = saved === undefined
  React.useEffect(() => {
    if (missing) load()
  }, [missing, load])

  if (saved === undefined) {
    return (
      <div className="flex items-center justify-between gap-3 border-t p-4">
        <p className="text-sm text-muted-foreground">
          {loadFailed
            ? "The liquidation warning could not be loaded."
            : "Reading the liquidation warning"}
        </p>
        {loadFailed ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setLoadFailed(false)
              load()
            }}
          >
            Try again
          </Button>
        ) : null}
      </div>
    )
  }

  return (
    <div className="grid gap-4 border-t p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
      <div>
        <h3 className="font-medium">Warn before liquidation</h3>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          These are the fallback distances for wallets with blank warning
          fields. Send one notice when a worked position crosses either
          distance. Leave both blank to switch off the account default.
        </p>
      </div>
      <WarningDistances saved={saved} />
    </div>
  )
}

function WarningDistances({ saved }: { saved: LiquidationWarning }) {
  const router = useRouter()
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
        // Settings keeps what this page last read, so coming back must not show
        // the old distance.
        void router.invalidate()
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
    <fieldset className="flex flex-wrap items-end gap-2">
      <legend className="sr-only">Liquidation warning distances</legend>
      <div className="grid gap-1">
        <Label htmlFor="liquidation-warning-usd">Dollars away</Label>
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">
            $
          </span>
          <Input className="w-32 pl-7" {...boxProps("usd")} />
        </div>
      </div>
      <div className="grid gap-1">
        <Label htmlFor="liquidation-warning-pct">Out of 100 away</Label>
        <div className="relative">
          <Input className="w-36 pr-12" {...boxProps("pct")} />
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
            /100
          </span>
        </div>
      </div>
    </fieldset>
  )
}
