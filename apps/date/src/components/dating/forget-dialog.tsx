import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { ForgottenToo } from "@/lib/api/dating/leads"
import { appName } from "@/lib/dating/options"

import { DatingPicture } from "./picture"
import { dayWords } from "./words"

/** "Passed on Tinder, 3 Dec", or the match and how much was said. */
function whatCameOfIt({ app, swipe, matched, messages, at }: ForgottenToo): string {
  const day = `${appName(app)}, ${dayWords(at)}`
  if (matched) return `Matched on ${day}, ${messages ? `${messages} ${messages === 1 ? "message" : "messages"}` : "no messages"}`
  return `${swipe === "none" ? "Seen" : swipe === "pass" ? "Passed" : swipe === "super" ? "Super Liked" : "Liked"} on ${day}`
}

/**
 * Forget this person, from the lead's ⋮. Somebody who came round again has
 * other cards, and those go too, so they are shown first: Date told that they
 * are one person by a name, an age and a photo, and a delete can't be undone.
 */
export function ForgetDialog({ name, others, open, loading, onClose, onForget }: { name: string; others: ForgottenToo[]; open: boolean; loading: boolean; onClose: () => void; onForget: () => Promise<boolean> }) {
  const one = others.length === 1
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={`Forget ${name}?`}
      description={`Date deletes everything it has about ${name}: photos, number, every chat kept here, facts, jokes, a date you set and its calendar event, and the contact Date saved on the phone. It does not unmatch or block them, and the chats on the phone stay. This can't be undone.`}
      confirmLabel="Forget this person"
      loading={loading}
      onConfirm={() => void onForget().then((ok) => ok && onClose())}
    >
      {others.length ? (
        <div className="grid gap-2 text-sm">
          <p>{`Date has ${one ? "another card" : `${others.length} other cards`} of ${name}, and deletes ${one ? "it" : "them"} too. If ${one ? "it" : "one"} is somebody else, click Cancel.`}</p>
          <ScrollArea viewportClassName="max-h-60">
            <ul className="grid gap-2 pr-3">
              {others.map((card) => (
                <li key={card.cardId} className="flex min-w-0 items-center gap-3">
                  <DatingPicture pictureId={card.photoId} alt="" className="h-16 w-12 shrink-0 rounded-md" />
                  <span className="grid min-w-0">
                    <span className="truncate font-medium">{card.age === null ? card.name : `${card.name}, ${card.age}`}</span>
                    <span className="text-muted-foreground">{whatCameOfIt(card)}</span>
                    {card.photosForgotten ? <span className="text-muted-foreground">Photos deleted after 30 days.</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          </ScrollArea>
        </div>
      ) : null}
    </ConfirmDialog>
  )
}
