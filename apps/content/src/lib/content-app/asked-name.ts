import { quoteOneLine } from "@/lib/format/quote-text"

/** How a question names a record that has no name of its own, such as a post: its first words in quotes, or what it is ("this draft") while it has none. */
export function askedName(words: string | null | undefined, whatItIs: string) {
  return words?.trim() ? quoteOneLine(words, 40) : whatItIs
}
