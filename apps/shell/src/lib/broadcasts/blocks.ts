import type { ComponentType } from "react"
import { z } from "zod"

export const BROADCAST_BLOCK_KINDS = [
  "header",
  "richText",
  "button",
  "divider",
  "spacer",
  "footer",
] as const

export type BroadcastBlockKind = (typeof BROADCAST_BLOCK_KINDS)[number]

const hexColorSchema = z
  .string()
  .regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "Use a hex color like #ffffff")

const alignmentSchema = z.enum(["left", "center", "right"])

const headerContentSchema = z.object({
  logoUrl: z.string().trim().max(2000).default(""),
  logoWidth: z.number().int().min(16).max(600).default(120),
  logoHeight: z.number().int().min(8).max(600).nullable().default(null),
  /** Off, a header with a logo shows only the logo. With no logo the name always shows. */
  showName: z.boolean().default(true),
  alignment: alignmentSchema.default("center"),
  backgroundColor: hexColorSchema.default("#ffffff"),
  paddingTop: z.number().int().min(0).max(120).default(20),
  paddingBottom: z.number().int().min(0).max(120).default(20),
})

const richTextContentSchema = z.object({
  htmlContent: z.string().max(200_000).default(""),
  backgroundColor: hexColorSchema.default("#ffffff"),
  padding: z.number().int().min(0).max(120).default(20),
})

/**
 * The token an action button falls back to when it has no address of its own.
 *
 * The app's own emails all exist to get somebody to one link — verify this,
 * reset that — and that link is built fresh every time with a one-use token in
 * it. So the button in those emails cannot hold an address; it holds this, and
 * the send fills it in. Leaving `url` blank on a newsletter means the same
 * thing, and there the token has nothing to fill it, so the button is dropped
 * rather than sent pointing at nonsense.
 */
export const ACTION_URL_TOKEN = "{{action_url}}"

/** The only schemes a link in an email may use. Matches the rich-text editor. */
const SAFE_LINK_SCHEMES = ["http:", "https:", "mailto:"]

/**
 * An address that is safe to put in an href, or empty if it is not one.
 *
 * `javascript:` is the one that matters. Escaping the address stops it breaking
 * out of the attribute but does nothing about the scheme, and the editor draws
 * every block by handing this HTML straight to the browser — so a saved
 * `javascript:` button would be a live link in the next admin's preview, not
 * just in somebody's inbox. Rich-text links have been held to these three
 * schemes all along; this holds buttons to the same three.
 */
export function safeLinkUrl(url: string): string {
  const trimmed = url.trim()
  if (!trimmed) return ""
  try {
    // A relative address has no scheme to be wrong about, but an email is read
    // outside the app and has nothing to resolve one against, so the base only
    // exists to let the parser work — a link that needs it is not usable.
    const parsed = new URL(trimmed)
    return SAFE_LINK_SCHEMES.includes(parsed.protocol) ? trimmed : ""
  } catch {
    return ""
  }
}

const buttonContentSchema = z.object({
  label: z.string().trim().max(120).default("Open"),
  /** Blank means "the link the app makes" — see ACTION_URL_TOKEN. */
  url: z.string().trim().max(2000).default(""),
  /** The button's own colour. */
  backgroundColor: hexColorSchema.default("#18181b"),
  textColor: hexColorSchema.default("#fafafa"),
  /**
   * The strip the button sits on, edge to edge, like a text block's
   * background. White, as every email's page already was behind a button.
   */
  blockBackgroundColor: hexColorSchema.default("#ffffff"),
  alignment: alignmentSchema.default("left"),
  borderRadius: z.number().int().min(0).max(40).default(8),
  padding: z.number().int().min(0).max(120).default(20),
})

const dividerContentSchema = z.object({
  color: hexColorSchema.default("#e5e7eb"),
  thickness: z.number().int().min(1).max(16).default(1),
  width: z.number().int().min(10).max(100).default(100),
  spacing: z.number().int().min(0).max(120).default(20),
})

