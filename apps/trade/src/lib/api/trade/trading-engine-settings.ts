import { createServerFn } from "@tanstack/react-start"

import { createErrorMessage } from "@/lib/api/error-message"
import type { AsterMarginModeSetting } from "@/lib/trade/aster-margin-mode"
import type { EngineUptime } from "@/lib/trade/engine-uptime"
import type { EngineErrorRow } from "@/lib/trade/engine-errors"
import type { LiquidationWarning } from "@/lib/trade/liquidation-warning"
import type { OrderStyle } from "@/lib/trade/order-style"
import type { WorkersDashboard } from "@/lib/trade/workers"
import { adminGet } from "@/server/guards"
import { loadRememberedAsterMarginModeSettings } from "@/server/protocols/aster-margin-mode"
import { listEngineErrors } from "@/server/trade/engine-errors"
import { loadEngineUptime } from "@/server/trade/engine-uptime"
import { loadLiquidationWarning, loadOrderStyle } from "@/server/trade/prefs"
import { workersDashboard } from "@/server/trade/workers"

export type TradingEngineSettingsPage = {
  workers: WorkersDashboard
  liquidationWarning: LiquidationWarning
  asterMargins: AsterMarginModeSetting[] | null
  orderStyle: OrderStyle
}

const loadFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<TradingEngineSettingsPage> => {
    const [
      workers,
      liquidationWarning,
      asterMargins,
      orderStyle,
    ] = await Promise.all([
      workersDashboard(true),
      loadLiquidationWarning(context.user.id),
      loadRememberedAsterMarginModeSettings(context.user.id).catch(() => null),
      loadOrderStyle(context.user.id),
    ])

    return {
      workers,
      liquidationWarning,
      asterMargins,
      orderStyle,
    }
  })

export function loadTradingEngineSettingsPage() {
  return loadFn()
}

export const getTradingEngineSettingsErrorMessage = createErrorMessage(
  {},
  "The trading engine settings could not be loaded. Try again."
)

/**
 * The engine's two logs, one read for each Overview widget. They are apart from
 * Overview's own read, which every member has: what the engine does is an
 * admin's to see.
 */
const loadDowntimeFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler((): Promise<EngineUptime> => loadEngineUptime())

const loadErrorsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler((): Promise<EngineErrorRow[]> => listEngineErrors())

/** When the engine was down in the last 30 days. */
export function loadEngineDowntime() {
  return loadDowntimeFn()
}

/** What the engine has got wrong lately, newest first. */
export function loadEngineErrors() {
  return loadErrorsFn()
}

export const getEngineDowntimeErrorMessage = createErrorMessage({}, "The engine's downtime could not be loaded. Try again.")

export const getEngineErrorsErrorMessage = createErrorMessage({}, "The engine's errors could not be loaded. Try again.")
