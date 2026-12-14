import { afterEach, describe, expect, it, vi } from "vitest"

import { directorySiteUrl } from "./site-url"

const torontoSite = { subdomain: "eat-drink-toronto", customDomain: "eatdrinktoronto.com" }
const plainSite = { subdomain: "eat-drink-toronto", customDomain: null }

afterEach(() => {
  vi.unstubAllEnvs()
})

describe("directorySiteUrl", () => {
  it("links a site with its own domain to the local copy while the app runs on this computer", () => {
    vi.stubEnv("NODE_ENV", "development")
    vi.stubEnv("CUSTOM_SHELL_API_ENV", "")
    vi.stubEnv("CUSTOM_SHELL_APP_URL", "")
    vi.stubEnv("CUSTOM_SHELL_WORKSPACE_BASE_DOMAIN", "localhost")

    const url = new URL(directorySiteUrl(torontoSite))
    expect(url.hostname).toBe("eat-drink-toronto.localhost")
    expect(url.protocol).toBe("http:")
    expect(new URL(directorySiteUrl(plainSite)).hostname).toBe("eat-drink-toronto.localhost")
  })

  it("links a site with its own domain there on the live server", () => {
    vi.stubEnv("NODE_ENV", "production")
    vi.stubEnv("CUSTOM_SHELL_APP_URL", "https://directory.barelycompany.com")
    vi.stubEnv("CUSTOM_SHELL_WORKSPACE_BASE_DOMAIN", "barelycompany.com")

    expect(directorySiteUrl(torontoSite)).toBe("https://eatdrinktoronto.com")
    expect(directorySiteUrl(plainSite)).toBe("https://eat-drink-toronto.barelycompany.com")
  })

  it("still links a site with its own domain on a live server missing its address", () => {
    vi.stubEnv("NODE_ENV", "production")
    vi.stubEnv("CUSTOM_SHELL_APP_URL", "")

    expect(directorySiteUrl(torontoSite)).toBe("https://eatdrinktoronto.com")
  })
})
