import { createServerFn } from "@tanstack/react-start"

import { invalidateDashboardBootstrap } from "@/lib/trade/dashboard-bootstrap-cache"
import { createErrorMessage } from "@/lib/api/error-message"
import {
  liquidationWarningSchema,
  type LiquidationWarning,
} from "@/lib/trade/liquidation-warning"
import { userPost } from "@/server/guards"
import { saveLiquidationWarning } from "@/server/trade/prefs"

const saveFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(liquidationWarningSchema)
  .handler(({ data, context }) => saveLiquidationWarning(context.user.id, data))

export async function saveLiquidationWarningSettings(
  value: LiquidationWarning
) {
  const warning = await saveFn({ data: value })
  invalidateDashboardBootstrap()
  return warning
}

export const getLiquidationWarningSaveErrorMessage = createErrorMessage(
  {},
  "The liquidation warning could not be saved. Try again."
)
