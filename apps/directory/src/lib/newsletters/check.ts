import type { BroadcastBlock } from "@/lib/broadcasts/blocks"
import { renderBroadcastEmailHtml } from "@/lib/broadcasts/render"
import {
  asContent,
  isNewsletterBlock,
  isPlaceBlock,
  newsletterBlocksOf,
  placesIn,
  readIntroContent,
  readPlacesContent,
  type IntroContent,
  type NewsletterPlace,
  type PlacesContent,
  type UsedName,
} from "@/lib/newsletters/block-types"
import { newsletterBlockHtml } from "@/lib/newsletters/email-html"
import type { NewsletterSettings } from "@/lib/newsletters/settings"
import { bannedIn, findWords, withoutWords } from "@/lib/newsletters/word-pieces"

/**
 * What a draft is checked for while it is open (task newsletters/01, Parts 42, 43
 * and 53), and what the buttons beside each line do. Pure, and worked out from
 * the blocks as they are typed, so a line goes away the moment it is put right.
 */

/** Where a marked name or word is. `key` is the place it is under, or null for the block's own words. */
export type MarkedWords = { blockId: string; key: string | null; words: string }

type Text = { blockId: string; key: string | null; texts: string[]; names: UsedName[] }

/** Every stretch of text the AI writes. The site's own words about a place are the site's, and are left out. */
function writtenTexts(blocks: BroadcastBlock[]): Text[] {
  return newsletterBlocksOf(blocks).flatMap(({ id, kind, content }): Text[] => {
    if (kind === "intro") {
      const intro = readIntroContent(content)
      return [{ blockId: id, key: null, texts: [intro.hello, ...intro.paragraphs, intro.lead, ...intro.points.map((point) => point.text)], names: intro.names }]
    }
    if (!isPlaceBlock(kind)) return []
    return readPlacesContent(kind, content)
      .places.filter((place) => place.words !== place.own)
      .map((place) => ({ blockId: id, key: place.key, texts: [place.words], names: place.names }))
  })
}

/** Names that match nothing on the site and that nobody has said are fine. */
export const unknownNames = (blocks: BroadcastBlock[]): MarkedWords[] =>
  writtenTexts(blocks).flatMap(({ blockId, key, texts, names }) =>
    names
      .filter((name) => !name.ok && !name.href && texts.some((text) => findWords(text, name.name).length))
      .map((name) => ({ blockId, key, words: name.name }))
  )

/** The names of the site's own records in an email. A banned word inside one is let through. */
export const realNamesIn = (blocks: BroadcastBlock[]): string[] => [
  ...new Set(writtenTexts(blocks).flatMap(({ names }) => names.filter((name) => name.ok).map((name) => name.name)).concat(placesIn(blocks).map(({ place }) => place.name))),
]

export function bannedWordsIn(blocks: BroadcastBlock[], banned: readonly string[]): MarkedWords[] {
  if (!banned.length) return []
  const real = realNamesIn(blocks)
  return writtenTexts(blocks).flatMap(({ blockId, key, texts }) => [...new Set(texts.flatMap((text) => bannedIn(text, banned, real)))].map((words) => ({ blockId, key, words })))
}

const changeBlock = (blocks: BroadcastBlock[], blockId: string, change: { intro?: (intro: IntroContent) => IntroContent; places?: (content: PlacesContent) => PlacesContent }) =>
  blocks.map((block): BroadcastBlock => {
    if (block.id !== blockId || block.kind !== "app" || !isNewsletterBlock(block.appKind)) return block
    if (block.appKind === "intro") return change.intro ? { ...block, content: asContent(change.intro(readIntroContent(block.content))) } : block
    if (!isPlaceBlock(block.appKind) || !change.places) return block
    return { ...block, content: asContent(change.places(readPlacesContent(block.appKind, block.content))) }
  })

const changePlace = (content: PlacesContent, key: string | null, change: (place: NewsletterPlace) => NewsletterPlace): PlacesContent => ({
  ...content,
  places: content.places.map((place) => (place.key === key ? change(place) : place)),
})

