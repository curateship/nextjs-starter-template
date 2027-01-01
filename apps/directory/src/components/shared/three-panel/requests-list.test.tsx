// @vitest-environment jsdom

import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const nav = vi.hoisted(() => ({ search: vi.fn(), open: vi.fn(), sort: vi.fn(), warned: vi.fn(), refused: vi.fn() }))
vi.mock("@/lib/nav/list-search", async (original) => ({
  ...(await original<object>()),
  useListSearchNavigate: () => nav.search,
  useOpenRecord: () => nav.open,
  useListSort: () => nav.sort,
}))
vi.mock("sonner", () => ({ toast: { warning: nav.warned } }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: nav.refused, dismissErrorToast: vi.fn() }))

import { TooltipProvider } from "@/components/ui/tooltip"
import { answerActions } from "@/components/shared/three-panel/request-answer"
import { answerTickedAction, RequestRecord, type Requests, RequestsList, useRequests } from "@/components/shared/three-panel/requests-list"

/** A list of requests and its record: what can be ticked, what an answer does next, and what is said when it fails. */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
Element.prototype.scrollIntoView = () => {}
Element.prototype.scrollTo = () => {}
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

type Row = { id: string; name: string; answered?: boolean }
const ROWS: Row[] = [{ id: "a", name: "Ann" }, { id: "b", name: "Bob" }, { id: "c", name: "Cy", answered: true }]

let root: Root
let held: Requests<Row>
const send = vi.fn()
beforeEach(() => {
  window.localStorage.clear()
  for (const each of [...Object.values(nav), send]) each.mockReset()
  root = createRoot(document.body.appendChild(document.createElement("div")))
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

function Queue({ openId, answeredToo }: { openId: string; answeredToo: boolean }) {
  const requests = useRequests<Row>({
    noun: { one: "claim", many: "claims" },
    rows: ROWS,
    nameOf: (row) => row.name,
    standingOf: (row) => ({ waiting: !row.answered, since: new Date(), label: row.answered ? "Approved" : "Waiting", approved: row.answered }),
    answeredToo,
    openId,
    filterKey: "",
    describeError: (error) => (error as Error).message,
    refresh: async () => undefined,
  })
  React.useEffect(() => {
    held = requests
  })
  const row = ROWS.find((each) => each.id === openId)!
  return (
    <TooltipProvider>
      <div id="list">
        <RequestsList
          name="claims"
          requests={requests}
          search={null}
          main={{ label: "Listing", cell: (each) => ({ name: each.name }) }}
          ticked={[answerTickedAction(requests, { description: "Each is emailed.", send })]}
          empty="Nothing."
        />
      </div>
      <div id="record">
        <RequestRecord
          kind="claim"
          noun="claim"
          icon={null}
          title={row.name}
          says="Claim"
          standing={requests.standingOf(row)}
          note={requests.noteFor(row.id)}
          sentNote="Welcome aboard"
          busy={false}
          answers={answerActions({ approve: { act: () => undefined }, reject: { title: "Reject?", description: "", work: send }, describeError: String })}
          actions={[]}
        >
          {null}
        </RequestRecord>
      </div>
    </TooltipProvider>
  )
}
const draw = (openId = "a", answeredToo = false) => act(async () => root.render(<Queue openId={openId} answeredToo={answeredToo} />))
const shown = (within: string) =>
  [...document.querySelectorAll<HTMLElement>(`${within} button, ${within} [role=checkbox]`)].filter((each) => !each.closest("[inert]"))
const headings = () => [...document.querySelectorAll("#list th")].map((each) => each.textContent?.trim()).filter(Boolean)

it("offers an answer only while it waits, and shows Status only beside answered ones", async () => {
  await draw("a")
  expect(shown("#record").map((each) => each.textContent)).toEqual(expect.arrayContaining(["Reject", "Approve"]))
  expect(document.querySelector("#record textarea")).not.toBeNull()
  expect(document.querySelector("#record")!.textContent).toContain("Claim · Waiting since today")
  expect(headings()).not.toContain("Status")

  await draw("c", true)
  expect(shown("#record").map((each) => each.textContent)).not.toContain("Approve")
  expect(document.querySelector("#record textarea")).toBeNull()
  expect(document.querySelector("#record")!.textContent).toContain("Welcome aboard")
  expect(headings()).toContain("Status")
})

it("opens the next request once one is answered, or what the answer made", async () => {
  await draw("a")
  await act(async () => held.answer("a", async () => ({ emailed: false })))
  expect(nav.search).toHaveBeenLastCalledWith({ open: "b" })
  expect(nav.warned).toHaveBeenCalledWith("Saved, but the email didn't go. Tell them yourself.")
  await act(async () => held.answer("a", async () => ({ emailed: true, open: { tab: "draft", open: "made" } })))
  expect(nav.search).toHaveBeenLastCalledWith({ tab: "draft", open: "made" })
  expect(nav.warned).toHaveBeenCalledTimes(1)
})

it("ticks only the waiting ones, and leaves one that failed ticked with its reason", async () => {
  await draw("a", true)
  await act(async () => held.list.toggleSelecting())
  await act(async () => held.list.selection.toggleVisible(held.list.tickable))
  expect(held.list.ticked).toEqual(["a", "b"])
  send.mockImplementation(async (id: string) => {
    if (id === "b") throw new Error("Somebody has already dealt with this one.")
    return { emailed: true }
  })
  await act(async () => held.answerTicked(send))
  expect(send.mock.calls.map(([id]) => id)).toEqual(["a", "b"])
  expect(held.list.ticked).toEqual(["b"])
  expect(nav.refused).toHaveBeenCalledWith("Bob could not be changed: Somebody has already dealt with this one.")
})
