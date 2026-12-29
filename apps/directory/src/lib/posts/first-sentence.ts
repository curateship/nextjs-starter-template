import { writtenPageText } from "@/lib/pages/written-page-body"
import { isWrittenBlock, postDocumentText, type PostDocument } from "@/lib/posts/post-blocks"

const FIRST_SENTENCE_MAX = 300

/** The first sentence of some words, never longer than a summary may be. */
export function firstSentence(words: string): string {
  const text = words
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .trim()
  const sentenceEnd = text.search(/[.!?](?:\s|$)/)
  const sentence = sentenceEnd === -1 ? text : text.slice(0, sentenceEnd + 1)
  return sentence.length <= FIRST_SENTENCE_MAX
    ? sentence
    : `${sentence.slice(0, FIRST_SENTENCE_MAX - 1).trimEnd()}…`
}

/**
 * The sentence that stands in for a post's empty summary (task posts/01, Part
 * 25). It comes from the first paragraph, so a post that opens on a heading or
 * a photo is not described by either. Migration 0184 works out the same thing
 * for posts written before it.
 */
export function postFirstSentence(body: PostDocument): string {
  for (const block of body.content ?? []) {
    if (!isWrittenBlock(block) || block.type !== "paragraph") continue
    const sentence = firstSentence(writtenPageText(block))
    if (sentence) return sentence
  }
  return firstSentence(postDocumentText(body))
}

/** What a post says about itself in a list, in search and on Google. */
export function postSummaryOr(summary: string, sentence: string): string {
  return summary.trim() || sentence
}
