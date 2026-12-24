// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { RedditAccountRow } from "@/lib/api/social/reddit-accounts"

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, search }: { children: React.ReactNode; search?: { open?: string } }) => <a data-open={search?.open}>{children}</a>,
}))
const toasts = vi.hoisted(() => ({ errors: [] as string[] }))
vi.mock("@/lib/toast/error-toast", () => ({
  showErrorToast: (message: string) => toasts.errors.push(message),
  dismissErrorToast: () => {},
}))
const api = vi.hoisted(() => ({
  setRedditAccountPassword: vi.fn(async (_accountId: string, _password: string | null) => {}),
  showRedditAccountPassword: vi.fn(async (_accountId: string) => ({ password: "correct horse 9!" })),
}))
vi.mock("@/lib/api/social/reddit-accounts", () => ({
  ...api,
  getRedditAccountsErrorMessage: (error: unknown) => (error instanceof Error ? error.message : "failed"),
}))

import { AccountStatusBadge } from "@/components/social/accounts/account-status-badge"
import { PasswordCard } from "@/components/social/accounts/password-card"
import { TooltipProvider } from "@/components/ui/tooltip"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

/** Only what the card reads of an account. */
function account(patch: Partial<Pick<RedditAccountRow, "platform" | "password" | "email" | "samePassword">> = {}): RedditAccountRow {
  return {
    id: "a1",
    platform: "reddit",
    password: { kept: "own", saved: false },
    email: null,
    samePassword: [],
    ...patch,
  } as RedditAccountRow
}

