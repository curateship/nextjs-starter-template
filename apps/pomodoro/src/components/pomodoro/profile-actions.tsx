import * as React from "react"
import { Link } from "@tanstack/react-router"
import { FlagIcon, ShieldOffIcon } from "lucide-react"

import { SettingsLink } from "@/components/pomodoro/settings-link"
import { ReportDialog } from "@/components/pomodoro/report-dialog"
import { FollowButton } from "@/components/pomodoro/follow-button"
import { BusyLabel } from "@/components/pomodoro/busy-label"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  blockProfile,
  loadIsFollowing,
  sendCheer,
} from "@/lib/api/pomodoro/following"
import { reportProfile } from "@/lib/api/pomodoro/profile-reports"
import { CHEERS, cheerErrorMessage } from "@/lib/pomodoro/cheers"
import {
  PROFILE_REPORT_REASONS,
} from "@/lib/pomodoro/profile-reports"
import { useProductAuth } from "@/lib/pomodoro/auth-state"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * The row of actions on somebody else's profile: Follow, a cheer, Report and
 * Block.
 *
 * Report is the only one a signed-out reader can use, because the page is
 * public and most of its readers have no account. Everything else needs one,
 * and a signed-out visitor is offered sign-in rather than a dead button.
 *
 * None of these ever says whether a block exists. A cheer to somebody who has
 * blocked you reports success, and a block itself reports success whether or
 * not the handle was real.
 */
export function ProfileActions({
  handle,
  name,
  isOwner,
  onFollowChange,
  onBlocked,
}: {
  handle: string
  name: string
  /** Your own page shows no actions; you cannot follow or block yourself. */
  isOwner: boolean
  /** A follow (1) or an unfollow (-1) the server agreed to, for the count. */
  onFollowChange?: (by: 1 | -1) => void
  /** The block went through, so the page should stop showing this person. */
  onBlocked?: () => void
}) {
  const { known, authenticated } = useProductAuth()
  const [following, setFollowing] = React.useState<boolean | null>(null)
  const [cheering, setCheering] = React.useState(false)
  const [reportOpen, setReportOpen] = React.useState(false)
  const [blockOpen, setBlockOpen] = React.useState(false)

  React.useEffect(() => {
    if (!authenticated || isOwner) return
    let cancelled = false
    void loadIsFollowing(handle)
      .then((result) => {
        if (!cancelled) setFollowing(result)
      })
      // A failed read leaves the button saying Follow, which is the honest
      // default: pressing it is idempotent, so a wrong guess costs nothing.
      .catch(() => {
        if (!cancelled) setFollowing(false)
      })
    return () => {
      cancelled = true
    }
  }, [authenticated, handle, isOwner])

  if (isOwner) return null

  const cheer = async (cheerId: string) => {
    if (cheering) return
    setCheering(true)
    try {
      await sendCheer(handle, cheerId)
    } catch (cause) {
      showErrorToast(cheerErrorMessage(cause))
    } finally {
      setCheering(false)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {authenticated ? (
        <>
          <FollowButton
            handle={handle}
            name={name}
            following={following ?? "checking"}
            onFollowing={(next) => {
              setFollowing(next)
              if (next !== following) onFollowChange?.(next ? 1 : -1)
            }}
          />
          {/* Cheers are only for people you follow, so the picker appears
              with the follow rather than beside it. It is an action, not a
              setting: the value is held empty, so it always shows its
              placeholder and the same cheer can be picked twice in a row. */}
          {following ? (
            <Select
              value=""
              disabled={cheering}
              onValueChange={(value) => void cheer(value)}
            >
              <SelectTrigger
                className="w-44"
                aria-label={`Cheer ${name} on`}
                aria-busy={cheering}
              >
                <SelectValue
                  placeholder={cheering ? "Sending…" : "Send a cheer"}
                />
              </SelectTrigger>
              <SelectContent>
                {CHEERS.map((option) => (
                  <SelectItem key={option.id} value={option.id}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
        </>
      ) : known ? (
        <Button asChild variant="outline">
          <Link to="/login" search={{ redirect: `/u/${handle}` }}>
            Log in to follow
          </Link>
        </Button>
      ) : null}

      <Button variant="ghost" onClick={() => setReportOpen(true)}>
        <FlagIcon aria-hidden="true" />
        Report
      </Button>
      {authenticated ? (
        <Button variant="ghost" onClick={() => setBlockOpen(true)}>
          <ShieldOffIcon aria-hidden="true" />
          Block
        </Button>
      ) : null}

      <ReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        title={`Report ${name}`}
        reasons={PROFILE_REPORT_REASONS}
        send={(reason) => reportProfile(handle, reason)}
      >
        The Flowfly team reads every report. You do not need an account to send one.
      </ReportDialog>
      <BlockDialog
        open={blockOpen}
        onOpenChange={setBlockOpen}
        handle={handle}
        name={name}
        onBlocked={() => {
          setFollowing(false)
          onBlocked?.()
        }}
      />
    </div>
  )
}

function BlockDialog({
  open,
  onOpenChange,
  handle,
  name,
  onBlocked,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  handle: string
  name: string
  onBlocked: () => void
}) {
  const [busy, setBusy] = React.useState(false)

  const block = async () => {
    setBusy(true)
    try {
      await blockProfile(handle)
      onBlocked()
      onOpenChange(false)
    } catch {
      showErrorToast("That block could not be saved. Try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent variant="admin">
        <DialogHeader>
          <DialogTitle>Block {name}?</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <p className="text-sm text-muted-foreground">
            You will not see each other anywhere in the app: not on any board,
            not in a room, and neither of you can open the other&rsquo;s page.
            Any follow between you is removed. They are told nothing. You can
            undo this in{" "}
            <SettingsLink tab="privacy" />
            .
          </p>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={busy}
            onClick={() => void block()}
          >
            <BusyLabel busy={busy} doing="Blocking…">
              Block {name}
            </BusyLabel>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
