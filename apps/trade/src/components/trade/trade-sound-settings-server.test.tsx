import { renderToString } from "react-dom/server"
import { expect, it, vi } from "vitest"

vi.mock("@/components/trade/line-alert-settings", () => ({
  LineAlertRow: () => null,
}))
vi.mock("@/lib/api/trade/notice-links", () => ({
  loadTradeSoundEvents: vi.fn(),
}))
vi.mock("@/lib/api/trade/trade-sound-settings", () => ({
  getTradeSoundSettingsLoadErrorMessage: vi.fn(),
  getTradeSoundSettingsSaveErrorMessage: vi.fn(),
  loadTradeSoundSettings: vi.fn(),
  saveTradeSoundSettings: vi.fn(),
}))

import { SoundsToggle } from "@/components/trade/trade-sound-settings"
import {
  readTradeSoundBootstrap,
  seedTradeSounds,
} from "@/lib/trade/trade-sounds"

// This file runs with no browser, as the server does when it draws a page.
it("never draws one account's sound switches into the next person's page", () => {
  seedTradeSounds({
    settings: { fillsAndStops: true, alerts: true },
    events: [{ id: "fill-1", kind: "fill", createdAt: 1_000 }],
    cursor: { afterAt: 1_000, afterId: "fill-1" },
    error: null,
  })

  const page = renderToString(<SoundsToggle />)

  expect(page).toContain("Fills and stops, Reading…")
  expect(page).toContain("Price alerts, Reading…")
  expect(readTradeSoundBootstrap()).toBeNull()
})
