import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { POST_VIEW_SPANS, type PostViews, type PostViewSpan, VIEWED_RECORDS, type ViewedRecord } from "@/lib/posts/post-views"
import { readRecordViews } from "@/server/directory/record-views"
import { adminGet } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

const viewsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ kind: z.enum(VIEWED_RECORDS), id: z.string().min(1).max(36), days: z.literal([...POST_VIEW_SPANS]) }))
  .handler(async ({ data, context }): Promise<PostViews> =>
    readRecordViews(await workspaceIdForRequest(context.user.id), data.kind, data.id, data.days)
  )

/** The Views card of any record that has a page: how often it was opened, by day. */
export function loadRecordViews(kind: ViewedRecord, id: string, days: PostViewSpan) {
  return viewsFn({ data: { kind, id, days } })
}
