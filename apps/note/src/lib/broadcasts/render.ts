import {
  ACTION_URL_TOKEN,
  safeLinkUrl,
  type AppEmailBlock,
  type BroadcastBlock,
} from "@/lib/broadcasts/blocks"
import { escapeHtml } from "@/lib/email/escape-html"
import { resolveAppName } from "@/lib/branding"

/**
 * Renders broadcast blocks into table-based, inline-styled email HTML that
 * survives Outlook (MSO) and Gmail. Personalization tokens ({{firstName}},
 * {{lastName}}, {{email}}, {{unsubscribe_url}}) are left in place — the send
 * loop replaces them per recipient with HTML-escaped values.
 */

const EMAIL_MAX_WIDTH = 600

export type EmailRenderStyle = "standard" | "system"

/** What an app's block is drawn with, beside its own content. */
export type AppEmailBlockContext = {
  appName: string
  renderStyle: EmailRenderStyle
}

/**
 * Turns an app's block into email HTML, or "" to leave it out. Handed in by
 * the server (`src/server/email/broadcasts.ts`), because the app's half of it
 * is in `src/app/server-options.ts` and this file also runs in the browser.
 */
export type RenderAppEmailBlock = (
  block: AppEmailBlock,
  context: AppEmailBlockContext
) => string

function mergeStyleStrings(currentStyles: string, extraStyles: string) {
  const styles = new Map<string, string>()
  for (const styleString of [currentStyles, extraStyles]) {
    for (const declaration of styleString.split(";")) {
      const trimmed = declaration.trim()
      if (!trimmed) continue
      const separator = trimmed.indexOf(":")
      if (separator === -1) continue
      const property = trimmed.slice(0, separator).trim().toLowerCase()
      const value = trimmed.slice(separator + 1).trim()
      if (!property || !value) continue
      styles.set(property, value)
    }
  }
  return Array.from(styles.entries())
    .map(([property, value]) => `${property}:${value}`)
    .join(";")
    .concat(styles.size ? ";" : "")
}

