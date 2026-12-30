import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { loadListingsLike, makeListingOf } from "@/lib/api/city-tracker/listings-joined"
import { getTrackerErrorMessage, saveTrackerPlace } from "@/lib/api/city-tracker/places"
import { DIRECTORY_LISTING_STATUS_LABELS, readListingStatus } from "@/lib/directory/listing-status"
import { describeDuplicateMatch } from "@/lib/directory/submission-duplicates"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"

/** A place that opened becomes a listing (task city-tracker/01, Part 11). One that looks like it is offered first. */
export function MakeListingWindow({
  placeId,
  onBefore,
  onClose,
  onMade,
}: {
  placeId: string
  /** Saves what was typed first. False when something still isn't saved. */
  onBefore: () => Promise<boolean>
  onClose: () => void
  /** The listing now linked to it, for opening. */
  onMade: (listingId: string) => void
}) {
  const [run, busy] = useAsyncAction(getTrackerErrorMessage)
  const like = useLoad(() => loadListingsLike(placeId), getTrackerErrorMessage, { keys: [placeId] })
  const link = (work: () => Promise<string>) =>
    void run(async () => {
      if (!(await onBefore())) throw new Error("Your last changes are not saved yet. Fix what is in red first.")
      onMade(await work())
    })
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent variant="admin" className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Make a listing</DialogTitle>
          <DialogDescription>
            A draft with the place's name, address, photo, website, neighbourhood and categories. Nothing is public until you publish it.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Card size="sm">
            <CardContent>
              {like.error ? (
                <ErrorRow message={like.error} onRetry={like.retry} />
              ) : !like.data ? (
                <LoadingRow label="Looking for one you have…" />
              ) : like.data.length ? (
                <div className="grid gap-3">
                  <p className="text-sm font-medium">You may have a listing for it already.</p>
                  <ul className="grid gap-3">
                    {like.data.map((match) => (
                      <li key={match.listingId} className="flex items-center gap-3">
                        <span className="grid min-w-0 flex-1 text-sm">
                          <span className="font-medium wrap-anywhere">{match.title}</span>
                          <span className="text-muted-foreground">
                            {DIRECTORY_LISTING_STATUS_LABELS[readListingStatus(match.status)]}. {describeDuplicateMatch(match.matched)}
                          </span>
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          onClick={() =>
                            link(async () => {
                              await saveTrackerPlace(placeId, { listingId: match.listingId })
                              return match.listingId
                            })
                          }
                        >
                          Link this one
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No listing here looks like it.</p>
              )}
            </CardContent>
          </Card>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" disabled={busy || (!like.data && !like.error)} onClick={() => link(async () => (await makeListingOf(placeId)).id)}>
            {like.data?.length ? "Make a new one" : "Make a listing"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
