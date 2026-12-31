import { asContent, NEWSLETTER_BLOCKS, readBlockContent } from "@/lib/newsletters/block-types"
import { newsletterBlockHtml } from "@/lib/newsletters/email-html"
import type { AppEmailBlockServer } from "@/server/app-options"

/** The server's half of every Newsletters block: what cleans it on its way in, and what mails it. */
export const NEWSLETTER_EMAIL_BLOCKS: Record<string, AppEmailBlockServer> = Object.fromEntries(
  NEWSLETTER_BLOCKS.map((kind): [string, AppEmailBlockServer] => [
    kind,
    {
      clean: (content) => asContent(readBlockContent(kind, content)),
      html: (content, { appName }) => newsletterBlockHtml(kind, content, appName),
    },
  ])
)
