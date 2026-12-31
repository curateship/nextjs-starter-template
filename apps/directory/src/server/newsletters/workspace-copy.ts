import type { BroadcastBlock } from "@/lib/broadcasts/blocks"
import { asContent, isPlaceBlock, NEWSLETTER_AREA, PLACE_BLOCK_SETUP, readPlacesContent, type Narrowing, type PlaceBlock } from "@/lib/newsletters/block-types"
import type { NarrowOptions } from "@/lib/newsletters/narrow-options"
import { parseStoredBlocks } from "@/lib/broadcasts/blocks"
import type { CustomShellDb } from "@/server/db"
import { listWorkspaceTemplates, setDefaultWorkspaceTemplate } from "@/server/email/broadcasts"
import { siteContext } from "@/server/newsletters/context"
import { readNarrowOptions } from "@/server/newsletters/narrow-options"
import { readNewsletterSettings, saveNewsletterSettings } from "@/server/newsletters/settings"
import { createNewsletterTemplate } from "@/server/newsletters/templates"

/**
 * "Copy newsletter templates and AI settings" while a site is copied (task
 * newsletters/01, Part 26). Its subscribers, drafts, sent newsletters and what
 * the AI cost are the first site's and stay there. So do its business name,
 * mailing address and sign-up boxes, which are not AI settings.
 */
export async function copyNewsletterSetup(sourceId: string, newId: string, database: CustomShellDb): Promise<void> {
  const { model, prompts, banned, cap, neverRepeat } = await readNewsletterSettings(sourceId, database)
  await saveNewsletterSettings(newId, { model, prompts, banned, cap, neverRepeat }, database)

  const templates = await listWorkspaceTemplates(sourceId, database, NEWSLETTER_AREA)
  if (!templates.length) return
  const [from, to] = await Promise.all([sourceId, newId].map(async (id) => readNarrowOptions(await siteContext(id, database))))
  for (const template of templates) {
    const blocks = parseStoredBlocks(template.blocks).map((block) => narrowedOnCopy(block, from, to))
    const { id } = await createNewsletterTemplate(newId, { name: template.name, blocks }, database)
    if (template.isDefault) await setDefaultWorkspaceTemplate(newId, id, true, database)
  }
}

/** A block limited to a category is limited to the copy's own one of that name, or to none when it didn't come across. */
function narrowedOnCopy(block: BroadcastBlock, from: NarrowOptions, to: NarrowOptions): BroadcastBlock {
  if (block.kind !== "app" || !isPlaceBlock(block.appKind)) return block
  const kind: PlaceBlock = block.appKind
  const content = readPlacesContent(kind, block.content)
  const narrow: Narrowing = {}
  const narrowNames: Narrowing = {}
  for (const key of PLACE_BLOCK_SETUP[kind].narrow) {
    const name = from[kind][key]?.find((option) => option.id === content.narrow[key])?.name
    const same = name && to[kind][key]?.find((option) => option.name === name)
    if (!same) continue
    narrow[key] = same.id
    narrowNames[key] = same.name
  }
  return { ...block, content: asContent({ ...content, narrow, narrowNames }) }
}
