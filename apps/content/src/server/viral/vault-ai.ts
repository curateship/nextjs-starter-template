import { and, eq } from "drizzle-orm"

import { vaultNotesText, type VaultItem } from "@/lib/viral/vault"
import { viralSays } from "@/lib/viral/viral"
import { SEGMENT_ROLES, type SegmentRole } from "@/lib/viral/viral-breakdown"
import { roundedCents, writerDollars, type Writer, type WriterPrice } from "@/lib/viral/writers"
import { now } from "@/server/auth/security"
import { db } from "@/server/db"
import { ANSWER_ONLY, cleanTopic, scriptSchema } from "@/server/viral/ai-analysis"
import { requireViralProjectBudget, viralProjectSpendMetadata } from "@/server/viral/project-spend"
import { requireOwnedViralProject } from "@/server/viral/projects"
import { viralVaultItems, type ViralProjectRow } from "@/server/viral/schema"
import { requireOwnedItem, serializeVaultRow } from "@/server/viral/vault"
import { askWriter } from "@/server/viral/writer"
import { writerForPrices } from "@/server/viral/writer-choice"

/**
 * The AI writing for vault ideas that have no video (`workspace/docs/vault.md`,
 * more-features task parts 2 and 3).
 *
 * **Your own idea** ("Script on a button"). Write a script writes one script
 * for the project's topic from the idea's title and notes, on the meter as
 * `viral_own_idea_script`.
 *
 * It carries the project's id, so the project's spend limit counts it, and it
 * refuses a sample and a project with no topic before the AI is asked.
 * Saving an X, Reddit or LinkedIn post went when Research read Instagram
 * alone (`workspace/docs/ig-research.md`); ideas saved that way stay.
 */

export const OWN_IDEA_SCRIPT_FEATURE = "viral_own_idea_script"

/** One script reads about 1,000 tokens and writes about 600, at the writer's price. */
export function ownIdeaScriptPrice(writer: Writer): WriterPrice {
  return { cents: roundedCents(writerDollars(writer, 1_000, 600)), writer: writer.label }
}

const NO_TOPIC = "Give the project a topic first, in its ⋮ under Your topic, so the script is written for it."

/** The parts a script with no original to copy may use, and the rule that it opens on the hook. */
function partsRule() {
  return `Pick the parts the video needs, in order, each role one of: ${SEGMENT_ROLES.join(", ")}. The first part must be the hook. Keep the whole video under 60 seconds.`
}

/** A script with no hook is refused, so every script the AI writes for an idea opens on one. */
function requireHook(script: { role: SegmentRole }[], again: string) {
  if (!script.some((part) => part.role === "hook")) {
    throw viralSays(`The script came back without a hook, and every script needs one. ${again}`)
  }
}

// -------------------------------------------------------------- Own ideas --

function ownScriptPrompt(idea: { title: string; notes: string }, topic: string) {
  return `Write a script for a short video on somebody's subject, from an idea they wrote down.

Their subject, in their words: """${topic}"""
Their idea: """${idea.title}"""
Their notes: """${idea.notes.slice(0, 4_000) || "(none)"}"""

${ANSWER_ONLY}
{ "script": [{ "role": "hook", "seconds": 3, "words": "what is said and shown" }] }
${partsRule()}`
}

async function ownIdeaProject(ownerId: string, item: { projectId: string }): Promise<ViralProjectRow> {
  const project = await requireOwnedViralProject(ownerId, item.projectId)
  if (project.isSample) throw viralSays("This is a sample project, so nothing is written for it. Pick one of your own projects.")
  return project
}

/**
 * Write a script on your own idea. One script for the project's topic, every
 * part labelled, kept as the idea's analysis with the other three pieces
 * left empty. Pressing it again writes a new one and drops any edit of the
 * old.
 */
export async function writeOwnIdeaScript(ownerId: string, itemId: string): Promise<VaultItem> {
  const item = await requireOwnedItem(ownerId, itemId)
  if (item.kind !== "own") throw viralSays("Write a script is for ideas you typed yourself. A saved video or post has its script already.")
  const project = await ownIdeaProject(ownerId, item)
  const topic = cleanTopic(project.topic)
  if (!topic) throw viralSays(NO_TOPIC)
  await requireViralProjectBudget(ownerId, project.id, project.spendLimitCents, ownIdeaScriptPrice(await writerForPrices()).cents)

  const answer = await askWriter({
    userId: ownerId,
    feature: OWN_IDEA_SCRIPT_FEATURE,
    metadata: { vaultItemId: item.id, ...viralProjectSpendMetadata(project.id) },
    prompt: ownScriptPrompt({ title: item.title, notes: vaultNotesText(item) }, topic),
    schema: scriptSchema,
    label: "The script",
  })
  requireHook(answer.script, "Press Write a script again.")
  const [row] = await db
    .update(viralVaultItems)
    .set({
      analysisTopic: topic,
      analysis: {
        whyItWorks: { hook: "", parts: [], whySpread: "" },
        script: answer.script.map((part) => ({ ...part, seconds: Math.round(part.seconds) })),
        ideas: [],
        title: { title: "", caption: "", hashtags: [] },
      },
      editedScript: null,
      updatedAt: now(),
    })
    .where(and(eq(viralVaultItems.id, item.id), eq(viralVaultItems.ownerId, ownerId)))
    .returning()
  // Deleted while the AI was writing: the script has nothing to sit on.
  if (!row) throw viralSays("That idea is no longer in the vault.")
  return serializeVaultRow(row)
}
