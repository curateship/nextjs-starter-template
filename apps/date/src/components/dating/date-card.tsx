import * as React from "react"
import { CalendarHeartIcon, CalendarPlusIcon, CheckIcon, ClockIcon, Loader2Icon, MapPinIcon, PencilIcon, PhoneIcon, RefreshCwIcon } from "lucide-react"

import { PanelCard } from "@/components/shared/panel-card"
import { PropertyButton, PropertyFact, PropertyLong, PropertyRows } from "@/components/shared/property-rows"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { writeBriefAgain } from "@/lib/api/dating/chats"
import type { MatchDetail } from "@/lib/api/dating/dashboard"
import { mapLink } from "@/lib/dating/chat-words"
import { asksHowItWent } from "@/lib/dating/leads"
import { showErrorToast } from "@/lib/toast/error-toast"

import { OutcomeForm } from "./date-views"
import type { ChatAsks } from "./lead-questions"
import { OutLink } from "./out-link"
import { PhotoGrid } from "./photo-grid"
import { useDating } from "./use-dating"
import { dateTimeWords, planDateWords, whenSaid } from "./words"

/** Three lines from the chat, or three questions to ask, under a heading. */
function Lines({ title, lines }: { title: string; lines: string[] }) {
  return (
    <div className="grid gap-1">
      <p className="text-sm font-medium">{title}</p>
      <ul className="grid list-disc gap-1 pl-4 text-sm leading-relaxed">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  )
}

/** Their number, which a click copies. The line shows a tick for a moment once it has (part 37 of "Polish/01"). */
function NumberRow({ name, number }: { name: string; number: string }) {
  const [copied, setCopied] = React.useState(0)
  React.useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(0), 1_500)
    return () => clearTimeout(timer)
  }, [copied])
  if (!number) return <PropertyFact icon={<PhoneIcon />} label="Their number" value="-" tone="empty" />
  return (
    <PropertyButton
      icon={copied ? <CheckIcon className="text-emerald-600 dark:text-emerald-400" /> : <PhoneIcon />}
      label="Their number"
      value={number}
      aria-label={copied ? `Copied ${number}` : `Copy ${name}'s number, ${number}`}
      onClick={() =>
        void navigator.clipboard.writeText(number).then(
          () => setCopied((now) => now + 1),
          () => showErrorToast(`${number} could not be copied. Select it and copy it by hand.`)
        )
      }
    />
  )
}

/**
 * Before your date (part 13 of "features/01-chats-and-replies"): shown once
 * they said yes to the date. Their photos, three lines from the chat and three
 * questions to ask in person, their number, and the time and place, which only
 * the member sets. Three hours after its time it asks "How did it go?" instead
 * (part 1 of "features/10"). One that went well keeps when, where and the
 * number, with Change for the answer (part 44 of "Polish/01"). After the other
 * two answers there is no date to have a card for.
 */
export function DateCard({ match, asks }: { match: MatchDetail; asks: ChatAsks }) {
  const { data, busy, act, openPicture } = useDating()
  if (!match.dateAcceptedAt || (match.dateOutcome && match.dateOutcome !== "well")) return null
  const name = match.theirName
  const photos = match.profile?.photoIds.length ? match.profile.photoIds : match.photoId ? [match.photoId] : []
  const asksNow = asksHowItWent(match)
  const over = asksNow || match.dateOutcome === "well"
  const writeAgain = () => !match.sample && void act("brief", () => writeBriefAgain(match.id))
  return (
    <PanelCard icon={<CalendarHeartIcon />} storageId="date-lead-brief" title={asksNow ? "How did it go?" : over ? "Your date" : "Before your date"}>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
        {asksNow ? (
          <OutcomeForm match={match} />
        ) : over ? (
          <p className="text-sm leading-relaxed text-muted-foreground">
            You said it went well.
            {match.dateNote ? ` You noted: "${match.dateNote}"` : ""}
          </p>
        ) : (
          <p className="text-sm leading-relaxed text-muted-foreground">
            {name} said yes {whenSaid(match.dateAcceptedAt)}
            {match.dateAcceptedLine ? `: "${match.dateAcceptedLine}"` : "."}
          </p>
        )}
        {photos.length ? <PhotoGrid title={`${name}'s photos`} ids={photos} onOpen={openPicture} /> : null}
        <PropertyRows>
          <PropertyFact icon={<ClockIcon />} label="When" value={match.dateAt ? `${dateTimeWords(match.dateAt)}${match.otherDayAt ? ", they can't make it" : ""}` : "-"} tone={match.dateAt ? "plain" : "empty"} />
          {match.datePlace ? (
            <PropertyLong icon={<MapPinIcon />} label="Where">
              <span>
                {match.datePlace} <OutLink href={match.dateMap || mapLink(match.datePlace)}>Map</OutLink>
              </span>
            </PropertyLong>
          ) : (
            <PropertyFact icon={<MapPinIcon />} label="Where" value="-" tone="empty" />
          )}
          <NumberRow name={name} number={match.theirNumber} />
        </PropertyRows>
        {over ? null : match.briefLines.length ? (
          <Lines title="From the chat" lines={match.briefLines} />
        ) : match.sample || match.briefMadeAt ? null : (
          <p className="text-sm leading-relaxed text-muted-foreground">The AI picks three lines from the chat to remember on its next pass.</p>
        )}
        {!over && match.briefQuestions.length ? <Lines title="Ask in person" lines={match.briefQuestions} /> : null}
        {!over && match.briefError ? <ErrorRow message={match.briefError} onRetry={writeAgain} className="justify-items-start gap-2 px-0 py-0 text-left" /> : null}
        {over ? (
          asksNow ? null : (
            <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={asks.outcome}>
              <PencilIcon /> Change
            </Button>
          )
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={asks.plan}>
              <CalendarPlusIcon />
              {match.dateAt ? "Change the time or place" : planDateWords(data.calendarConnected)}
            </Button>
            {/* Before the first three lines there is nothing to write again, and a failed write has its own Try again. */}
            {match.briefLines.length && !match.briefError ? (
              <Button type="button" variant="outline" size="sm" disabled={busy === "brief"} onClick={writeAgain}>
                {busy === "brief" ? <Loader2Icon className="animate-spin" /> : <RefreshCwIcon />}
                Write it again
              </Button>
            ) : null}
          </div>
        )}
      </div>
    </PanelCard>
  )
}
