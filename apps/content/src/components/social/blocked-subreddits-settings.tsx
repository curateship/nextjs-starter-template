import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import {
  blockRedditSubreddit,
  getBlockedErrorMessage,
  loadBlockedSubreddits,
  unblockRedditSubreddit,
  type BlockedSubreddit,
} from "@/lib/api/social/reddit/blocked"
import { postsWord } from "@/lib/social/wording"
import { showErrorToast } from "@/lib/toast/error-toast"

/** What is typed in "Block a subreddit", so shutting the ⋮ does not lose it. */
let typed = ""

/**
 * The subreddits the Projects dashboard never shows, in its ⋮ under Accounts.
 *
 * Blocking is one press on a post's row; this is where a subreddit comes back
 * off the list, and where one can be blocked before it has turned up. A
 * blocked subreddit's posts are hidden, never deleted, so unblocking brings
 * them back as they were.
 */
export default function BlockedSubredditsSettings() {
  const [rows, setRows] = React.useState<BlockedSubreddit[] | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [name, setNameState] = React.useState(typed)
  const [invalid, setInvalid] = React.useState(false)
  const [adding, setAdding] = React.useState(false)
  const [removing, setRemoving] = React.useState<string | null>(null)

  function setName(next: string) {
    typed = next
    setNameState(next)
  }

  const refresh = React.useCallback(
    (): Promise<void> =>
      loadBlockedSubreddits().then(
        (next) => {
          setRows(next)
          setError(null)
        },
        (failure: unknown) => setError(getBlockedErrorMessage(failure))
      ),
    []
  )

  React.useEffect(() => {
    void refresh()
  }, [refresh])

  async function add() {
    if (!name.trim()) {
      setInvalid(true)
      showErrorToast("Type a subreddit name first.")
      return
    }
    setAdding(true)
    try {
      await blockRedditSubreddit(name)
      setName("")
      setInvalid(false)
      await refresh()
    } catch (failure) {
      showErrorToast(getBlockedErrorMessage(failure))
    } finally {
      setAdding(false)
    }
  }

  async function remove(subreddit: string) {
    setRemoving(subreddit)
    try {
      await unblockRedditSubreddit(subreddit)
      await refresh()
    } catch (failure) {
      showErrorToast(getBlockedErrorMessage(failure))
    } finally {
      setRemoving(null)
    }
  }

  return (
    <>
      <form
        className="grid gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          void add()
        }}
      >
        <Label htmlFor="promo-block-subreddit">Block a subreddit</Label>
        <div className="flex gap-2">
          <Input
            id="promo-block-subreddit"
            value={name}
            aria-invalid={invalid || undefined}
            placeholder="r/nosleep"
            onChange={(event) => {
              setName(event.target.value)
              if (invalid) setInvalid(false)
            }}
          />
          <Button type="submit" variant="outline" disabled={adding}>
            {adding ? <Loader2Icon className="animate-spin" /> : null}
            Block
          </Button>
        </div>
      </form>

      {error ? (
        <ErrorRow message={`The blocked list could not be read. ${error}`} onRetry={() => void refresh()} />
      ) : rows === null ? (
        <LoadingRow label="Reading the blocked list" />
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nothing is blocked. The block button at the end of a post&apos;s row on
          the Projects dashboard stops its subreddit turning up under any keyword.
        </p>
      ) : (
        <ul className="-mx-3 divide-y border-t">
          {rows.map((row) => (
            <li key={row.subreddit} className="flex items-center gap-3 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">r/{row.subreddit}</p>
                <p className="text-xs text-muted-foreground">
                  {row.hidden ? `${postsWord(row.hidden)} hidden` : "No stored posts hidden"}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={removing !== null}
                onClick={() => void remove(row.subreddit)}
                aria-label={`Unblock r/${row.subreddit}`}
              >
                {removing === row.subreddit ? <Loader2Icon className="animate-spin" /> : null}
                Unblock
              </Button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
