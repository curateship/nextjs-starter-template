import { createBroadcastBlock, type BroadcastBlock } from "@/lib/broadcasts/blocks"
import { renderBroadcastEmailHtml } from "@/lib/broadcasts/render"
import { escapeHtml } from "@/lib/email/escape-html"

/** One block with its own words over the usual setup. */
function block<K extends "header" | "richText" | "button">(
  kind: K,
  content: Partial<Extract<BroadcastBlock, { kind: K }>["content"]>
): BroadcastBlock {
  const made = createBroadcastBlock(kind)
  return { ...made, content: { ...made.content, ...content } } as BroadcastBlock
}

/**
 * A reminder by email, in the look of the sign-in emails: the site's name, the
 * reminder, a line under it and a button (Tyler, 1 Jan 2027, pick 55). The
 * plain text beside it says the same, for a reader that shows no design.
 */
export function composeReminderEmail({
  message,
  detail,
  link,
  linkText = "Open the program",
  appName,
}: {
  message: string
  detail: string
  link: string
  linkText?: string
  appName: string
}) {
  return {
    subject: message,
    text: [message, "", detail, "", link].join("\n"),
    html: renderBroadcastEmailHtml(
      [
        block("header", { alignment: "left" }),
        block("richText", { htmlContent: `<h1>${escapeHtml(message)}</h1><p>${escapeHtml(detail)}</p>` }),
        block("button", { label: linkText, url: link, alignment: "left", padding: 20 }),
      ],
      { preheader: detail, appName, renderStyle: "system" }
    ),
  }
}
