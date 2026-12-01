import { createSampleResearch } from "@/server/content-app/ig-research/sample"
import { uuid } from "@/server/auth/security"
import { db } from "@/server/db"
import { createSampleHome, getViralProjectItem } from "@/server/viral/projects"
import { viralProjectKeywords, viralProjects } from "@/server/viral/schema"
import type { ViralProjectItem } from "@/lib/viral/viral"

/**
 * Tests' Research projects. A research project is made in IG Research
 * (`content-app/ig-research/projects.ts`) with its keywords typed as one box;
 * tests that only need a project to hang a Vault idea, an analysis or a
 * format on make one here, as research projects of their own with the
 * description, topic and keywords they name.
 */
export async function createViralProject(
  ownerId: string,
  input: { name: string; description?: string; topic?: string; keywords?: string[] } & Record<string, unknown>
): Promise<ViralProjectItem> {
  const id = uuid()
  const at = new Date()
  await db.insert(viralProjects).values({
    id,
    ownerId,
    kind: "research",
    name: input.name,
    description: input.description ?? "",
    topic: input.topic ?? "",
    socials: ["instagram"],
    createdAt: at,
    updatedAt: at,
  })
  const keywords = input.keywords ?? []
  if (keywords.length) {
    await db.insert(viralProjectKeywords).values(keywords.map((keyword, position) => ({ id: uuid(), projectId: id, keyword, position, createdAt: at })))
  }
  return getViralProjectItem(ownerId, id)
}

/** The sample research project, with its made-up finds and one broken-down reel. */
export async function createSampleViralProject(ownerId: string): Promise<ViralProjectItem> {
  return getViralProjectItem(ownerId, await createSampleResearch(ownerId, null))
}

/** The sample Content project's own row, which brings the sample saved format, and IG Research's sample. */
export async function ensureSampleViralProject(ownerId: string): Promise<boolean> {
  await createSampleHome(ownerId)
  await createSampleResearch(ownerId, null)
  return true
}
