import * as React from "react"
import { Link } from "@tanstack/react-router"
import { AlertTriangleIcon, Loader2Icon, RefreshCwIcon, ShieldCheckIcon, XIcon } from "lucide-react"

import { ActionRow } from "@/components/crm/crm-record-menu"
import { PickGroup, PickMenuRow, RowButton } from "@/components/shared/notes/pick-rows"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import {
  getRedditAccountsErrorMessage,
  markRedditAccountImportant,
  moveRedditAccountToPhone,
  type RedditAccountRow,
} from "@/lib/api/social/reddit-accounts"
import { handleWords } from "@/lib/social/networks"
import { formatTimeAgo } from "@/lib/format/format-time"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * Whether an account is important or a throwaway (part 22 of the phone
 * farm), and the one-way ways to make a throwaway important: marking one
 * that already runs on a phone, or moving one from its browser profile to a
 * phone (part 31). Important is never undone (Tyler, 14 Oct 2026).
 */
export function ImportanceCard({
  account,
  phones,
  onChanged,
}: {
  account: RedditAccountRow
  /** Phones free for a Reddit account, each with why it is not ready, if it is not. */
  phones: Array<{ id: string; name: string; note?: string }>
  onChanged: () => Promise<void>
}) {
  const name = account.handle ? handleWords(account.platform, account.handle) : "this account"
  // The same name at the start of a sentence.
  const sentenceName = account.handle ? name : "This account"
  const [confirming, setConfirming] = React.useState(false)
  const [busy, setBusy] = React.useState<null | "mark" | "start" | "check" | "cancel">(null)

  // While the phone is being asked who is signed in, the row is read again
  // every few seconds, so the answer, and a finished move, show by themselves.
  const asking = account.move?.lastRead?.status === "queued" || account.move?.lastRead?.status === "running"
  React.useEffect(() => {
    if (!asking) return
    const timer = setInterval(() => void onChanged(), 3_000)
    return () => clearInterval(timer)
  }, [asking, onChanged])

  async function run(step: NonNullable<typeof busy>, work: () => Promise<void>) {
    setBusy(step)
    try {
      await work()
      await onChanged()
    } catch (error) {
      showErrorToast(getRedditAccountsErrorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  // Grey grouped rows, as the ⋮'s General tab is: the ⋮ holds no white cards (Tyler, 1 Dec 2026: "wrong ui").
  const kindRow = (kind: string) => <RowButton label="Kind" value={kind} disabled open={false} />

  if (account.importance === "important") {
    return (
      <PickGroup
        title="Important or throwaway"
        after={
          <Note>
            {sentenceName} is important. It runs on a phone only, and Content keeps it apart from every throwaway: no
            shared voice, project or proxy, and no throwaway answers it or names it.
          </Note>
        }
      >
        {kindRow("Important")}
      </PickGroup>
    )
  }

  const move = account.move
  return (
    <>
      {account.phone ? (
        <>
          <PickGroup
            title="Important or throwaway"
            after={
              <Note>
                {sentenceName} runs on a phone as a throwaway. Marking it important keeps it apart from every throwaway
                from then on. It cannot be undone.
              </Note>
            }
          >
            {kindRow("Throwaway")}
          </PickGroup>
          <div className="grid">
            <ActionRow icon={<ShieldCheckIcon className="size-4" />} disabled={busy !== null} onClick={() => setConfirming(true)}>
              Mark important
            </ActionRow>
          </div>
        </>
      ) : move ? (
        <>
          <PickGroup
            title="Important or throwaway"
            after={
              <div className="grid gap-1.5">
                <Note>
                  Open the screen of{" "}
                  <Link to="/admin/anti-detect" search={{ section: "phones", open: move.phone.id }} className="font-medium text-foreground hover:underline">
                    {move.phone.name}
                  </Link>
                  , sign in to Reddit as {name} by hand, then press Check sign-in.
                </Note>
                <Note>{lastReadWords(move.lastRead, account.handle)}</Note>
                {move.heldBack ? (
                  <p className="flex items-start gap-1.5 px-0.5 text-xs text-amber-600 dark:text-amber-400">
                    <AlertTriangleIcon className="mt-px size-3.5 shrink-0" aria-hidden />
                    <span>The move cannot finish yet: {move.heldBack}</span>
                  </p>
                ) : null}
                <Note>
                  Once the phone reads {name} signed in, it runs on the phone, is marked important, and its browser
                  profile is closed with its saved sign-in deleted. Until then it keeps running on its profile.
                </Note>
              </div>
            }
          >
            {kindRow("Throwaway")}
            <RowButton label="Moving to" value={move.phone.name} disabled open={false} />
          </PickGroup>
          <div className="grid">
            <ActionRow
              icon={busy === "check" ? <Loader2Icon className="size-4 animate-spin" /> : <RefreshCwIcon className="size-4" />}
              disabled={busy !== null}
              onClick={() => void run("check", () => moveRedditAccountToPhone({ step: "check", accountId: account.id }))}
            >
              Check sign-in
            </ActionRow>
            <ActionRow
              icon={busy === "cancel" ? <Loader2Icon className="size-4 animate-spin" /> : <XIcon className="size-4" />}
              disabled={busy !== null}
              onClick={() => void run("cancel", () => moveRedditAccountToPhone({ step: "cancel", accountId: account.id }))}
            >
              Cancel move
            </ActionRow>
          </div>
        </>
      ) : account.profile ? (
        <PickGroup
          title="Important or throwaway"
          after={
            <Note>
              {sentenceName} runs on a browser profile. Picking a phone starts moving it there to make it important, one
              way only: once the phone reads it signed in, it can never go back onto a browser profile.
            </Note>
          }
        >
          {kindRow("Throwaway")}
          {/* One press picks and starts the move (the design's "One press picks"); Cancel move stops it until the phone reads it signed in. */}
          <PickMenuRow
            label="Move to a phone"
            value={busy === "start" ? "Starting…" : phones.length ? "Pick a phone" : "No free phone"}
            empty
            disabled={busy !== null || !phones.length}
            selected=""
            options={phones.map((phone) => ({ value: phone.id, label: phone.note ? `${phone.name} (${phone.note})` : phone.name }))}
            onPick={(phoneId) => void run("start", () => moveRedditAccountToPhone({ step: "start", accountId: account.id, phoneId }))}
          />
        </PickGroup>
      ) : (
        <PickGroup
          title="Important or throwaway"
          after={<Note>{sentenceName} runs on nothing yet. Pick a phone or a browser profile under General → Runs on.</Note>}
        >
          {kindRow("Throwaway")}
        </PickGroup>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Mark ${name} important?`}
        description="From now on it runs on a phone only, and Content refuses anything that links it to a throwaway: a shared voice, project or proxy, a throwaway answering it or naming it, or both commenting under one post. Its phone needs a wipe before a throwaway can use it. This cannot be undone."
        confirmLabel="Mark important"
        destructive={false}
        loading={busy === "mark"}
        onConfirm={() =>
          void run(
            "mark",
            () => markRedditAccountImportant(account.id)
          ).then(() => setConfirming(false))
        }
      />
    </>
  )
}

/** A muted line under a group's list, as the design puts the notes a field needs. */
function Note({ children }: { children: React.ReactNode }) {
  return <p className="px-0.5 text-xs text-muted-foreground">{children}</p>
}

function lastReadWords(
  read: NonNullable<RedditAccountRow["move"]>["lastRead"],
  handle: string
): string {
  if (!read) return "The phone has not been asked yet."
  const when = formatTimeAgo(read.at).toLowerCase()
  if (read.status === "queued" || read.status === "running") return "Asking the phone who is signed in now."
  if (read.status === "failed" || read.status === "cancelled") {
    return `The last look, ${when}, did not work: ${read.error || "the rack gave no reason"}.`
  }
  if (!read.handle) return `The last look, ${when}, found the Reddit app signed in to nobody.`
  return read.handle.toLowerCase() === handle.toLowerCase()
    ? `The last look, ${when}, found u/${read.handle} signed in.`
    : `The last look, ${when}, found u/${read.handle} signed in, not u/${handle}. Sign out and sign in as u/${handle}.`
}
