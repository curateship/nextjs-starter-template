import { describe, expect, it } from "vitest"

import { archiveItemStatus } from "@/lib/video/project-videos"

import { readArchiveSearch, readProjectArchiveSearch } from "./search"

describe("a posting copy's status", () => {
  // Tyler, 20 Dec 2026: "If its from uploaded then it shoudlnt say "Exported"?".
  it("is Uploaded for an upload and Exported for an export, and Posted for both once a post is out", () => {
    expect(archiveItemStatus({ source: "upload", posted: 0 })).toBe("uploaded")
    expect(archiveItemStatus({ source: "video", posted: 0 })).toBe("exported")
    expect(archiveItemStatus({ source: "upload", posted: 1 })).toBe("posted")
  })
})

describe("the Archive's address", () => {
  it("takes ?archive=1 and ?bin=1 whether the router reads them as the number or the word", () => {
    expect(readProjectArchiveSearch({ archive: 1, kind: "video" })).toEqual({ archive: "1", kind: "video" })
    expect(readProjectArchiveSearch({ archive: 1, kind: "short" })).toEqual({ archive: "1", kind: "short" })
    expect(readProjectArchiveSearch({ archive: "1" })).toEqual({ archive: "1" })
    expect(readProjectArchiveSearch({ archive: 2 })).toEqual({})
    expect(readArchiveSearch({ bin: 1 }).bin).toBe("1")
  })

  it("drops anything that isn't one of its own values", () => {
    expect(readArchiveSearch({ kind: "song", posted: "yes", sort: "views", project: "<script>" })).toEqual({ sort: "views" })
    // The Filter's old "Not posted yet" row is Status Exported now (Polish/13 Part 11), unless the link names a status.
    expect(readArchiveSearch({ posted: "no" })).toEqual({ stage: "exported" })
    expect(readArchiveSearch({ posted: "no", stage: "posted" })).toEqual({ stage: "posted" })
    expect(readArchiveSearch({ stage: "uploaded" })).toEqual({ stage: "uploaded" })
  })
})
