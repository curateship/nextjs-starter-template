// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import type { OwnPostRow } from "@/lib/api/social/reddit/own-posts"

const answerOnOwnPost = vi.fn(async (_data: unknown) => ({ jobId: "j", runAfter: null }))
vi.mock("@/lib/api/social/reddit/own-posts", () => ({
  answerOnOwnPost: (data: unknown) => answerOnOwnPost(data),
  getOwnPostErrorMessage: (error: unknown) => (error instanceof Error ? error.message : String(error)),
}))

const { RedditPostComment } = await import("./reddit-post-comments")

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  answerOnOwnPost.mockClear()
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  document.body.innerHTML = ""
})

const url = (id: string) => `https://www.reddit.com/r/SaaS/comments/abc/i_built_a_board/${id}/`
const post: OwnPostRow = {
  id: "p1",
  title: "I built a board",
  body: "",
  subreddit: "SaaS",
  postUrl: "https://www.reddit.com/r/SaaS/comments/abc/i_built_a_board/",
  postedAt: new Date("2099-01-01T10:00:00Z"),
  account: { id: "a1", handle: "a_persona" },
  project: { id: "pr1", name: "Taskly" },
  sentBy: null,
  upvotes: 12,
  commentCount: 5,
  checkedAt: new Date(),
  checkError: "",
  checking: false,
  comments: [
    { author: "answered", text: "Does it sync?", score: 3, url: url("c1"), own: false, answer: { text: "It does.", url: url("a1"), postedAt: new Date() } },
    { author: "waiting", text: "Price?", score: 1, url: url("c2"), own: false, answer: { waiting: true, runAfter: null, text: "Free." } },
    { author: "failed", text: "Mobile?", score: 1, url: url("c3"), own: false, answer: { failed: true, reason: "reply: the box never showed", text: "Soon." } },
    { author: "fresh", text: "Nice work.", score: 0, url: url("c4"), own: false, answer: null },
      ],
}

function draw(guest = false) {
  act(() =>
    root.render(
      <TooltipProvider>
        {post.comments?.map((comment) => (
          <RedditPostComment key={comment.url} postId={post.id} handle={post.account.handle} comment={comment} guest={guest} onChanged={async () => undefined} />
        ))}
      </TooltipProvider>
    )
  )
  return document.body.textContent ?? ""
}

describe("the comments under one of your own Reddit posts", () => {
  it("shows each comment with your answer, the one on its way, a failed one with why, or a box", () => {
    const text = draw()
    expect(text).toContain("Your answer, sent")
    expect(text).toContain("It does.")
    expect(text).toContain("Your answer is next in line for the browser.")
    expect(text).toContain("The last answer did not send.")
    expect(text).toContain("reply: the box never showed")
    expect(text).toContain("Your answer to u/fresh")
    // The failed one keeps its box, so there are two Answer buttons: fresh and failed.
    const answers = [...document.querySelectorAll("button")].filter((button) => button.textContent === "Answer")
    expect(answers).toHaveLength(2)
  })

  it("sends what was typed for that comment", async () => {
    draw()
    const box = [...document.querySelectorAll("textarea")].at(-1) as HTMLTextAreaElement
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set
      setter?.call(box, "Thank you!")
      box.dispatchEvent(new Event("input", { bubbles: true }))
    })
    const answer = [...document.querySelectorAll("button")].filter((button) => button.textContent === "Answer").at(-1)
    await act(async () => answer?.click())
    expect(answerOnOwnPost).toHaveBeenCalledWith({ postId: "p1", commentUrl: url("c4"), text: "Thank you!" })
  })

  it("gives a guest the comments and answers but no box", () => {
    const text = draw(true)
    expect(text).toContain("It does.")
    expect([...document.querySelectorAll("button")].some((button) => button.textContent === "Answer")).toBe(false)
  })
})