/**
 * Empty space of a set height, painted in its own colour (Tyler, 14 Dec 2026:
 * "Add a new "Spacer" block for the email block"). A divider with no line
 * would do the same job less honestly, and could not take a colour to match
 * the blocks either side of it.
 */
const spacerContentSchema = z.object({
  height: z.number().int().min(4).max(200).default(24),
  backgroundColor: hexColorSchema.default("#ffffff"),
})

const footerContentSchema = z.object({
  companyName: z.string().max(255).default(""),
  companyAddress: z.string().max(500).default(""),
  alignment: alignmentSchema.default("center"),
  showUnsubscribe: z.boolean().default(true),
})

/**
 * What an app's own block may hold: anything that survives being written to
 * the database as JSON and read back. Spelled out rather than `unknown`
 * because that is what it is, as a front page row's settings are.
 */
export type AppEmailBlockValue =
  | string
  | number
  | boolean
  | null
  | AppEmailBlockValue[]
  | { [key: string]: AppEmailBlockValue }

export type AppEmailBlockContent = { [key: string]: AppEmailBlockValue }

/** The same room one Rich text block has. */
const MAX_APP_BLOCK_CONTENT_LENGTH = 200_000

/**
 * The shell checks the shape alone: an object, not too big. What is inside is
 * checked by the app's own `clean` on the way into the database
 * (`src/server/app-options.ts`).
 */
const appBlockContentSchema = z.custom<AppEmailBlockContent>(
  (value) =>
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    JSON.stringify(value).length <= MAX_APP_BLOCK_CONTENT_LENGTH,
  "This block is too big to save."
)

/** What an app may call one of its blocks. It is stored, so it is kept plain. */
export const APP_EMAIL_BLOCK_KEY_PATTERN = /^[a-z0-9][a-z0-9-]*$/

const blockIdSchema = z.string().min(1).max(100)

export const broadcastBlockSchema = z.discriminatedUnion("kind", [
  z.object({
    id: blockIdSchema,
    kind: z.literal("header"),
    content: headerContentSchema,
  }),
  z.object({
    id: blockIdSchema,
    kind: z.literal("richText"),
    content: richTextContentSchema,
  }),
  z.object({
    id: blockIdSchema,
    kind: z.literal("button"),
    content: buttonContentSchema,
  }),
  z.object({
    id: blockIdSchema,
    kind: z.literal("divider"),
    content: dividerContentSchema,
  }),
  z.object({
    id: blockIdSchema,
    kind: z.literal("spacer"),
    content: spacerContentSchema,
  }),
  z.object({
    id: blockIdSchema,
    kind: z.literal("footer"),
    content: footerContentSchema,
  }),
  // Every block an app adds is stored as this one kind with the app's own key
  // beside it, as a front page row is. So the shell's list stays closed, and a
  // block whose app has stopped offering it is still kept, only left out of
  // the email.
  z.object({
    id: blockIdSchema,
    kind: z.literal("app"),
    appKind: z.string().max(64).regex(APP_EMAIL_BLOCK_KEY_PATTERN),
    content: appBlockContentSchema,
  }),
])

export const broadcastBlocksSchema = z
  .array(broadcastBlockSchema)
  .max(40, "A broadcast can hold at most 40 blocks")

export type BroadcastBlock = z.infer<typeof broadcastBlockSchema>

/** A block the app added, from `email.blockKinds` in `src/app/options.ts`. */
export type AppEmailBlock = Extract<BroadcastBlock, { kind: "app" }>

/**
 * One of an app's blocks as an editor's add list offers it. The editor's owner
 * hands these over, because only it knows which ones suit this email. One kind
 * can be offered more than once, each time set up differently.
 */
export type AppEmailBlockEntry = {
  /** Unique in the list, and never the name of one of the shell's six. */
  key: string
  label: string
  icon: ComponentType<{ className?: string }>
  /** The heading it is listed under, such as "From the site". */
  group: string
  appKind: string
  /** How the block starts out. */
  content: AppEmailBlockContent
}

