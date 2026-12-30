import { isSafeMediaUrl } from "@/lib/directory/listing-details"
import { readVideoLink } from "@/lib/notes/video-links"
import {
  cleanWrittenPageBody,
  isSafeWrittenPageLink,
  writtenPageText,
  type WrittenPageNode,
} from "@/lib/pages/written-page-body"
import { LISTING_CARD_NODE, MAX_POST_LISTING_CARDS } from "@/lib/posts/post-body"

/**
 * What a post's words may hold (task posts/01, Parts 12 to 17): everything an
 * event's body may (`post-body.ts`), plus pictures, galleries, videos,
 * questions, highlighted boxes, buttons, tables, the sign-up box and people.
 *
 * **Posts only.** Tyler, 29 Dec 2026, on the new writing tools: "Posts only".
 * An event is cleaned by `cleanPostBody`, which knows none of these blocks and
 * drops them. So a post is always cleaned by `cleanPostDocument`, and an event
 * never is.
 *
 * Like the shell's written page, this file names every shape that is allowed
 * and drops the rest. Words inside a box, an answer or a table cell go through
 * the shell's own cleaner, so a link in one follows the same safety rule as a
 * link in a paragraph.
 */

export const POST_IMAGE_NODE = "postImage"
export const POST_GALLERY_NODE = "postGallery"
export const POST_VIDEO_NODE = "postVideo"
export const POST_QUESTION_NODE = "postQuestion"
export const POST_QUESTION_TITLE_NODE = "postQuestionTitle"
export const POST_QUESTION_ANSWER_NODE = "postQuestionAnswer"
export const POST_BOX_NODE = "postBox"
export const POST_BUTTON_NODE = "postButton"
export const POST_TABLE_NODE = "table"
export const POST_SIGN_UP_NODE = "postSignUp"
export const POST_PERSON_NODE = "postPerson"

export const GALLERY_MIN = 2
export const GALLERY_MAX = 12
export const POST_CAPTION_MAX = 300
export const POST_ALT_MAX = 300
export const POST_CREDIT_MAX = 120
export const POST_CREDIT_URL_MAX = 600
export const POST_BUTTON_LABEL_MAX = 60
const POST_LINK_MAX = 2000
const MAX_BLOCKS_OF_A_KIND = 100
const MAX_TABLE_ROWS = 100
const MAX_TABLE_COLUMNS = 12

/** A picture in a post: where it is, what it shows, and who took it. */
export type PostPicture = {
  src: string
  /** Said by screen readers in the picture's place. */
  alt: string
  caption: string
  credit: string
  creditUrl: string
}

export type PostListingCard = {
  type: typeof LISTING_CARD_NODE
  /** `small` is one row with a small photo. A card with no size is the large one every card was before. */
  attrs: { listingId: string; size?: "small"; numbered?: true }
}
export type PostImageBlock = { type: typeof POST_IMAGE_NODE; attrs: PostPicture }
export type PostGalleryBlock = { type: typeof POST_GALLERY_NODE; attrs: { images: PostPicture[] } }
export type PostVideoBlock = { type: typeof POST_VIDEO_NODE; attrs: { url: string; caption: string } }
export type PostQuestionBlock = {
  type: typeof POST_QUESTION_NODE
  content: [
    { type: typeof POST_QUESTION_TITLE_NODE; content?: WrittenPageNode[] },
    { type: typeof POST_QUESTION_ANSWER_NODE; content: WrittenPageNode[] },
  ]
}
export type PostBoxBlock = { type: typeof POST_BOX_NODE; content: WrittenPageNode[] }
export type PostButtonBlock = { type: typeof POST_BUTTON_NODE; attrs: { label: string; href: string } }
export type PostTableCell = { type: "tableHeader" | "tableCell"; content: WrittenPageNode[] }
export type PostTableRow = { type: "tableRow"; content: PostTableCell[] }
export type PostTableBlock = { type: typeof POST_TABLE_NODE; content: PostTableRow[] }
export type PostSignUpBlock = { type: typeof POST_SIGN_UP_NODE }
/** Somebody from the People page (task people/01, Part 45). It holds the id alone, as a listing card does. */
export type PostPersonBlock = { type: typeof POST_PERSON_NODE; attrs: { personId: string } }

