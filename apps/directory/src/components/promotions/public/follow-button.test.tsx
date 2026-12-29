// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({ followListing: vi.fn() }))
vi.mock("@/lib/api/promotions/follows", () => ({ ...api, getFollowErrorMessage: String }))

import { FollowButton } from "@/components/promotions/public/follow-button"
import { takeUnfinished } from "@/lib/directory/after-sign-in"

/** Follow for deals after signing in, finished once and only in the browser tab that asked (task polish/39, Part 11). */

let root: Root
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  api.followListing.mockReset().mockResolvedValue({ done: true, following: true })
  window.sessionStorage.clear()
  window.history.replaceState(null, "", "/directory/43-down?tab=deals")
  root = createRoot(document.body.appendChild(document.createElement("div")))
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

/** What the button keeps when a signed-out visitor clicks it. */
const clicked = (over: object = {}) =>
  window.sessionStorage.setItem(
    "directory-after-sign-in",
    JSON.stringify({ kind: "follow", id: "down", page: "/directory/43-down?tab=deals", at: Date.now(), ...over })
  )
const open = (start: { signedIn: boolean; following: boolean }) =>
  act(async () => root.render(<FollowButton listingId="down" listingTitle="43 Down" start={start} />))

it("follows for somebody back from signing in, and only the once", async () => {
  clicked()
  await open({ signedIn: true, following: false })
  expect(api.followListing.mock.calls).toEqual([[{ listingId: "down", following: true }]])
  expect(document.querySelector("button")!.textContent).toBe("Following")
  expect(takeUnfinished("follow", "down")).toBe(false)
})

it("never follows from the address alone, so a shared link does nothing", async () => {
  window.history.replaceState(null, "", "/directory/43-down?follow=down&after=follow")
  await open({ signedIn: true, following: false })
  expect(api.followListing).not.toHaveBeenCalled()
})

it("never turns a follow off, and does nothing for somebody still signed out", async () => {
  clicked()
  await open({ signedIn: true, following: true })
  clicked()
  await act(async () => root.render(<FollowButton key="again" listingId="down" listingTitle="43 Down" start={{ signedIn: false, following: false }} />))
  expect(api.followListing).not.toHaveBeenCalled()
})

it("forgets a click from another page, another listing, or over half an hour ago", () => {
  for (const over of [{ page: "/directory/other" }, { id: "other" }, { kind: "save" }, { at: Date.now() - 31 * 60_000 }]) {
    clicked(over)
    expect(takeUnfinished("follow", "down")).toBe(false)
  }
})
