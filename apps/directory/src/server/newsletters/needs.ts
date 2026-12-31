import { and, desc, eq, inArray, isNull } from "drizzle-orm"

import { parseStoredBlocks } from "@/lib/broadcasts/blocks"
import { NEWSLETTER_AREA, PLACE_BLOCK_SETUP, placesIn, type PlaceKind } from "@/lib/newsletters/block-types"
import { unknownNames } from "@/lib/newsletters/check"
import { whoIsWriting } from "@/lib/newsletters/settings"
import { db, type CustomShellDb } from "@/server/db"
import { listWorkspaceTemplates } from "@/server/email/broadcasts"
import { placeChanges } from "@/server/newsletters/changes"
import { siteContext } from "@/server/newsletters/context"
import { picksWithoutBlock } from "@/server/newsletters/fill"
import { readPicks } from "@/server/newsletters/picks"
import { newsletterDrafts } from "@/server/newsletters/schema"
import { readNewsletterSettings } from "@/server/newsletters/settings"
import { PLACE_SOURCES } from "@/server/newsletters/sources"
import { customShellBroadcasts } from "@/server/schema"

/**
 * The Needs you tab (task newsletters/01, Part 9). Each line is worked out when it
 * is read, from the drafts as they are now, so none can go stale.
 */
export type NewsletterNeed = { id: string; title: string; line: string } & (
  | { kind: "draft" | "name" | "change"; draftId: string; blockId: string | null; writtenAt: Date }
  | { kind: "pick"; templateId: string; pickKind: PlaceKind; recordId: string }
  | { kind: "who" }
)

/** More drafts than this waiting at once would be a pile nobody reads. */
const DRAFTS_READ = 5

export async function newsletterNeeds(workspaceId: string, database: CustomShellDb = db): Promise<NewsletterNeed[]> {
  const context = await siteContext(workspaceId, database)
  const [drafts, settings, picks, templates] = await Promise.all([
    database
      .select({ id: customShellBroadcasts.id, subject: customShellBroadcasts.subject, blocks: customShellBroadcasts.blocks, writtenAt: newsletterDrafts.writtenAt })
      .from(customShellBroadcasts)
      .innerJoin(newsletterDrafts, eq(newsletterDrafts.broadcastId, customShellBroadcasts.id))
      .where(
        and(
          eq(customShellBroadcasts.workspaceId, workspaceId),
          eq(customShellBroadcasts.appArea, NEWSLETTER_AREA),
          inArray(customShellBroadcasts.status, ["draft"]),
          isNull(newsletterDrafts.skippedAt)
        )
      )
      .orderBy(desc(newsletterDrafts.writtenAt), desc(customShellBroadcasts.id))
      .limit(DRAFTS_READ),
    readNewsletterSettings(workspaceId, database),
    readPicks(workspaceId, database),
    listWorkspaceTemplates(workspaceId, database, NEWSLETTER_AREA),
  ])

  const perDraft = await Promise.all(
    drafts.map(async (draft): Promise<NewsletterNeed[]> => {
      const blocks = parseStoredBlocks(draft.blocks)
      const about = { draftId: draft.id, writtenAt: draft.writtenAt }
      const places = new Map(placesIn(blocks).map((each) => [each.place.key, each]))
      return [
        { id: `draft:${draft.id}`, kind: "draft", title: draft.subject, line: "Waiting for your review", blockId: null, ...about },
        ...(await placeChanges(blocks, context)).map(
          (change): NewsletterNeed => ({
            id: `change:${draft.id}:${change.key}`,
            kind: "change",
            title: places.get(change.key)?.place.name ?? "",
            line: `${change.what[0].toUpperCase()}${change.what.slice(1)}${change.gone ? " since the draft was written" : ""}`,
            blockId: places.get(change.key)?.blockId ?? null,
            ...about,
          })
        ),
        ...unknownNames(blocks).map(
          (name): NewsletterNeed => ({
            id: `name:${draft.id}:${name.blockId}:${name.key ?? ""}:${name.words}`,
            kind: "name",
            title: name.words,
            line: "The AI used this name, and it matches nothing on the site",
            blockId: name.blockId,
            ...about,
          })
        ),
      ]
    })
  )

  const main = templates.find((template) => template.isDefault)
  const lost = main ? picksWithoutBlock(picks, parseStoredBlocks(main.blocks)) : []
  const names = new Map(
    (
      await Promise.all(
        [...new Set(lost.map((pick) => pick.kind))].map((kind) => {
          const only = lost.filter((pick) => pick.kind === kind).map((pick) => pick.recordId)
          return PLACE_SOURCES[kind].find({ narrow: {}, window: null, limit: only.length, only }, context)
        })
      )
    )
      .flat()
      .map((place) => [place.key, place.name])
  )
  return [
    ...(whoIsWriting(settings) ? [] : [{ id: "who", kind: "who", title: "Add who is writing", line: "A newsletter can't be sent without a business name and a mailing address" } as const]),
    ...perDraft.flat(),
    // A record that was taken down since can't be shown by any block, so it is nothing to act on.
    ...lost.flatMap((pick): NewsletterNeed[] => {
      const name = names.get(`${pick.kind}:${pick.recordId}`)
      return name && main
        ? [
            {
              id: `pick:${pick.kind}:${pick.recordId}`,
              kind: "pick",
              title: name,
              line: `You put it in the next newsletter. ${main.name} has no ${PLACE_BLOCK_SETUP[pick.kind].label} block to show it in`,
              templateId: main.id,
              pickKind: pick.kind,
              recordId: pick.recordId,
            },
          ]
        : []
    }),
  ]
}