/** The Password card in an account's ⋮ (Features/16, Parts 7 and 12), drawn from the real component with the server faked. */
describe("an account's Password card", () => {
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>
  const onChanged = vi.fn(async () => {})

  beforeEach(() => {
    api.setRedditAccountPassword.mockClear()
    api.showRedditAccountPassword.mockClear()
    api.showRedditAccountPassword.mockResolvedValue({ password: "correct horse 9!" })
    onChanged.mockClear()
    toasts.errors = []
    container = document.createElement("div")
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  async function draw(node: React.ReactNode) {
    await act(async () => {
      root.render(<TooltipProvider>{node}</TooltipProvider>)
    })
  }
  const words = () => document.body.textContent ?? ""
  const button = (name: string) =>
    Array.from(document.querySelectorAll("button")).find((each) => each.textContent?.trim() === name || each.getAttribute("aria-label") === name) as
      | HTMLButtonElement
      | undefined
  /** The row of the grey list whose label is `label`, which opens its box. */
  const row = (label: string) =>
    Array.from(document.querySelectorAll("button")).find((each) => each.firstElementChild?.textContent === label) as HTMLButtonElement | undefined

  async function typeInto(label: string, text: string, leave: "blur" | "enter") {
    await act(async () => row(label)?.click())
    const box = document.querySelector<HTMLInputElement>("#account-password-a1")!
    expect(box.type).toBe("password")
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!
    await act(async () => {
      setValue.call(box, text)
      box.dispatchEvent(new Event("input", { bubbles: true }))
    })
    await act(async () => {
      if (leave === "enter") box.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
      else box.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
    })
  }

  it("takes a password in its box and saves it when the box is left or on Enter", async () => {
    await draw(<PasswordCard account={account()} onChanged={onChanged} />)
    expect(words()).toContain("PasswordNone")
    expect(button("Show the password")).toBeUndefined()
    expect(button("Remove the password")).toBeUndefined()

    await typeInto("Password", "correct horse 9!", "blur")
    expect(api.setRedditAccountPassword).toHaveBeenCalledWith("a1", "correct horse 9!")
    expect(onChanged).toHaveBeenCalledTimes(1)

    await draw(<PasswordCard account={account({ password: { kept: "own", saved: true } })} onChanged={onChanged} />)
    await typeInto("New password", "a newer one", "enter")
    expect(api.setRedditAccountPassword).toHaveBeenLastCalledWith("a1", "a newer one")
  })

  it("keeps what was typed and says why when the save is refused", async () => {
    api.setRedditAccountPassword.mockRejectedValueOnce(new Error("This server has no encryption key set, so a secret cannot be kept."))
    await draw(<PasswordCard account={account()} onChanged={onChanged} />)
    await typeInto("Password", "correct horse 9!", "blur")
    expect(toasts.errors).toEqual(["This server has no encryption key set, so a secret cannot be kept."])
    expect(onChanged).not.toHaveBeenCalled()
    expect(document.querySelector<HTMLInputElement>("#account-password-a1")?.value).toBe("correct horse 9!")
  })

  it("shows dots once saved, the password and Copy only after a click on the eye, and hides it again", async () => {
    await draw(<PasswordCard account={account({ password: { kept: "own", saved: true } })} onChanged={onChanged} />)
    expect(words()).toContain("••••••••")
    expect(words()).not.toContain("correct horse")
    expect(button("Copy the password")).toBeUndefined()
    expect(api.showRedditAccountPassword).not.toHaveBeenCalled()

    await act(async () => button("Show the password")?.click())
    expect(api.showRedditAccountPassword).toHaveBeenCalledWith("a1")
    expect(words()).toContain("correct horse 9!")
    expect(button("Copy the password")).toBeDefined()

    await act(async () => button("Hide the password")?.click())
    expect(words()).not.toContain("correct horse")
    expect(button("Copy the password")).toBeUndefined()
    expect(api.showRedditAccountPassword).toHaveBeenCalledTimes(1)
  })

  it("asks once before removing the password", async () => {
    await draw(<PasswordCard account={account({ password: { kept: "own", saved: true } })} onChanged={onChanged} />)
    await act(async () => button("Remove the password")?.click())
    expect(api.setRedditAccountPassword).not.toHaveBeenCalled()
    await act(async () => button("Remove it for good?")?.click())
    expect(api.setRedditAccountPassword).toHaveBeenCalledWith("a1", null)
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it("names the other account under the box when two have one password", async () => {
    await draw(<PasswordCard account={account({ password: { kept: "own", saved: true }, samePassword: ["u/sample_birch"] })} onChanged={onChanged} />)
    expect(words()).toContain("u/sample_birch has the same password.")
    await draw(
      <PasswordCard account={account({ password: { kept: "own", saved: true }, samePassword: ["u/sample_birch", "@sample_oak"] })} onChanged={onChanged} />
    )
    expect(words()).toContain("2 other accounts have the same password.")
  })

  it("shows a YouTube channel its Google email's password, with a link to the email and no box of its own", async () => {
    const channel = { platform: "youtube", email: { id: "e1", address: "sample.channel@gmail.com" } }
    await draw(<PasswordCard account={account({ ...channel, password: { kept: "email", saved: true } })} onChanged={onChanged} />)
    expect(container.querySelector("a[data-open=e1]")?.textContent).toBe("sample.channel@gmail.com")
    expect(row("New password")).toBeUndefined()
    expect(button("Remove the password")).toBeUndefined()
    await act(async () => button("Show the password")?.click())
    expect(words()).toContain("correct horse 9!")

    await draw(<PasswordCard account={account({ ...channel, password: { kept: "email", saved: false } })} onChanged={onChanged} />)
    expect(words()).toContain("None saved")
    expect(words()).toContain("Save it on that email.")
    expect(button("Show the password")).toBeUndefined()

    await draw(<PasswordCard account={account({ platform: "youtube", password: { kept: "email", saved: false } })} onChanged={onChanged} />)
    expect(words()).toContain("Link its Google email first")
  })

  it("draws nothing for Medium, which has no password", async () => {
    await draw(<PasswordCard account={account({ platform: "medium", password: { kept: "none", saved: false } })} onChanged={onChanged} />)
    expect(container.textContent).toBe("")
  })

  it("says the account's amber line beside its status, and Signed out in its place", async () => {
    await draw(<AccountStatusBadge view={{ status: "ready", byHand: false, warning: null }} line="No password saved, no authenticator" />)
    expect(container.textContent).toBe("ReadyNo password saved, no authenticator")
    await draw(<AccountStatusBadge view={{ status: "ready", byHand: false, warning: "Signed out" }} line={null} />)
    expect(container.textContent).toBe("ReadySigned out")
    await draw(<AccountStatusBadge view={{ status: null, byHand: false, warning: null }} line="Same password as u/sample_birch" />)
    expect(container.textContent).toBe("Not read yetSame password as u/sample_birch")
    await draw(<AccountStatusBadge view={{ status: "banned", byHand: false, warning: null }} />)
    expect(container.textContent).toBe("Banned")
  })
})