/** What an add list hands back: one of the shell's six kinds, or an app's entry. */
export type EmailBlockPick = BroadcastBlockKind | AppEmailBlockEntry

/**
 * The buttons a newsletter cannot be sent with: no address, or one that is not
 * http, https or mailto. The send refuses these (`BUTTON_WITHOUT_LINK`) and
 * Review and send names them before anyone presses Send, so both read this one
 * list and can never disagree.
 */
export function buttonsWithoutLink(blocks: BroadcastBlock[]) {
  return blocks.filter(
    (block): block is Extract<BroadcastBlock, { kind: "button" }> =>
      block.kind === "button" && !safeLinkUrl(block.content.url)
  )
}

export const BROADCAST_BLOCK_META: Record<
  BroadcastBlockKind,
  { name: string; description: string }
> = {
  header: { name: "Header", description: "Logo banner" },
  richText: { name: "Rich text", description: "Formatted text content" },
  button: { name: "Button", description: "A button to click" },
  divider: { name: "Divider", description: "Horizontal separator" },
  spacer: { name: "Spacer", description: "Empty space" },
  footer: { name: "Footer", description: "Company info and unsubscribe" },
}

/**
 * How each kind of block is set up before anyone touches it.
 *
 * Empty to begin with, which means "use the built-in settings". Editing a block
 * in the left panel — one that is not in any email yet — writes its kind in
 * here, and from then on every new block of that kind starts that way. Saved per
 * workspace, so one person's company footer is not everyone's.
 *
 * A kind missing from here is not an error; it is the common case.
 */
export type BroadcastBlockDefaults = {
  [K in BroadcastBlockKind]?: Extract<BroadcastBlock, { kind: K }>["content"]
}

/**
 * Keeps only the saved defaults that still make sense.
 *
 * These are read back out of a settings blob that was written by an older
 * version of this app, so a colour that is no longer a colour or a field that
 * has since been removed has to fall away quietly rather than break the editor.
 * The block schema is the judge, and the block it judges carries a throwaway id
 * because ids belong to blocks, not to defaults.
 */
export function cleanBroadcastBlockDefaults(
  value: unknown
): BroadcastBlockDefaults {
  if (!value || typeof value !== "object") return {}

  const source = value as Record<string, unknown>
  // Filled through a loose record and typed once at the end. Writing straight
  // into the typed shape asks TypeScript to satisfy every kind's content at
  // once, because the loop variable is all four kinds; the schema below has
  // already tied each key to the right one.
  const defaults: Record<string, unknown> = {}
  for (const kind of BROADCAST_BLOCK_KINDS) {
    if (!(kind in source)) continue
    const parsed = broadcastBlockSchema.safeParse({
      id: "default",
      kind,
      content: source[kind],
    })
    if (parsed.success) defaults[kind] = parsed.data.content
  }

  return defaults as BroadcastBlockDefaults
}

export function createBroadcastBlock(
  kind: BroadcastBlockKind,
  defaults: BroadcastBlockDefaults = {}
): BroadcastBlock {
  const id = `${kind}-${crypto.randomUUID()}`
  // The saved default is validated on the way in and again here, so a block is
  // never built out of settings the schema would reject. Anything unsaved or
  // unusable falls through to the built-in setup.
  const saved = broadcastBlockSchema.safeParse({
    id,
    kind,
    content: defaults[kind],
  })
  if (saved.success) return saved.data

  switch (kind) {
    case "header":
      return { id, kind, content: headerContentSchema.parse({}) }
    case "richText":
      return { id, kind, content: richTextContentSchema.parse({}) }
    case "button":
      return { id, kind, content: buttonContentSchema.parse({}) }
    case "divider":
      return { id, kind, content: dividerContentSchema.parse({}) }
    case "spacer":
      return { id, kind, content: spacerContentSchema.parse({}) }
    case "footer":
      return { id, kind, content: footerContentSchema.parse({}) }
  }
}

