import { describe, expect, it } from "vitest"

import { commentingBlockSearch, commentingHref, projectTabOf, readProjectSearch, sideOf } from "./project-address"

/** The row an address opens, read the way the project page reads it. */
const side = (network: Parameters<typeof sideOf>[0], raw: Record<string, unknown>) => sideOf(network, readProjectSearch(raw))

describe("which row of a network's card an address opens", () => {
  it("opens Posts when nothing says otherwise, and Commenting when the address says so", () => {
    expect(side("reddit", {})).toBe("posts")
    expect(side("x", { tab: "posts" })).toBe("posts")
    expect(side("x", { side: "commenting" })).toBe("commenting")
  })

  it("sends addresses written before 5 Nov 2026 to Commenting", () => {
    // Reddit's old tabs and links.
    expect(side("reddit", { view: "today" })).toBe("commenting")
    expect(side("reddit", { view: "comments", list: "failed" })).toBe("commenting")
    expect(side("reddit", { post: "abc", retry: "def" })).toBe("commenting")
    expect(side("reddit", { replies: "abc" })).toBe("commenting")
    // A commenting tab on the other networks.
    expect(side("x", { tab: "replies" })).toBe("commenting")
    expect(side("medium", { tab: "responses" })).toBe("commenting")
    expect(side("linkedin", { tab: "commented" })).toBe("commenting")
    // A found post opened with no tab: your own posts always name theirs.
    expect(side("linkedin", { open: "abc" })).toBe("commenting")
    expect(side("x", { tab: "posts", open: "abc" })).toBe("posts")
    expect(side("x", { tab: "posts", window: "jobs" })).toBe("posts")
    expect(side("x", { window: "jobs" })).toBe("commenting")
  })

  it("keeps Reddit's old Posts list, X's mentions and Medium's articles on Posts", () => {
    expect(side("reddit", { view: "comments", list: "posts" })).toBe("posts")
    expect(side("x", { tab: "mentions", open: "abc" })).toBe("posts")
    expect(side("medium", { tab: "articles", open: "abc" })).toBe("posts")
  })

  it("never opens Commenting on Instagram or TikTok, whose Comments tab is their own", () => {
    expect(side("instagram", { view: "comments", comment: "abc" })).toBe("posts")
    expect(side("tiktok", { side: "commenting" })).toBe("posts")
  })
})

describe("the address a notice opens on Commenting", () => {
  it("opens the network's block with the project in Filter, on the list it names", () => {
    expect(commentingHref("p1", { network: "reddit", view: "comments", list: "failed" })).toBe(
      "/admin/projects?commenting=reddit&view=comments&project=p1&list=failed"
    )
    expect(commentingHref("p1", { network: "x", open: "f1" })).toBe("/admin/projects?commenting=x&project=p1&open=f1")
    expect(commentingHref("p1", { network: "linkedin", tab: "comments", open: "c1" })).toBe(
      "/admin/projects?commenting=linkedin&view=comments&project=p1&open=c1"
    )
  })

  it("opens the Projects table for an account in no project", () => {
    expect(commentingHref(null, { network: "medium", tab: "responses" })).toBe("/admin/projects")
  })
})

describe("a network's Voices or Accounts tab in the address", () => {
  it("keeps the row it was opened on, whatever `open` holds", () => {
    // Voices and Accounts are the project's own tabs: an old link naming a network with one opens the
    // tab, never the Commenting lists, since its `open` is a voice or an account.
    expect(commentingBlockSearch("p1", readProjectSearch({ network: "x", pane: "assets", asset: "voices", open: "v1" }))).toBeNull()
    expect(commentingBlockSearch("p1", readProjectSearch({ network: "reddit", pane: "accounts", side: "commenting" }))).toBeNull()
  })

  it("reads the pane and the Accounts Filter, and nothing it does not know", () => {
    expect(readProjectSearch({ pane: "accounts", show: "retired", status: "ok", importance: "throwaway" })).toMatchObject({
      pane: "accounts",
      show: "retired",
      importance: "throwaway",
    })
    const unknown = readProjectSearch({ pane: "messages", show: "board", status: "ok" })
    expect([unknown.pane, unknown.show, unknown.status]).toEqual([undefined, undefined, undefined])
    // Filter's Missing row (Features/16, Part 10): one of its four choices, and nothing else.
    expect(readProjectSearch({ pane: "accounts", missing: "seller_password" }).missing).toBe("seller_password")
    expect(readProjectSearch({ pane: "accounts", missing: "a_house" }).missing).toBeUndefined()
  })
})

