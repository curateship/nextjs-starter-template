import type { BroadcastListItem, BroadcastTemplateItem } from "@/lib/api/email/broadcasts"
import type { SequenceItem } from "@/lib/api/email/sequences"
import { quoteOneLine } from "@/lib/format/quote-text"

/** What Delete asks, the same from a list's row and from the open record's footer. */
export function deleteBroadcastsQuestion(items: Pick<BroadcastListItem, "subject">[]) {
  return {
    title: items.length === 1 ? `Delete ${quoteOneLine(items[0]!.subject)}?` : `Delete ${items.length} broadcasts?`,
    description: "The broadcast and everything in it goes for good. Anything already sent stays sent: this cannot unsend it.",
    confirmLabel: "Delete",
  }
}

export function deleteTemplatesQuestion(items: Pick<BroadcastTemplateItem, "name" | "isDefault">[]) {
  return {
    title: items.length === 1 ? `Delete ${quoteOneLine(items[0]!.name)}?` : `Delete ${items.length} templates?`,
    description: items.some((template) => template.isDefault)
      ? "The template goes for good. Broadcasts already started from it keep their words. New broadcasts will start from the starter blocks until another template is the default."
      : "The template goes for good. Broadcasts already started from it keep their words.",
    confirmLabel: "Delete",
  }
}

export function deleteSequencesQuestion(items: Pick<SequenceItem, "name">[]) {
  return {
    title: items.length === 1 ? `Delete ${quoteOneLine(items[0]!.name)}?` : `Delete ${items.length} sequences?`,
    description:
      "The sequence and its emails go for good. People partway through get nothing more from it. Emails already sent stay sent.",
    confirmLabel: "Delete",
  }
}
