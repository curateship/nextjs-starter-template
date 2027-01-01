import * as React from "react"
import { Link } from "@tanstack/react-router"
import { ArrowRightLeftIcon, ScanSearchIcon, ShieldCheckIcon } from "lucide-react"

import { editedWhen } from "@/lib/content-app/edited-when"
import { PropertyFact, PropertyMenuRow } from "@/components/shared/property-rows"
import { RecordNotice } from "@/components/shared/record-status"
import { getRedditAccountsErrorMessage, moveRedditAccountToPhone, type RedditAccountRow } from "@/lib/api/social/reddit-accounts"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { IMPORTANCE_WORDS } from "@/lib/social/importance"
import { handleWords } from "@/lib/social/networks"

/**
 * Whether an account is important or a throwaway (part 22 of the phone farm),
 * and a throwaway's move from its browser profile to a phone (part 31), as
 * lines of its Details. Mark important, Check sign-in and Cancel move are in
 * the footer. Important is never undone (Tyler, 14 Oct 2026).
 */
export function KindRows({
  account,
  phones,
  onChanged,
}: {
  account: RedditAccountRow
  /** Phones free for its network, each with why it is not ready, if it is not. */
  phones: Array<{ id: string; name: string; note?: string }>
  onChanged: () => Promise<void>
}) {
  const [run, busy] = useAsyncAction(getRedditAccountsErrorMessage)
  const move = account.move

  // While the phone is being asked who is signed in, the row is read again
  // every few seconds, so the answer, and a finished move, show by themselves.
  const asking = move?.lastRead?.status === "queued" || move?.lastRead?.status === "running"
  React.useEffect(() => {
    if (!asking) return
    const timer = setInterval(() => void onChanged(), 3_000)
    return () => clearInterval(timer)
  }, [asking, onChanged])

  const name = account.handle ? handleWords(account.platform, account.handle) : "this account"
  const important = account.importance === "important"
  return (
    <>
      <PropertyFact
        icon={<ShieldCheckIcon />}
        label="Kind"
        value={IMPORTANCE_WORDS[account.importance]}
        tip={
          important
            ? "It runs on a phone only, and is kept apart from every throwaway: no shared voice, project or proxy, and no throwaway answers it or names it."
            : account.phone
              ? "Mark important, in the footer, keeps it apart from every throwaway from then on. It can't be undone."
              : "To make it important, move it to a phone first."
        }
      />
      {important || account.phone ? null : move ? (
        <>
          <PropertyFact
            icon={<ArrowRightLeftIcon />}
            label="Moving to"
            value={
              <Link to="/admin/anti-detect" search={{ section: "phones", open: move.phone.id }} className="hover:underline">
                {move.phone.name}
              </Link>
            }
            tip={`Open that phone's screen, sign in to the app as ${name} by hand, then click Check sign-in in the footer. Once the phone reads ${name} signed in, the account runs there, is marked important, and its browser profile is closed with its saved sign-in deleted. Until then it keeps running on its profile.`}
          />
          <PropertyFact icon={<ScanSearchIcon />} label="Last look" value={lastReadWords(move.lastRead, account.handle)} />
          {move.heldBack ? <RecordNotice>The move can&apos;t finish yet: {move.heldBack}</RecordNotice> : null}
        </>
      ) : account.profile ? (
        // One click picks and starts the move; Cancel move stops it until the phone reads it signed in.
        <PropertyMenuRow
          icon={<ArrowRightLeftIcon />}
          label="Move to a phone"
          value={phones.length ? "Pick a phone" : "No free phone"}
          tone="empty"
          busy={busy}
          selected=""
          empty="Every phone already holds an account of this network. Add a phone on Anti Detect's Phones."
          options={phones.map((phone) => ({ value: phone.id, label: phone.note ? `${phone.name} (${phone.note})` : phone.name }))}
          onPick={(phoneId) =>
            void run(async () => {
              await moveRedditAccountToPhone({ step: "start", accountId: account.id, phoneId })
              await onChanged()
            })
          }
          tip="Makes it important, one way only: once the phone reads it signed in, it can never go back onto a browser profile."
        />
      ) : null}
    </>
  )
}

function lastReadWords(read: NonNullable<RedditAccountRow["move"]>["lastRead"], handle: string): string {
  if (!read) return "Not asked yet"
  const when = editedWhen(read.at)
  if (read.status === "queued" || read.status === "running") return "Asking the phone now"
  if (read.status === "failed" || read.status === "cancelled") return `Did not work ${when}: ${read.error || "the rack gave no reason"}`
  if (!read.handle) return `Nobody signed in, ${when}`
  return read.handle.toLowerCase() === handle.toLowerCase() ? `Signed in, ${when}` : `u/${read.handle} signed in, not u/${handle}, ${when}`
}
