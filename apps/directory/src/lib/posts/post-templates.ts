import { LISTING_CARD_NODE } from "@/lib/posts/post-body"
import {
  isWrittenBlock,
  POST_GALLERY_NODE,
  POST_IMAGE_NODE,
  POST_PERSON_NODE,
  POST_VIDEO_NODE,
  type PostDocument,
} from "@/lib/posts/post-blocks"

/** Headings, and any words under them, that a new post can start from (task posts/01, Part 11). */
export type PostTemplate = {
  id: string
  name: string
  body: PostDocument
  updatedAt: Date
}

const LEFT_OUT: readonly string[] = [LISTING_CARD_NODE, POST_PERSON_NODE, POST_IMAGE_NODE, POST_GALLERY_NODE, POST_VIDEO_NODE]

/** What "Save as a template" keeps of a post: everything but its cards, photos and videos. */
export function templateBody(body: PostDocument): PostDocument {
  return { type: "doc", content: (body.content ?? []).filter((block) => !LEFT_OUT.includes(block.type)) }
}

/** The headings of a template in order, for its row in the list. */
export function templateHeadings(body: PostDocument): string[] {
  return (body.content ?? []).flatMap((block) => {
    if (!isWrittenBlock(block) || block.type !== "heading") return []
    const words = (block.content ?? []).map((piece) => piece.text ?? "").join("").trim()
    return words ? [words] : []
  })
}