/** The blocks only a post may hold. An event's cleaner drops every one. */
export type PostOnlyBlock =
  | PostImageBlock
  | PostGalleryBlock
  | PostVideoBlock
  | PostQuestionBlock
  | PostBoxBlock
  | PostButtonBlock
  | PostTableBlock
  | PostSignUpBlock
  | PostPersonBlock

export type PostDocumentBlock = WrittenPageNode | PostListingCard | PostOnlyBlock
export type PostDocument = { type: "doc"; content?: PostDocumentBlock[] }

const POST_ONLY_NODES: readonly string[] = [
  POST_IMAGE_NODE,
  POST_GALLERY_NODE,
  POST_VIDEO_NODE,
  POST_QUESTION_NODE,
  POST_BOX_NODE,
  POST_BUTTON_NODE,
  POST_TABLE_NODE,
  POST_SIGN_UP_NODE,
  POST_PERSON_NODE,
]

/** Whether a block is words the shell's own renderer draws: a paragraph, a heading, a list or a quote. */
export function isWrittenBlock(block: PostDocumentBlock): block is WrittenPageNode {
  return block.type !== LISTING_CARD_NODE && !POST_ONLY_NODES.includes(block.type)
}

export function emptyPostDocument(): PostDocument {
  return { type: "doc", content: [] }
}

/** A listing's id and a person's are uuids; anything else cannot be one and is dropped. */
const RECORD_ID = /^[a-zA-Z0-9-]{1,36}$/

type Raw = { type?: unknown; attrs?: Record<string, unknown>; content?: unknown }

function asNode(value: unknown): Raw | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  const raw = value as { type?: unknown; attrs?: unknown; content?: unknown }
  const attrs =
    raw.attrs && typeof raw.attrs === "object" && !Array.isArray(raw.attrs)
      ? (raw.attrs as Record<string, unknown>)
      : {}
  return { type: raw.type, attrs, content: raw.content }
}

function childrenOf(value: unknown): Raw[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((child) => asNode(child) ?? [])
}

function words(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : ""
}

