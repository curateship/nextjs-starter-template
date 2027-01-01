import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { HumanCheck, type HumanCheckHandle } from "@/components/shell/human-check"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { getNewsletterErrorMessage, joinNewsletter } from "@/lib/api/newsletter/sign-ups"
import { looksLikeEmail } from "@/lib/directory/submission-fields"
import { cn } from "@/lib/utils"

/** How many boxes the page itself draws right now, so its footer leaves its own out. */
let onPage = 0
const told = new Set<() => void>()
const countBox = (by: number) => {
  onPage += by
  told.forEach((tell) => tell())
}
const listen = (tell: () => void) => {
  told.add(tell)
  return () => void told.delete(tell)
}
/** Whether the page has a box of its own. The server never knows, so it says no. */
export const usePageHasBox = () => React.useSyncExternalStore(listen, () => onPage > 0, () => false)

/**
 * The box that joins a site's newsletter (task posts/01, Part 17). One box for
 * every place that has one, so the site never has two sign-up systems:
 * `src/server/newsletter/sign-ups.ts` is the other half. What it says is in
 * Sign-up boxes, in the left ⋮ of Newsletters (task newsletters/01, Parts 54 to 56).
 *
 * Nobody joins by typing. They are sent a message and join by the link in it,
 * and the box answers the same whether or not the address was on the list.
 */
export function NewsletterBox({
  siteName,
  heading,
  line,
  source,
  humanCheckSiteKey,
  inert = false,
  inFooter = false,
}: {
  siteName: string
  /** What the box offers where it stands. Null on the home page, whose row has a heading of its own. */
  heading: string | null
  /** What the newsletter holds, "Every week: events and deals." Empty draws no line. */
  line: string
  /** Where the box was, kept with whoever joins: "Post: Best patios". */
  source: string
  humanCheckSiteKey: string | null
  /** Drawn to be looked at, as on an admin's look at a draft. */
  inert?: boolean
  inFooter?: boolean
}) {
  const id = React.useId()
  React.useEffect(() => {
    if (inFooter) return
    countBox(1)
    return () => countBox(-1)
  }, [inFooter])
  const [email, setEmail] = React.useState("")
  const [problem, setProblem] = React.useState<string | null>(null)
  const [sending, setSending] = React.useState(false)
  const [sentTo, setSentTo] = React.useState<string | null>(null)
  const check = React.useRef<HumanCheckHandle>(null)
  const input = React.useRef<HTMLInputElement>(null)

  const send = async () => {
    if (sending) return
    if (!looksLikeEmail(email.trim())) {
      setProblem(email.trim() ? "That doesn't look like an email address." : "Type your email address first.")
      input.current?.focus()
      return
    }
    setProblem(null)
    setSending(true)
    try {
      const humanCheckToken = humanCheckSiteKey ? ((await check.current?.getToken()) ?? undefined) : undefined
      await joinNewsletter({ email: email.trim(), source, humanCheckToken })
      setSentTo(email.trim())
    } catch (error) {
      setProblem(getNewsletterErrorMessage(error))
      // Each answer from the check is used once.
      check.current?.reset()
    } finally {
      setSending(false)
    }
  }

  return (
    <section
      data-newsletter-box
      aria-labelledby={heading ? `${id}-title` : undefined}
      aria-label={heading ? undefined : "Newsletter sign-up"}
      inert={inert}
      className="grid gap-3 rounded-xl border bg-muted p-5"
    >
      {heading || line ? (
        <div className="grid gap-1">
          {heading ? (
            <h2 id={`${id}-title`} className="text-lg font-semibold">
              {heading}
            </h2>
          ) : null}
          {line ? <p className="text-sm text-muted-foreground">{line}</p> : null}
        </div>
      ) : null}
      {sentTo ? (
        <p role="status" className="text-sm wrap-anywhere">
          Check your email. We sent a link to {sentTo}, and clicking it puts you on the list. It works for three days.
        </p>
      ) : (
        <form
          noValidate
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            void send()
          }}
        >
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              ref={input}
              type="email"
              autoComplete="email"
              inputMode="email"
              maxLength={255}
              value={email}
              aria-label="Your email"
              aria-invalid={problem ? true : undefined}
              aria-describedby={cn(`${id}-about`, problem && `${id}-problem`)}
              placeholder="you@example.com"
              className="bg-background sm:flex-1"
              onChange={(event) => {
                setEmail(event.target.value)
                setProblem(null)
              }}
            />
            <Button type="submit" disabled={sending}>
              {sending ? <Loader2Icon className="animate-spin" /> : null}
              Sign up
            </Button>
          </div>
          <HumanCheck ref={check} siteKey={inert ? null : humanCheckSiteKey} />
          {problem ? (
            <p id={`${id}-problem`} role="alert" className="text-xs text-destructive">
              {problem}
            </p>
          ) : null}
          <p id={`${id}-about`} className="text-xs text-muted-foreground">
            {siteName} writes to you. Unsubscribe any time.
          </p>
        </form>
      )}
    </section>
  )
}