describe("which of the project's tabs an address opens", () => {
  // Tyler, 27 Nov 2026: "middle panel first load will be it's content archive".
  it("opens Content on the plain address, and on Content's own keys", () => {
    expect(projectTabOf(readProjectSearch({}), false)).toBe("content")
    expect(projectTabOf(readProjectSearch({ open: "item-1" }), false)).toBe("content")
    expect(projectTabOf(readProjectSearch({ archive: "1", kind: "video" }), false)).toBe("content")
    expect(projectTabOf(readProjectSearch({ archive: "1", stage: "draft" }), false)).toBe("content")
    // Content's Status reads its own key, apart from the Accounts tab's status.
    expect(readProjectSearch({ archive: "1", stage: "posted" }).stage).toBe("posted")
    expect(readProjectSearch({ archive: "1", stage: "exported" }).stage).toBe("exported")
    // The old Published, from a link kept before 9 Dec 2026, shows every status.
    expect(readProjectSearch({ archive: "1", stage: "published" }).stage).toBeUndefined()
    expect(readProjectSearch({ archive: "1", stage: "other" }).stage).toBeUndefined()
  })

  it("opens Promote on anything a network has, so every notice and old link still lands there", () => {
    expect(projectTabOf(readProjectSearch({ network: "reddit" }), false)).toBe("promote")
    expect(projectTabOf(readProjectSearch({ side: "commenting" }), false)).toBe("promote")
    expect(projectTabOf(readProjectSearch({ view: "comments" }), false)).toBe("promote")
    expect(projectTabOf(readProjectSearch({ post: "p1" }), false)).toBe("promote")
    expect(projectTabOf(readProjectSearch({ promote: "1" }), false)).toBe("promote")
    // The router hands `?promote=1` over as a number.
    expect(projectTabOf(readProjectSearch({ promote: 1 }), false)).toBe("promote")
  })

  // Tyler, 28 Nov 2026: "voice and accounts moved here as tabs"; 30 Nov: "for projects. move voice into assets".
  it("opens Accounts as a tab of its own, Voices inside Assets, and a guest, who has neither, on Promote", () => {
    expect(projectTabOf(readProjectSearch({ pane: "accounts", platform: "x" }), false)).toBe("accounts")
    expect(readProjectSearch({ pane: "accounts", platform: "x" }).platform).toBe("x")
    expect(readProjectSearch({ pane: "assets", asset: "voices" })).toMatchObject({ pane: "assets", asset: "voices" })
    expect(projectTabOf(readProjectSearch({ pane: "assets", asset: "voices" }), false)).toBe("assets")
    // Voices is no tab of its own any more, so `pane=voices` names nothing (`old-addresses.md`).
    expect(readProjectSearch({ pane: "voices" }).pane).toBeUndefined()
    expect(projectTabOf(readProjectSearch({ pane: "assets", asset: "voices" }), true)).toBe("promote")
  })

  // Tyler, 28 Nov 2026: "Merge actor to project. Change "Actor" to "Assets" ... put the assets tab here".
  it("opens Assets as a tab of its own with one kind of extra, and a guest on Promote", () => {
    expect(projectTabOf(readProjectSearch({ pane: "assets" }), false)).toBe("assets")
    expect(readProjectSearch({ pane: "assets", asset: "prop" }).asset).toBe("prop")
    // Actors is the default and never named; a kind it does not know is dropped.
    expect(readProjectSearch({ pane: "assets", asset: "actors" }).asset).toBeUndefined()
    expect(readProjectSearch({ pane: "assets", asset: "shoes" }).asset).toBeUndefined()
    expect(readProjectSearch({ asset: "prop" }).asset).toBeUndefined()
    expect(projectTabOf(readProjectSearch({ pane: "assets" }), true)).toBe("promote")
  })

  it("opens a guest's plain address on Promote, and a guest's Content beside ?archive=1", () => {
    expect(projectTabOf(readProjectSearch({}), true)).toBe("promote")
    expect(projectTabOf(readProjectSearch({ archive: "1" }), true)).toBe("content")
  })

  it("reads only the values it knows for Content's and Promote's own keys", () => {
    const read = readProjectSearch({ archive: "1", stage: "carousels", promote: "yes" })
    expect(read.stage).toBeUndefined()
    expect(read.promote).toBeUndefined()
    // Content's old Drafts key is gone: an address with it opens All content.
    expect(readProjectSearch({ content: "videos" })).not.toHaveProperty("content")
  })

  // Tyler, 28 Nov 2026: "merge flow to projects", "This project's runs".
  it("opens the Flow tab with its run and step, and never for a guest", () => {
    const read = readProjectSearch({ pane: "flow", run: "r1", step: "s1", q: "pomodoro" })
    expect(read).toMatchObject({ pane: "flow", run: "r1", step: "s1", q: "pomodoro" })
    expect(projectTabOf(read, false)).toBe("flow")
    expect(projectTabOf(read, true)).toBe("promote")
    // A run and a step belong to Flow alone.
    expect(readProjectSearch({ pane: "voices", run: "r1", step: "s1" })).toMatchObject({ run: undefined, step: undefined })
  })

  // Tyler, 28 Nov 2026: "clicking on content once opens up the right panel".
  it("opens the item an old link named as a draft, and reads Content's filters with no key beside them", () => {
    expect(readProjectSearch({ draft: "d1", archive: "1" })).toMatchObject({ open: "d1", archive: "1" })
    expect(projectTabOf(readProjectSearch({ draft: "d1" }), false)).toBe("content")
    expect(readProjectSearch({ draft: "not an id!" }).open).toBeUndefined()
    // The shared list writes its search alone.
    expect(readProjectSearch({ q: "bridge", kind: "short", stage: "draft" })).toMatchObject({ q: "bridge", kind: "short", stage: "draft" })
    // Another tab's `q` and `kind` are its own.
    expect(readProjectSearch({ pane: "accounts", kind: "short", stage: "draft" })).not.toHaveProperty("stage")
  })
})