/** Takes words out of the one text they were marked in. */
export function takeWordsOut(blocks: BroadcastBlock[], { blockId, key, words }: MarkedWords): BroadcastBlock[] {
  const real = realNamesIn(blocks).filter((name) => name.toLowerCase() !== words.toLowerCase())
  const without = (text: string) => withoutWords(text, words, real)
  const drop = (names: UsedName[]) => names.filter((name) => name.name !== words)
  return changeBlock(blocks, blockId, {
    intro: (intro) => ({
      ...intro,
      hello: without(intro.hello),
      paragraphs: intro.paragraphs.map(without),
      lead: without(intro.lead),
      points: intro.points.map((point) => ({ ...point, text: without(point.text) })),
      names: drop(intro.names),
    }),
    places: (content) => ({ ...changePlace(content, key, (place) => ({ ...place, words: without(place.words), names: drop(place.names), typed: true })), changed: true }),
  })
}

/** "It's fine" with no page, or a page to link the name to. */
export function settleName(blocks: BroadcastBlock[], { blockId, key, words }: MarkedWords, href: string): BroadcastBlock[] {
  const settle = (names: UsedName[]) => names.map((name) => (name.name === words ? { ...name, href, ok: true } : name))
  return changeBlock(blocks, blockId, {
    intro: (intro) => ({ ...intro, names: settle(intro.names) }),
    places: (content) => changePlace(content, key, (place) => ({ ...place, names: settle(place.names) })),
  })
}

/** Takes a place out of its block, and out of the highlights that point at it. */
export function withoutPlace(blocks: BroadcastBlock[], key: string): BroadcastBlock[] {
  return blocks.map((block): BroadcastBlock => {
    if (block.kind !== "app" || !isNewsletterBlock(block.appKind)) return block
    if (block.appKind === "intro") {
      const intro = readIntroContent(block.content)
      return intro.points.some((point) => point.key === key) ? { ...block, content: asContent({ ...intro, points: intro.points.filter((point) => point.key !== key) }) } : block
    }
    if (!isPlaceBlock(block.appKind)) return block
    const content = readPlacesContent(block.appKind, block.content)
    if (!content.places.some((place) => place.key === key)) return block
    return { ...block, content: asContent({ ...content, places: content.places.filter((place) => place.key !== key), changed: true }) }
  })
}

/**
 * Where Gmail cuts an email off, in bytes of HTML. Google doesn't publish it:
 * companies that send email report about 102 KB, pictures not counted.
 */
export const GMAIL_LIMIT = 102_000

/** The email's own HTML as it is sent, in bytes. */
export function emailBytes(blocks: BroadcastBlock[], { preheader, appName }: { preheader: string; appName: string }): number {
  const html = renderBroadcastEmailHtml(blocks, {
    preheader,
    appName,
    renderAppBlock: (block, context) => (isNewsletterBlock(block.appKind) ? newsletterBlockHtml(block.appKind, block.content, context.appName) : ""),
  })
  return new TextEncoder().encode(html).length
}

/** Whether the email's own footer says who sent it and how to leave (Part 23). */
export function footerProblem(blocks: BroadcastBlock[]): string {
  const footers = blocks.flatMap((block) => (block.kind === "footer" ? [block.content] : []))
  if (!footers.length) return "Add a Footer block. It says who sent the email and how to unsubscribe."
  if (!footers.some((footer) => footer.companyName.trim() && footer.companyAddress.trim())) return "Fill in the business name and mailing address in the Footer block."
  return footers.some((footer) => footer.showUnsubscribe) ? "" : "Switch the unsubscribe link on in the Footer block."
}

/** Every Footer says who is writing (Part 23). One written before the settings were typed gets them when it is opened to send. */
export const withWhoIsWriting = (blocks: BroadcastBlock[], { businessName, address }: Pick<NewsletterSettings, "businessName" | "address">): BroadcastBlock[] =>
  blocks.map((block) =>
    block.kind === "footer" ? { ...block, content: { ...block.content, companyName: businessName, companyAddress: address, showUnsubscribe: true } } : block
  )

/** Put back (Part 51): the words from before Write again. A place added since then keeps its own. */
export const placesPutBack = ({ places, before }: PlacesContent) => ({ places: places.map((place) => ({ ...place, ...before?.[place.key] })), before: null })
export const introPutBack = ({ before }: IntroContent) => ({ ...before, before: null })
