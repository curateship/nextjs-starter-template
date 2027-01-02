// @vitest-environment jsdom

import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The page `/verify-email?token=…` draws for each answer the link gets, and
 * that somebody already signed in still has their link read (Tyler, 14 Dec
 * 2026: it sent an admin to their dashboard and left the new account
 * unverified).
 */

const route = vi.hoisted(() => ({ token: "t" as string | undefined, redirect: undefined as string | undefined }))
const auth = vi.hoisted(() => ({
  verifyEmail: vi.fn(),
  loadSignInOptions: vi.fn(),
  loadCurrentUser: vi.fn(),
}))

vi.mock("@tanstack/react-router", () => ({
  redirect: (to: unknown) => ({ redirectedTo: to }),
  createFileRoute:
    () =>
    (options: Record<string, unknown>) => ({
      options,
      useSearch: () => ({ token: route.token, redirect: route.redirect }),
      useLoaderData: () => ({ linkExpiry: undefined }),
    }),
  Link: ({
    to,
    search,
    children,
    ...props
  }: React.ComponentProps<"a"> & { to: string; search?: { redirect?: string } }) => (
    <a {...props} href={search?.redirect ? `${to}?redirect=${search.redirect}` : to}>
      {children}
    </a>
  ),
}))

vi.mock("@/components/shell/auth-shell", () => ({
  authLinkClassName: "",
  AuthShell: ({
    title,
    footer,
    children,
  }: {
    title: string
    footer?: React.ReactNode
    children: React.ReactNode
  }) => (
    <div>
      <h1>{title}</h1>
      {children}
      {footer}
    </div>
  ),
}))

vi.mock("@/components/shell/route-error", () => ({
  visitorRouteErrorComponent: () => () => null,
}))

vi.mock("@/lib/api/auth/auth", () => ({
  getAuthErrorMessage: () => "This link is invalid or has expired.",
  loadCurrentUser: auth.loadCurrentUser,
  loadSignInOptions: auth.loadSignInOptions,
  resendVerification: vi.fn(),
  verifyEmail: auth.verifyEmail,
}))

vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn() }))

import { Route } from "@/routes/verify-email"

let container: HTMLDivElement
let root: Root

async function renderPage() {
  const Page = (Route as unknown as { options: { component: React.FC } })
    .options.component
  await act(async () => {
    root.render(<Page />)
  })
  await act(async () => {})
}

beforeEach(() => {
  ;(
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true
  route.token = "t"
  route.redirect = undefined
  auth.verifyEmail.mockReset()
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

describe("/verify-email", () => {
  it("says Email verified when the link verifies the address", async () => {
    auth.verifyEmail.mockResolvedValue({ alreadyVerified: false })
    await renderPage()

    expect(container.querySelector("h1")?.textContent).toBe("Email verified")
  })

  it("says Email already verified with a Sign in link", async () => {
    auth.verifyEmail.mockResolvedValue({ alreadyVerified: true })
    await renderPage()

    expect(container.querySelector("h1")?.textContent).toBe(
      "Email already verified"
    )
    const link = container.querySelector("a")
    expect(link?.textContent).toBe("Sign in")
    expect(link?.getAttribute("href")).toBe("/login")
    expect(container.querySelector("input")).toBeNull()
  })

  it("carries the page the sign-up started from on to Sign in", async () => {
    auth.verifyEmail.mockResolvedValue({ alreadyVerified: false })
    route.redirect = "/room/night-owls"
    await renderPage()

    expect(container.querySelector("a")?.getAttribute("href")).toBe("/login?redirect=/room/night-owls")
    const { validateSearch } = (Route as unknown as { options: { validateSearch: { parse: (search: unknown) => object } } }).options
    expect(validateSearch.parse({ token: "t", redirect: "/room/night-owls" })).toEqual({ token: "t", redirect: "/room/night-owls" })
    expect(validateSearch.parse({ token: "t", redirect: "//evil.com" })).toEqual({ token: "t", redirect: undefined })
  })

  it("asks for a new link when the link fails", async () => {
    auth.verifyEmail.mockRejectedValue(new Error("INVALID_OR_EXPIRED_TOKEN"))
    await renderPage()

    expect(container.querySelector("h1")?.textContent).toBe(
      "We could not verify that link"
    )
    expect(container.querySelector("input[type=email]")).not.toBeNull()
  })

  it("reads the link for somebody already signed in instead of sending them home", async () => {
    auth.loadCurrentUser.mockResolvedValue({ id: "admin", role: "admin" })
    auth.loadSignInOptions.mockResolvedValue({ linkExpiry: undefined })
    const loader = (
      Route as unknown as { options: { loader: () => Promise<unknown> } }
    ).options.loader

    await expect(loader()).resolves.toEqual({ linkExpiry: undefined })
  })
})
