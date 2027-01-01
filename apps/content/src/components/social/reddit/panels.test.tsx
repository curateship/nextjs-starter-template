import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import type { PostingState } from "@/server/social/posting"

import { paceLineText } from "@/lib/social/wording"

import { CommentBox, FindWords, PostsAs, type FindDetail } from "./comment-box"

/**
 * What the Reddit panels draw, rendered from the real components. The clicks
 * themselves are one line each in `workspace.tsx`; this pins what is offered.
 */

const nothing = async () => {}

const find: FindDetail = {
  id: "f1",
  url: "https://www.reddit.com/r/SaaS/comments/one/",
  subreddit: "SaaS",
  title: "What do you use?",
  author: "someone",
  score: 3,
  commentCount: 1,
  postedAt: null,
  body: "A question.",
  linkUrl: "",
  linkPage: null,
  linkReadAt: null,
  linkError: "",
  thread: null,
  rules: { state: "unread", rules: [], readAt: null, error: "", reading: false },
  threadReadAt: null,
  threadReading: false,
  pastAnswers: [],
  removals: { removed: 0, checked: 0 },
  helpAccountId: null,
}

function answerPanel(
  shown: FindDetail = find,
  postingState: PostingState | null = null,
  { working = false, redditPaused = false }: { working?: boolean; redditPaused?: boolean } = {}
) {
  return renderToStaticMarkup(
    <TooltipProvider>
      <FindWords find={shown} redditPaused={redditPaused} onRead={nothing} />
      <CommentBox
        find={shown}
        handle="me"
        drafts={[]}
        working={working}
        disabledReason={null}
        postingState={postingState}
        voiceName={null}
        accountPicker={<PostsAs handle="me" postingState={postingState} />}
        onReadRules={nothing}
        onDraft={nothing}
        onCheckRules={async () => null}
        onRewrite={async () => null}
        onPost={async () => null}
        onUndo={async () => false}
        onCancelWaiting={async () => null}
      />
    </TooltipProvider>
  )
}

describe("reading a post's replies", () => {
  it("offers Read the replies, never greyed out or spinning, while another Reddit job waits", () => {
    const html = answerPanel(find, null, { working: true })
    expect(html).toContain("Read the replies")
    expect(html).not.toContain("animate-spin")
    expect(html).not.toMatch(/<button[^>]*\sdisabled=""[^>]*>Read the replies/)
  })

  it("waits quietly while this post's replies are being read", () => {
    const html = answerPanel({ ...find, threadReading: true })
    expect(html).toContain("Reading the replies")
  })

  it("says why it waits while Reddit is paused, instead of spinning", () => {
    const html = answerPanel({ ...find, threadReading: true }, null, { redditPaused: true })
    expect(html).toContain("Waiting: Reddit is paused")
    expect(html).not.toContain("Reading the replies")
  })
})

describe("a link post on the right", () => {
  const link = { ...find, body: "", linkUrl: "https://example.com/churn" }

  it("shows the linked page, labelled as the page the post links to", () => {
    const html = answerPanel({
      ...link,
      linkReadAt: new Date(),
      linkPage: { url: "https://example.com/churn", title: "We cut our churn in half", text: "Last year." },
    })
    expect(html).toContain("The page this post links to")
    expect(html).toContain("example.com")
    expect(html).toContain("We cut our churn in half")
    expect(html).not.toContain("no words of its own")
  })

  it("keeps the honest line, with the reason, when the page could not be read", () => {
    const html = answerPanel({ ...link, linkReadAt: new Date(), linkError: "The page answered 403." })
    expect(html).toContain("This post has no words of its own. It is a link or an image.")
    expect(html).toContain("The page it links to could not be read. The page answered 403.")
  })

  it("says the page is being read rather than that it failed, before it has been tried", () => {
    expect(answerPanel(link)).toContain("Content is reading the page it links to")
  })
})

describe("the subreddit's rules above the comment box", () => {
  const withRules = (rules: Partial<FindDetail["rules"]>) =>
    answerPanel({ ...find, rules: { ...find.rules, ...rules } })

  it("folds them to one line naming the self-promotion rule", () => {
    const html = withRules({
      state: "read",
      rules: [
        { title: "Be kind", description: "" },
        { title: "No self-promotion", description: "Never link your product." },
      ],
    })
    expect(html).toContain("r/SaaS has 2 rules, including &quot;No self-promotion&quot;")
  })

  it("says so when the subreddit has posted none, rather than an empty box", () => {
    expect(withRules({ state: "none" })).toContain("r/SaaS has posted no rules of its own.")
  })

  it("says Reddit would not show them, with a way to try again", () => {
    const html = withRules({ state: "failed", error: "Reddit says r/SaaS is private, so its rules can't be read." })
    expect(html).toContain("Reddit says r/SaaS is private")
    expect(html).toContain("Try again")
  })

  it("tells not read yet apart from no rules", () => {
    const html = withRules({})
    expect(html).toContain("r/SaaS rules not read yet")
    expect(html).toContain("Read them")
    expect(withRules({ reading: true })).toContain("Reading r/SaaS")
  })
})

/** The account's pace and a comment held for its morning, as the Post panel shows them. */
describe("the pace line and a waiting comment", () => {
  const quiet: PostingState = {
    paused: null,
    slow: null,
    timeZone: "UTC",
    awake: true,
    nextWakeAt: null,
    warmUp: { endsAt: null, ageUnknown: false },
    young: false,
    lastHour: 3,
    lastDay: 11,
    warnPerHour: 4,
    youngPerHour: 2,
    youngPerDay: 6,
    limit: null,
    waiting: [],
  }

  it("says who it posts as, on its own row above the box, with the counts in plain figures behind it", () => {
    const html = answerPanel(find, quiet)
    expect(html).toContain("Comment as")
    expect(html).toContain("u/me")
    // The counts are the line's tooltip, drawn on hover.
    expect(paceLineText(quiet)).toBe("3 comments in the last hour, 11 today.")
    expect(html).not.toContain("New accounts get banned")
  })

  it("warns in words past the per-hour number, and Post is not refused for it", () => {
    const html = answerPanel(find, { ...quiet, lastHour: 4 })
    expect(html).toContain("That would be the 5th comment this hour. New accounts get banned for less.")
    expect(html).not.toContain("already waiting")
  })

  it("shows when a waiting comment goes, with a way to cancel it", () => {
    const runAfter = new Date(Date.now() + 3 * 3_600_000)
    const html = answerPanel(find, { ...quiet, waiting: [{ findId: find.id, runAfter }] })
    expect(html).toContain("Your comment is waiting for u/me&#x27;s waking hours and goes")
    expect(html).toContain("Cancel comment")
  })

  it("says nothing about a comment waiting on another post", () => {
    const html = answerPanel(find, {
      ...quiet,
      waiting: [{ findId: "another", runAfter: new Date(Date.now() + 3_600_000) }],
    })
    expect(html).not.toContain("Cancel comment")
  })
})
