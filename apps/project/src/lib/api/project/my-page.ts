import { createServerFn } from "@tanstack/react-start"

import { adminPageCoverSchema, adminPageLockSchema, myPageSchema } from "@/lib/project/rules"
import { userPost } from "@/server/guards"
import { setMyPage, setMyPageCover, setMyPageLock } from "@/server/project/my-page"

const setMyPageFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(myPageSchema)
  .handler(async ({ data, context }) => setMyPage(context.user.id, data.notes))

const setMyPageCoverFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(adminPageCoverSchema)
  .handler(async ({ data, context }) => setMyPageCover(context.user.id, data))

const setMyPageLockFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(adminPageLockSchema)
  .handler(async ({ data, context }) => setMyPageLock(context.user.id, data.locked))

/** An employee's own page at the left of My dashboard. */
export function saveMyPage(notes: unknown) {
  return setMyPageFn({ data: { notes } })
}
export function saveMyPageCover(cover: { coverUrl: string; coverImages: string[] }) {
  return setMyPageCoverFn({ data: cover })
}
export function saveMyPageLock(locked: boolean) {
  return setMyPageLockFn({ data: { locked } })
}
