import { ActionQuestion } from "@/components/shared/action-question"
import type { ActionView } from "@/components/shared/record-footer"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { ForgottenToo } from "@/lib/api/dating/leads"
import { datingErrorMessage } from "@/lib/dating/errors"
import { appName } from "@/lib/dating/options"
import { formatRecentDay } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"

import { DatingPicture } from "./picture"
import { nameAndAge } from "./words"

/** "Passed on Tinder, Dec 3", or the match and how much was said. */
function whatCameOfIt({ app, swipe, matched, messages, at }: ForgottenToo): string {
  const day = `${appName(app)}, ${formatRecentDay(at)}`
  if (matched) return `Matched on ${day}, ${messages ? `${messages} ${plural(messages, "message")}` : "no messages"}`
  return `${swipe === "none" ? "Seen" : swipe === "pass" ? "Passed" : swipe === "super" ? "Super Liked" : "Liked"} on ${day}`
}

/**
 * Forget this person. Somebody who came round again has other cards, and those
 * go too, so they are shown first: Date told that they are one person by a
 * name, an age and a photo, and a delete can't be undone.
 */
export function ForgetView({ name, others, onForget, ...dropdown }: ActionView & { name: string; others: ForgottenToo[]; onForget: () => Promise<unknown> }) {
  const one = others.length === 1
  return (
    <ActionQuestion
      {...dropdown}
      title={`Forget ${name}?`}
      description={
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
          <p>{`Date deletes everything it has about ${name}: photos, number, every chat kept here, facts, jokes, a date you set and its calendar event, and the contact Date saved on the phone. It does not unmatch or block them, and the chats on the phone stay. This can't be undone.`}</p>
          {others.length ? (
            <>
              <p>{`Date has ${one ? "another card" : `${others.length} other cards`} of ${name}, and deletes ${one ? "it" : "them"} too. If ${one ? "it" : "one"} is somebody else, click Cancel.`}</p>
              <ScrollArea viewportClassName="max-h-60">
                <ul className="grid gap-2 pr-3">
                  {others.map((card) => (
                    <li key={card.cardId} className="flex min-w-0 items-center gap-3">
                      <DatingPicture pictureId={card.photoId} alt="" className="h-16 w-12 shrink-0 rounded-md" />
                      <span className="grid min-w-0">
                        <span className="truncate font-medium text-foreground">{nameAndAge(card.name, card.age)}</span>
                        <span>{whatCameOfIt(card)}</span>
                        {card.photosForgotten ? <span>Photos deleted after 30 days.</span> : null}
                      </span>
                    </li>
                  ))}
                </ul>
              </ScrollArea>
            </>
          ) : null}
        </div>
      }
      confirmLabel="Forget this person"
      destructive
      describeError={datingErrorMessage}
      work={onForget}
    />
  )
}