/** The block an add list's pick stands for, with an id of its own. */
export function createPickedBlock(
  pick: EmailBlockPick,
  defaults: BroadcastBlockDefaults = {}
): BroadcastBlock {
  if (typeof pick === "string") return createBroadcastBlock(pick, defaults)
  return {
    id: `${pick.appKind}-${crypto.randomUUID()}`,
    kind: "app",
    appKind: pick.appKind,
    content: structuredClone(pick.content),
  }
}

/**
 * Puts a block picked from a Rich text block's "/" list where the "/" was
 * typed. The words above it (`before`) stay in the block, and the words below
 * (`after`) get a Rich text block of their own, coloured and spaced as the
 * first. With nothing above, the picked block takes the block's place, and
 * Rich text picked there leaves the block as it is.
 */
export function placeBlockInRichText(
  blocks: BroadcastBlock[],
  blockId: string,
  pick: EmailBlockPick,
  parts: { before: string; after: string },
  defaults: BroadcastBlockDefaults = {}
): BroadcastBlock[] {
  const index = blocks.findIndex((block) => block.id === blockId)
  const source = blocks[index]
  if (!source || source.kind !== "richText") return blocks
  const withWords = (id: string, htmlContent: string): BroadcastBlock => ({
    ...source,
    id,
    content: { ...source.content, htmlContent },
  })
  const above = parts.before ? [withWords(source.id, parts.before)] : []
  const below = parts.after ? [withWords(`richText-${crypto.randomUUID()}`, parts.after)] : []
  const picked =
    pick === "richText" && !parts.before
      ? withWords(source.id, "")
      : createPickedBlock(pick, defaults)
  return [...blocks.slice(0, index), ...above, picked, ...below, ...blocks.slice(index + 1)]
}

/** Blocks a fresh broadcast starts with when no default template exists. */
export function createStarterBlocks(): BroadcastBlock[] {
  return [
    createBroadcastBlock("header"),
    createBroadcastBlock("richText"),
    createBroadcastBlock("footer"),
  ]
}

/**
 * Parses stored blocks, dropping anything that no longer validates. An app's
 * block is kept whether or not the app still offers its kind.
 */
export function parseStoredBlocks(value: unknown): BroadcastBlock[] {
  if (!Array.isArray(value)) return []
  const blocks: BroadcastBlock[] = []
  for (const entry of value) {
    const parsed = broadcastBlockSchema.safeParse(entry)
    if (parsed.success) blocks.push(parsed.data)
  }
  return blocks
}

export const broadcastAudienceFilterSchema = z.union([
  z.object({ kind: z.literal("all") }),
  z.object({
    kind: z.literal("tags"),
    tags: z.array(z.string().trim().min(1).max(100)).min(1).max(25),
  }),
  z.object({
    kind: z.literal("segment"),
    segmentId: z.string().trim().min(1).max(36),
  }),
])

export type BroadcastAudienceFilter = z.infer<
  typeof broadcastAudienceFilterSchema
>

/**
 * Reads the stored audience, falling back to "everyone" when it cannot.
 *
 * That fallback is only safe because it is about the *shape* of the setting. A
 * segment that has since been deleted parses perfectly well here — it is the
 * send path that looks the segment up and refuses, so "we could not read who
 * this was for" never turns into "send it to everybody".
 */
export function parseAudienceFilter(value: unknown): BroadcastAudienceFilter {
  const parsed = broadcastAudienceFilterSchema.safeParse(value)
  return parsed.success ? parsed.data : { kind: "all" }
}

/**
 * Who an email is going to, in one line.
 *
 * A segment is only a stored id, so the names have to come from whoever already
 * loaded them. An id that is not among them is a segment somebody deleted, and
 * saying so is the point — every screen that shows this passes the real list.
 */
export function describeAudienceFilter(
  filter: BroadcastAudienceFilter,
  segmentNames: Record<string, string> = {}
) {
  switch (filter.kind) {
    case "all":
      return "All subscribed contacts"
    case "tags":
      return `Tagged: ${filter.tags.join(", ")}`
    case "segment": {
      const name = segmentNames[filter.segmentId]
      return name ? `Segment: ${name}` : "A segment that has since been deleted"
    }
  }
}
