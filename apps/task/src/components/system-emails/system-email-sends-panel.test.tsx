import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("@/lib/api/email/system-emails", () => ({
  getSystemEmailErrorMessage: (error: unknown) => String(error),
  loadSystemEmailSends: vi.fn(),
}))

import { SystemEmailSends } from "@/components/system-emails/system-email-sends-panel"

describe("SystemEmailSends", () => {
  it("says it is reading before the first answer, with no heading of its own", () => {
    const markup = renderToStaticMarkup(<SystemEmailSends kind="verify-email" refreshToken={0} />)

    expect(markup).toContain("Loading recent sends…")
    expect(markup).not.toContain("<h2")
  })
})
