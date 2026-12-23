import { dropOldAnswers } from "@/server/account-emails/answers"
import { freeStuckLinks, queueDailyMailReads, wipeOldCodes } from "@/server/account-emails/mail"
import { dropOldTasks } from "@/server/account-emails/make"
import { queueEmailReads } from "@/server/account-emails/read"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { queueDueAppWarmUps } from "@/server/social/phone-apps/warm-up"

import { remindAppeals } from "./appeals"
import { queueBanLooks } from "./look"

/**
 * The Bans task's timed work, on the shell's ticker (`src/app/server-options.ts`):
 * every five minutes, a time for each warming Instagram or TikTok account's
 * daily visit (part 19); every ten, the bell for appeals 7 days old with no
 * answer (part 25), the weekly look at banned accounts (part 26) and the
 * Emails task's daily reads: each browser account's email (part 2) and each
 * mailbox (task 02, part 12), with its old codes and passwords wiped. Only
 * rows and jobs are written; the phones and the browser program do the rest.
 */

const WARM_UP_GAP_MS = 5 * 60_000
const CHECK_GAP_MS = 10 * 60_000

let lastWarmUpAt = 0
let lastCheckAt = 0

export async function banUpkeep(db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  if (now.getTime() - lastWarmUpAt >= WARM_UP_GAP_MS) {
    lastWarmUpAt = now.getTime()
    const warmUps = await queueDueAppWarmUps(db, now)
    if (warmUps) console.log(`Picked a time for ${warmUps} Instagram or TikTok warm-up visit(s)`)
  }
  if (now.getTime() - lastCheckAt >= CHECK_GAP_MS) {
    lastCheckAt = now.getTime()
    const reminded = await remindAppeals(db, now)
    if (reminded) console.log(`Reminded about ${reminded} appeal(s) with no answer`)
    const looks = await queueBanLooks(db, now)
    if (looks) console.log(`Asked for ${looks} weekly look(s) at banned accounts`)
    // The Emails task's daily read of which email each browser account uses (part 2).
    const reads = await queueEmailReads(db, now)
    if (reads) console.log(`Asked for ${reads} email read(s)`)
    // Each mailbox's daily read (Emails task 02, part 12), and what must not outlive its use.
    const mailReads = await queueDailyMailReads(db, now)
    if (mailReads) console.log(`Asked for ${mailReads} mailbox read(s)`)
    const droppedTasks = await dropOldTasks(db, now)
    if (droppedTasks) console.log(`Dropped ${droppedTasks} unfinished email task(s)`)
    await freeStuckLinks(db)
    await wipeOldCodes(db, now)
    await dropOldAnswers(db, now)
  }
}