function mergeInlineStyles(openingTag: string, extraStyles: string) {
  const normalized = extraStyles.trim()
  if (/style=/i.test(openingTag)) {
    return openingTag.replace(
      /style=(['"])(.*?)\1/i,
      (_match, quote, currentStyles) =>
        `style=${quote}${mergeStyleStrings(currentStyles, normalized)}${quote}`
    )
  }
  return openingTag.replace(
    />$/,
    ` style="${mergeStyleStrings("", normalized)}">`
  )
}

function styleOpeningTags(html: string, tagName: string, styles: string) {
  return html.replace(new RegExp(`<${tagName}(\\s[^>]*)?>`, "gi"), (match) =>
    mergeInlineStyles(match, styles)
  )
}

const RICH_TEXT_TAG_STYLES: Array<[string, string]> = [
  [
    "h1",
    "margin:0 0 16px 0;padding-top:7px;font-size:32px;line-height:1.2;font-weight:700;color:#111827;font-family:Arial,sans-serif;",
  ],
  [
    "h2",
    "margin:0 0 16px 0;padding-top:7px;font-size:28px;line-height:1.25;font-weight:700;color:#111827;font-family:Arial,sans-serif;",
  ],
  [
    "h3",
    "margin:0 0 14px 0;padding-top:7px;font-size:22px;line-height:1.3;font-weight:700;color:#111827;font-family:Arial,sans-serif;",
  ],
  [
    "h4",
    "margin:0 0 12px 0;padding-top:7px;font-size:18px;line-height:1.35;font-weight:700;color:#111827;font-family:Arial,sans-serif;",
  ],
  ["p", "margin:0 0 24px 0;"],
  [
    "ul",
    "margin:0 0 16px 0;padding-left:24px;list-style-type:disc;list-style-position:outside;",
  ],
  [
    "ol",
    "margin:0 0 16px 0;padding-left:24px;list-style-type:decimal;list-style-position:outside;",
  ],
  ["li", "margin:0 0 4px 0;"],
  ["a", "color:#2563eb;text-decoration:underline;"],
  [
    "blockquote",
    "margin:0 0 24px 0;padding-left:16px;border-left:4px solid #e5e7eb;color:#4b5563;",
  ],
  [
    "img",
    "display:block;max-width:100%;height:auto;margin:0 auto 24px auto;box-sizing:border-box;border:0;border-radius:8px;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic;",
  ],
]

function normalizeRichTextHtml(htmlContent: string) {
  return htmlContent
    .replace(/<p(?:\s[^>]*)?>\s*(?:&nbsp;|\u00a0|<br[^>]*>)?\s*<\/p>/gi, "")
    .trim()
}

/** Gives older and pasted images a useful label when their editor did not. */
function ensureImageAltText(htmlContent: string) {
  return htmlContent.replace(/<img\b[^>]*>/gi, (openingTag) => {
    const alt = openingTag.match(/\salt\s*=\s*(["'])(.*?)\1/i)
    if (alt?.[2].trim()) return openingTag
    if (alt) return openingTag.replace(alt[0], ' alt="Email image"')
    return openingTag.replace(/\s*\/?>$/, (ending) =>
      ` alt="Email image"${ending}`
    )
  })
}

function styleRichTextHtml(
  htmlContent: string,
  renderStyle: EmailRenderStyle
) {
  let styled = ensureImageAltText(normalizeRichTextHtml(htmlContent))
  const tagStyles = RICH_TEXT_TAG_STYLES.map(([tag, styles]) => {
    if (renderStyle !== "system") return [tag, styles] as const
    if (tag === "h1") {
      return [
        tag,
        "margin:0 0 12px 0;padding-top:0;font-size:20px;line-height:1.2;font-weight:700;color:#111827;font-family:Arial,sans-serif;",
      ] as const
    }
    if (tag === "p") return [tag, "margin:0 0 24px 0;"] as const
    return [tag, styles] as const
  })
  for (const [tag, styles] of tagStyles) {
    styled = styleOpeningTags(styled, tag, styles)
  }
  // Paragraphs nested in list items keep the list compact.
  return styled.replace(
    /<li([^>]*)>\s*<p([^>]*)>/gi,
    (_match, liAttributes = "", paragraphAttributes = "") =>
      `<li${liAttributes}><p${paragraphAttributes}>`.replace(
        /<p([^>]*)>/i,
        (paragraphTag) => mergeInlineStyles(paragraphTag, "margin:0;")
      )
  )
}

function renderAppName(
  appName: string,
  color: string,
  hasLogo = false,
  renderStyle: EmailRenderStyle = "standard"
) {
  const fontSize = renderStyle === "system" ? 18 : 20
  return `<p style="margin:0${hasLogo ? " 0 12px 0" : ""};font-family:Arial,sans-serif;font-size:${fontSize}px;line-height:1.25;font-weight:bold;color:${color};">${escapeHtml(appName)}</p>`
}

/** A plain dark or light label that stays readable on the chosen header. */
function headerTextColor(backgroundColor: string) {
  const hex = backgroundColor.slice(1)
  const full = hex.length === 3 ? hex.replace(/(.)/g, "$1$1") : hex
  const [red, green, blue] = [0, 2, 4].map((offset) =>
    Number.parseInt(full.slice(offset, offset + 2), 16)
  )
  // Weighted brightness is enough for these two high-contrast choices and is
  // understood by every mail client because the result is a fixed hex value.
  const brightness = red * 0.299 + green * 0.587 + blue * 0.114
  return brightness > 150 ? "#111827" : "#f9fafb"
}

export function renderBroadcastBlockHtml(
  block: BroadcastBlock,
  options: {
    appName?: string
    renderStyle?: EmailRenderStyle
    renderAppBlock?: RenderAppEmailBlock
  } = {}
): string {
  const renderStyle = options.renderStyle ?? "standard"
  switch (block.kind) {
    case "header": {
      const {
        logoUrl,
        logoWidth,
        logoHeight,
        showName,
        alignment,
        backgroundColor,
        paddingTop,
        paddingBottom,
      } = block.content
      // `inline-block`, not `block`. A block-level image ignores the cell's
      // `text-align` entirely and has to be pushed around with auto margins —
      // which is how "right" used to do nothing at all, since it got the same
      // `margin:0 0` as "left". Inline-block hands all three alignments to the
      // one `text-align` below, which is also what Outlook actually honours.
      const appName = resolveAppName(options.appName)
      // The name is real text and comes first, so blocking the decorative logo
      // never leaves a nameless message. A short image label avoids making a
      // screen reader repeat the app name twice. With the name switched off,
      // the logo's label carries the name instead, so a blocked image still
      // says who sent it. A header with no logo always shows the name, or it
      // would be an empty band.
      const nameShown = showName || !logoUrl
      const inner = `${nameShown ? renderAppName(appName, headerTextColor(backgroundColor), Boolean(logoUrl), renderStyle) : ""}${
        logoUrl
          ? `<img src="${escapeHtml(logoUrl)}" alt="${nameShown ? "Logo" : escapeHtml(appName)}" width="${logoWidth}" style="width:${logoWidth}px;height:${logoHeight ? `${logoHeight}px` : "auto"};display:inline-block;vertical-align:middle;border:0;outline:none;" />`
          : ""
      }`
      return `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${escapeHtml(backgroundColor)};"><tr><td style="padding:${paddingTop}px 20px ${paddingBottom}px 20px;text-align:${alignment};">${inner}</td></tr></table>`
    }

    case "richText": {
      const { htmlContent, backgroundColor, padding } = block.content
      const fontSize = renderStyle === "system" ? 14 : 16
      const cellPadding =
        renderStyle === "system" ? `0 ${padding}px` : `${padding}px`
      return `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${escapeHtml(backgroundColor)};"><tr><td style="padding:${cellPadding};font-family:Arial,sans-serif;font-size:${fontSize}px;line-height:1.6;color:#333333;">${styleRichTextHtml(htmlContent, renderStyle)}</td></tr></table>`
    }

    case "button": {
      const {
        label,
        url,
        backgroundColor,
        textColor,
        alignment,
        borderRadius,
        padding,
        blockBackgroundColor,
      } = block.content
      // A nested table, not a styled <a>. Outlook throws away padding and
      // background on a link, so the only shape that arrives looking like a
      // button everywhere is a one-cell table with the colour on the cell.
      // Checked here as well as on the way into the database, because the
      // editor draws every keystroke through this and an address is unusable
      // for most of the time it is being typed.
      const href = safeLinkUrl(url) || ACTION_URL_TOKEN
      const buttonPadding = renderStyle === "system" ? "10px 18px" : "12px 24px"
      const fontSize = renderStyle === "system" ? 14 : 16
      const inner = `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="display:inline-table;border-collapse:separate;"><tr><td style="background-color:${escapeHtml(backgroundColor)};border-radius:${borderRadius}px;text-align:center;"><a href="${escapeHtml(href)}" style="display:inline-block;padding:${buttonPadding};font-family:Arial,sans-serif;font-size:${fontSize}px;font-weight:bold;line-height:1.2;color:${escapeHtml(textColor)};text-decoration:none;border-radius:${borderRadius}px;">${escapeHtml(label)}</a></td></tr></table>`
      const cellPadding =
        renderStyle === "system"
          ? `0 ${padding}px 24px ${padding}px`
          : `${padding}px`
      return `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${escapeHtml(blockBackgroundColor)};"><tr><td style="padding:${cellPadding};text-align:${alignment};">${inner}</td></tr></table>`
    }

    case "divider": {
      const { color, thickness, width, spacing } = block.content
      return `<table width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:${spacing}px 0;text-align:center;"><hr style="border:none;border-top:${thickness}px solid ${escapeHtml(color)};width:${width}%;margin:0 auto;" /></td></tr></table>`
    }

    case "spacer": {
      // Height on the cell and as its line height, with nothing in it but a
      // zero-size space: Outlook draws an empty cell at its text's height,
      // not the one asked for, unless the line height is pinned exactly.
      const { height, backgroundColor } = block.content
      return `<table width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td height="${height}" style="height:${height}px;line-height:${height}px;font-size:0;mso-line-height-rule:exactly;background-color:${escapeHtml(backgroundColor)};">&nbsp;</td></tr></table>`
    }

    case "footer": {
      const { companyName, companyAddress, alignment, showUnsubscribe } =
        block.content
      let inner = ""
      if (companyName) {
        inner += `<p style="margin:0 0 4px 0;font-weight:bold;">${escapeHtml(companyName)}</p>`
      }
      if (companyAddress) {
        inner += `<p style="margin:0 0 12px 0;" class="unstyle-auto-detected-links">${escapeHtml(companyAddress)}</p>`
      }
      if (showUnsubscribe) {
        inner += `<p style="margin:0;"><a href="{{unsubscribe_url}}" style="color:#999999;text-decoration:underline;">Unsubscribe</a></p>`
      }
      return `<table width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:20px;text-align:${alignment};font-family:Arial,sans-serif;font-size:12px;color:#999999;">${inner}</td></tr></table>`
    }

    case "app":
      return (
        options.renderAppBlock?.(block, {
          appName: resolveAppName(options.appName),
          renderStyle,
        }) ?? ""
      )
  }
}

export function renderBroadcastEmailHtml(
  blocks: BroadcastBlock[],
  options: {
    preheader?: string
    appName?: string
    renderStyle?: EmailRenderStyle
    renderAppBlock?: RenderAppEmailBlock
  } = {}
): string {
  const preheader = options.preheader?.trim()
  const preheaderHtml = preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${escapeHtml(preheader)}</div>`
    : ""
  const appName = resolveAppName(options.appName)
  // A header block carries this identity itself. An email without one still
  // names its sender before any optional pictures in its written content.
  const identityRow = blocks.some((block) => block.kind === "header")
    ? ""
    : `<tr><td><table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#ffffff;"><tr><td style="padding:20px 20px 0 20px;">${renderAppName(appName, "#111827", false, options.renderStyle)}</td></tr></table></td></tr>`
  const wrappedBlocks =
    identityRow +
    blocks
      .map((block) => {
        const html = renderBroadcastBlockHtml(block, {
          appName,
          renderStyle: options.renderStyle,
          renderAppBlock: options.renderAppBlock,
        })
        // An app block with nothing to show takes no row at all.
        return block.kind === "app" && !html ? "" : `<tr><td>${html}</td></tr>`
      })
      .join("")

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><meta name="format-detection" content="address=no"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>@media only screen and (max-width:${EMAIL_MAX_WIDTH + 20}px){.email-container{width:100%!important;}}.unstyle-auto-detected-links a[x-apple-data-detectors],.unstyle-auto-detected-links a{color:inherit!important;text-decoration:none!important;font-size:inherit!important;font-family:inherit!important;font-weight:inherit!important;line-height:inherit!important;}</style></head><body style="margin:0;padding:0;font-family:Arial,sans-serif;">${preheaderHtml}<center><!--[if mso]><table role="presentation" width="${EMAIL_MAX_WIDTH}" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td><![endif]--><table role="presentation" class="email-container" width="${EMAIL_MAX_WIDTH}" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto;">${wrappedBlocks}</table><!--[if mso]></td></tr></table><![endif]--></center></body></html>`
}

/**
 * Replaces personalization tokens with contact values. Contact fields arrive
 * via the public ingest API, so they are escaped before landing in HTML.
 * The unsubscribe URL is generated by us and must not be double-escaped.
 */
export function personalizeEmail(
  template: string,
  contact: { email: string; firstName: string | null; lastName: string | null },
  options: { html: boolean; unsubscribeUrl?: string }
) {
  const clean = (value: string) => (options.html ? escapeHtml(value) : value)
  let output = template
    .replaceAll("{{email}}", clean(contact.email))
    .replaceAll("{{firstName}}", clean(contact.firstName ?? ""))
    .replaceAll("{{lastName}}", clean(contact.lastName ?? ""))
  if (options.unsubscribeUrl !== undefined) {
    output = output.replaceAll(
      "{{unsubscribe_url}}",
      options.html ? escapeHtml(options.unsubscribeUrl) : options.unsubscribeUrl
    )
  }
  return output
}
