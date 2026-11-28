import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { getCarouselErrorMessage } from "@/lib/api/video/carousels"
import { CAROUSEL_SLIDE_COUNT } from "@/lib/video/carousel-writing"
import { adminPost } from "@/server/guards"

/**
 * Make a carousel from what a project already has (Tyler, 27 Nov 2026: "Vault
 * idea → Make a carousel", "Hook → Make a carousel", "Found video →
 * carousel"): the AI writes a carousel from the words handed in, in the
 * project's look and with its caption footer, and it lands in the project's
 * Content as a draft. Its price is on the button (`price-before-you-press.md`)
 * and it goes on the AI meter as `carousel_draft`, as every carousel the AI
 * writes does.
 */
const makeFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      projectId: z.string().min(1).max(36),
      words: z.string().trim().min(1).max(20_000),
      /** A line the first slide says word for word, such as a hook. */
      cover: z.string().trim().max(500).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const userId = context.user.id
    // The project must be the caller's own; its carousel side is made if missing.
    const { ownedProject } = await import("@/server/social/projects")
    const { projectCarouselSide } = await import("@/server/video/carousels")
    const { writeCarouselDraft } = await import("@/server/video/carousel-writer")
    const project = await ownedProject(userId, data.projectId)
    await projectCarouselSide(userId, { id: project.id, name: project.name })
    const text = data.cover
      ? `The first slide says exactly this line, word for word: ${JSON.stringify(data.cover)}\n\n${data.words}`
      : data.words
    const made = await writeCarouselDraft({
      userId,
      carouselProjectId: project.id,
      source: { kind: "notes", text: text.slice(0, 20_000) },
      slideCount: CAROUSEL_SLIDE_COUNT.start,
      format: "4:5",
    })
    return { carouselId: made.id, projectId: project.id }
  })

export function makeCarouselFromWords(input: { projectId: string; words: string; cover?: string }) {
  return makeFn({ data: input })
}

export const getMakeCarouselErrorMessage = getCarouselErrorMessage
