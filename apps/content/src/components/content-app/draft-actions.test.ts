import { describe, expect, it } from "vitest"

import { describeDelete } from "@/components/content-app/draft-actions"

const none = { videos: 0, videoExports: 0, carousels: 0, carouselExports: 0, thumbnails: 0 }

describe("what deleting ticked drafts says (Misc 4)", () => {
  it("names every kind ticked, thumbnails too", () => {
    expect(describeDelete({ ...none, videos: 1, videoExports: 2, carousels: 1, thumbnails: 2 })).toBe(
      "This deletes 1 video with 2 exports, 1 carousel and 2 thumbnails and their history. A starred thumbnail takes its picture out of the media library too; the rest of your media library stays."
    )
  })

  it("gives thumbnails alone no history", () => {
    expect(describeDelete({ ...none, thumbnails: 1 })).toBe(
      "This deletes 1 thumbnail. A starred thumbnail takes its picture out of the media library too; the rest of your media library stays."
    )
  })

  it("says as before for videos and carousels", () => {
    expect(describeDelete({ ...none, videos: 2, carousels: 1, carouselExports: 3 })).toBe(
      "This deletes 2 videos and 1 carousel and their history. The carousels' 3 kept exports stay. Your media library stays."
    )
  })
})
