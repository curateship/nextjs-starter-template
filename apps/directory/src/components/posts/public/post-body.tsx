import * as React from "react"

import { PersonRow } from "@/components/directory-people/public/person-cards"
import { WrittenPageBody } from "@/components/pages/written-page-body"
import { PostListingCardView, PostOnlyBlockView, type OpenPicture } from "@/components/posts/public/post-blocks"
import type { PublicListingCard } from "@/lib/api/directory/public"
import type { PublicPersonCard } from "@/lib/directory-people/person-card"
import { usePublicHeader } from "@/lib/branding"
import type { WrittenPageNode } from "@/lib/pages/written-page-body"
import { LISTING_CARD_NODE } from "@/lib/posts/post-body"
import {
  isWrittenBlock,
  POST_BOX_NODE,
  POST_PERSON_NODE,
  POST_QUESTION_NODE,
  POST_SIGN_UP_NODE,
  POST_TABLE_NODE,
  type PostDocument,
  type PostDocumentBlock,
} from "@/lib/posts/post-blocks"
import { postHeadings } from "@/lib/posts/post-headings"
import { placeAnchor } from "@/lib/posts/post-places"
import { cn } from "@/lib/utils"

/** The blocks that hold paragraphs of their own, set like the rest of the words. */
const WORDY_BLOCKS: ReadonlySet<string> = new Set([POST_BOX_NODE, POST_QUESTION_NODE, POST_TABLE_NODE])

/**
 * Draws the words of a post, and an event's, which hold the same written
 * blocks and listing cards and none of the others. The written blocks go
 * through the shell's own renderer, which builds React elements and never a
 * string of markup. Each listing card is looked up by id in `listingCards`.
 *
 * A card whose listing is not in `listingCards` draws nothing and takes no
 * number. That is how a listing that became a draft, was deleted, or sits on
 * another site drops out of a post without breaking it.
 *
 * A top-level heading is drawn on its own, inside a box carrying the id the
 * contents list links to. The heading itself still goes through the shell's
 * renderer, so its size and weight are the shell's.
 */
export function PostBody({
  body,
  listingCards,
  people,
  onOpenPicture,
  signUp = null,
  wordsClassName,
}: {
  body: PostDocument
  listingCards: PublicListingCard[]
  /** The people its cards point at. One who is not here draws nothing. */
  people?: PublicPersonCard[]
  onOpenPicture?: OpenPicture
  /** The sign-up box, for the block that places it. Nothing draws while the site has none. */
  signUp?: React.ReactNode
  /** How the words themselves are set. A listing card, a photo and the sign-up box keep their own sizes. */
  wordsClassName?: string
}) {
  // A heading or a card jumped to stops below the header rather than behind
  // it, and the header is only in the way on a site that keeps it on screen.
  const jumpStop = usePublicHeader().sticky ? "scroll-mt-24" : "scroll-mt-4"
  const anchorByIndex = new Map(postHeadings(body).map((heading) => [heading.index, heading.id]))
  const pieces = bodyPieces(body.content ?? [], listingCards)

  return (
    <div className="grid grid-cols-1 gap-4">
      {pieces.map((piece) => {
        const { index } = piece
        if (piece.kind === "words") {
          return (
            <div key={index} className={wordsClassName}>
              <WrittenPageBody body={{ type: "doc", content: piece.blocks }} />
            </div>
          )
        }
        if (piece.kind === "card") {
          return (
            <div key={index} id={piece.first ? placeAnchor(piece.card.slug) : undefined} className={jumpStop}>
              <PostListingCardView listing={piece.card} small={piece.small} number={piece.number} />
            </div>
          )
        }
        const { block } = piece
        if (isWrittenBlock(block)) {
          return (
            <div key={index} id={anchorByIndex.get(index)} className={cn(jumpStop, wordsClassName)}>
              <WrittenPageBody body={{ type: "doc", content: [block] }} />
            </div>
          )
        }
        if (block.type === POST_SIGN_UP_NODE) return <React.Fragment key={index}>{signUp}</React.Fragment>
        if (block.type === LISTING_CARD_NODE) return null
        if (block.type === POST_PERSON_NODE) {
          const person = people?.find((each) => each.id === block.attrs.personId)
          return person ? <PersonRow key={index} person={person} showRole boxed /> : null
        }
        return (
          <div key={index} className={WORDY_BLOCKS.has(block.type) ? wordsClassName : undefined}>
            <PostOnlyBlockView block={block} onOpenPicture={onOpenPicture} />
          </div>
        )
      })}
    </div>
  )
}

type Piece = { index: number } & (
  | { kind: "words"; blocks: WrittenPageNode[] }
  | { kind: "card"; card: PublicListingCard; small: boolean; number: number | null; first: boolean }
  | { kind: "block"; block: PostDocumentBlock }
)

/**
 * The body in the order it is drawn. Runs of paragraphs, lists and quotes are
 * drawn together, so the space between two paragraphs is the written page's
 * own. Numbers count the numbered cards a reader can see.
 */
function bodyPieces(blocks: PostDocumentBlock[], listingCards: PublicListingCard[]): Piece[] {
  const cards = new Map(listingCards.map((card) => [card.id, card]))
  const shown = new Set<string>()
  const pieces: Piece[] = []
  let count = 0
  for (const [index, block] of blocks.entries()) {
    if (block.type === LISTING_CARD_NODE) {
      const { listingId, size, numbered } = block.attrs as { listingId: string; size?: "small"; numbered?: true }
      const card = cards.get(listingId)
      if (!card) continue
      if (numbered) count += 1
      pieces.push({
        kind: "card",
        index,
        card,
        small: size === "small",
        number: numbered ? count : null,
        first: !shown.has(listingId),
      })
      shown.add(listingId)
      continue
    }
    if (isWrittenBlock(block) && block.type !== "heading") {
      const last = pieces.at(-1)
      if (last?.kind === "words") last.blocks.push(block)
      else pieces.push({ kind: "words", index, blocks: [block] })
      continue
    }
    pieces.push({ kind: "block", index, block })
  }
  return pieces
}