/** Who took a picture, with a link only when it is a web address. */
export function cleanCredit(credit: unknown, url: unknown): { credit: string; creditUrl: string } {
  const name = words(credit, POST_CREDIT_MAX)
  const link = words(url, POST_CREDIT_URL_MAX)
  return { credit: name, creditUrl: name && /^https?:\/\//i.test(link) ? link : "" }
}

function cleanPicture(value: unknown): PostPicture | null {
  if (!value || typeof value !== "object") return null
  const raw = value as Record<string, unknown>
  const src = typeof raw.src === "string" ? raw.src.trim() : ""
  if (!src || src.length > 600 || !isSafeMediaUrl(src)) return null
  return {
    src,
    alt: words(raw.alt, POST_ALT_MAX),
    caption: words(raw.caption, POST_CAPTION_MAX),
    ...cleanCredit(raw.credit, raw.creditUrl),
  }
}

/** Words inside a box, an answer or a cell. A heading in one becomes a paragraph, so the outline is the post's own. */
function cleanInside(content: unknown): WrittenPageNode[] {
  const cleaned = cleanWrittenPageBody({ type: "doc", content }).content ?? []
  const blocks = cleaned.flatMap((block): WrittenPageNode[] => {
    if (block.type === "heading") return [{ type: "paragraph", ...(block.content ? { content: block.content } : {}) }]
    return ["paragraph", "bulletList", "orderedList", "blockquote"].includes(block.type) ? [block] : []
  })
  return blocks.length ? blocks : [{ type: "paragraph" }]
}

/** One line of words, such as a question: no breaks and no blocks. */
function cleanLine(content: unknown): WrittenPageNode[] {
  const [line] = cleanWrittenPageBody({ type: "doc", content: [{ type: "paragraph", content }] }).content ?? []
  return (line?.content ?? []).filter((node) => node.type === "text")
}

function cleanTable(node: Raw): PostTableBlock | null {
  const rows = childrenOf(node.content)
    .filter((row) => row.type === "tableRow")
    .slice(0, MAX_TABLE_ROWS)
    .map((row): PostTableRow => ({
      type: "tableRow",
      content: childrenOf(row.content)
        .flatMap((cell): PostTableCell[] =>
          cell.type === "tableHeader" || cell.type === "tableCell"
            ? [{ type: cell.type, content: cleanInside(cell.content) }]
            : []
        )
        .slice(0, MAX_TABLE_COLUMNS),
    }))
    .filter((row) => row.content.length > 0)
  if (!rows.length) return null
  // Every row as wide as the widest, because the editor refuses a ragged table.
  const width = Math.max(...rows.map((row) => row.content.length))
  for (const row of rows) {
    while (row.content.length < width) row.content.push({ type: "tableCell", content: [{ type: "paragraph" }] })
  }
  return { type: POST_TABLE_NODE, content: rows }
}

function cleanPostOnlyBlock(node: Raw): PostOnlyBlock | null {
  const attrs = node.attrs ?? {}
  switch (node.type) {
    case POST_IMAGE_NODE: {
      const picture = cleanPicture(attrs)
      return picture ? { type: POST_IMAGE_NODE, attrs: picture } : null
    }
    case POST_GALLERY_NODE: {
      const images = (Array.isArray(attrs.images) ? attrs.images : [])
        .flatMap((image) => cleanPicture(image) ?? [])
        .slice(0, GALLERY_MAX)
      if (!images.length) return null
      // One picture left is a picture, not a gallery.
      if (images.length < GALLERY_MIN) return { type: POST_IMAGE_NODE, attrs: images[0]! }
      return { type: POST_GALLERY_NODE, attrs: { images } }
    }
    case POST_VIDEO_NODE: {
      const video = typeof attrs.url === "string" ? readVideoLink(attrs.url) : null
      return video
        ? { type: POST_VIDEO_NODE, attrs: { url: video.url, caption: words(attrs.caption, POST_CAPTION_MAX) } }
        : null
    }
    case POST_QUESTION_NODE: {
      const children = childrenOf(node.content)
      const title = cleanLine(children.find((child) => child.type === POST_QUESTION_TITLE_NODE)?.content)
      return {
        type: POST_QUESTION_NODE,
        content: [
          { type: POST_QUESTION_TITLE_NODE, ...(title.length ? { content: title } : {}) },
          {
            type: POST_QUESTION_ANSWER_NODE,
            content: cleanInside(children.find((child) => child.type === POST_QUESTION_ANSWER_NODE)?.content),
          },
        ],
      }
    }
    case POST_BOX_NODE:
      return { type: POST_BOX_NODE, content: cleanInside(node.content) }
    case POST_BUTTON_NODE: {
      const href = typeof attrs.href === "string" ? attrs.href.trim() : ""
      const label = words(attrs.label, POST_BUTTON_LABEL_MAX)
      if (!label || href.length > POST_LINK_MAX || !isSafeWrittenPageLink(href)) return null
      return { type: POST_BUTTON_NODE, attrs: { label, href } }
    }
    case POST_TABLE_NODE:
      return cleanTable(node)
    case POST_SIGN_UP_NODE:
      return { type: POST_SIGN_UP_NODE }
    case POST_PERSON_NODE: {
      const id = attrs.personId
      return typeof id === "string" && RECORD_ID.test(id) ? { type: POST_PERSON_NODE, attrs: { personId: id } } : null
    }
    default:
      return null
  }
}

function cleanCard(node: Raw): PostListingCard | null {
  const id = node.attrs?.listingId
  if (node.type !== LISTING_CARD_NODE || typeof id !== "string" || !RECORD_ID.test(id)) return null
  return {
    type: LISTING_CARD_NODE,
    attrs: {
      listingId: id,
      ...(node.attrs?.size === "small" ? { size: "small" as const } : {}),
      ...(node.attrs?.numbered === true ? { numbered: true as const } : {}),
    },
  }
}

/**
 * Takes whatever arrived and returns only the shapes a post allows. Every read
 * and write of a post's words goes through here, the waiting ones too.
 */
export function cleanPostDocument(value: unknown): PostDocument {
  const raw = asNode(value)
  if (raw?.type !== "doc") return emptyPostDocument()

  const content: PostDocumentBlock[] = []
  const seen = new Map<string, number>()
  for (const node of childrenOf(raw.content)) {
    const block: PostDocumentBlock | null = cleanCard(node) ?? cleanPostOnlyBlock(node)
    if (block) {
      const count = (seen.get(block.type) ?? 0) + 1
      const most =
        block.type === POST_SIGN_UP_NODE
          ? 1
          : block.type === LISTING_CARD_NODE
            ? MAX_POST_LISTING_CARDS
            : MAX_BLOCKS_OF_A_KIND
      if (count > most) continue
      seen.set(block.type, count)
      content.push(block)
      continue
    }
    const [written] = cleanWrittenPageBody({ type: "doc", content: [node] }).content ?? []
    if (written) content.push(written)
  }
  return { type: "doc", content }
}

/** Every listing the post's cards point at, in order, once each. */
export function postDocumentListingIds(body: PostDocument): string[] {
  const ids = (body.content ?? []).flatMap((block) =>
    block.type === LISTING_CARD_NODE ? [block.attrs.listingId] : []
  )
  return [...new Set(ids)]
}

/** Everybody whose card is in the post, in order, once each. */
export function postDocumentPeopleIds(body: PostDocument): string[] {
  return [
    ...new Set((body.content ?? []).flatMap((block) => (block.type === POST_PERSON_NODE ? [block.attrs.personId] : []))),
  ]
}

/** One block's words. A picture's are its caption, a button's its label, and a card has none. */
function postBlockText(block: PostDocumentBlock): string {
  if (isWrittenBlock(block)) return writtenPageText(block)
  switch (block.type) {
    case POST_IMAGE_NODE:
      return block.attrs.caption
    case POST_GALLERY_NODE:
      return block.attrs.images.map((image) => image.caption).join(" ")
    case POST_VIDEO_NODE:
      return block.attrs.caption
    case POST_BUTTON_NODE:
      return block.attrs.label
    case POST_BOX_NODE:
    case POST_TABLE_NODE:
    case POST_QUESTION_NODE:
      // The shell's reader goes down through any tree of nodes to its text.
      return writtenPageText(block as unknown as WrittenPageNode)
    default:
      return ""
  }
}

/** The post's words as plain text, for search, the feed and counting. */
export function postDocumentText(body: PostDocument): string {
  return (body.content ?? []).map(postBlockText).join(" ")
}

/** Every address the words link to, buttons included, once each. */
export function postDocumentLinks(body: PostDocument): string[] {
  const found = new Set<string>()
  const walk = (node: { marks?: unknown; content?: unknown }) => {
    for (const mark of (Array.isArray(node.marks) ? node.marks : []) as WrittenPageNode["marks"] & object) {
      if (mark.type === "link" && mark.attrs?.href) found.add(mark.attrs.href)
    }
    for (const child of Array.isArray(node.content) ? node.content : []) walk(child as WrittenPageNode)
  }
  for (const block of body.content ?? []) {
    if (block.type === POST_BUTTON_NODE) found.add(block.attrs.href)
    else walk(block as WrittenPageNode)
  }
  return [...found].slice(0, 300)
}

/** Every picture in the words, in order, for the large viewer. The cover comes before them. */
export function postDocumentPictures(body: PostDocument): PostPicture[] {
  return (body.content ?? []).flatMap((block) => {
    if (block.type === POST_IMAGE_NODE) return [block.attrs]
    if (block.type === POST_GALLERY_NODE) return block.attrs.images
    return []
  })
}
