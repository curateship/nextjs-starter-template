import type * as React from "react"
import { ClockAlertIcon, MailIcon, MessageCircleQuestionIcon } from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { PropertyDate, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import type { RecordStatus } from "@/components/shared/record-status"
import { mailAppHref } from "@/components/shared/three-panel/email-them"
import { initialsFor } from "@/lib/crm/inbox-time"

/**
 * Somebody who used a form on the site, on the right: an enquiry, a booking,
 * an application or a sign-up (Tyler's polish pick, 31 Dec 2026). Each kind
 * hands over its own lines and cards. Nothing the person sent is changed here.
 */
export function VisitorRecord({
  kind,
  noun,
  name,
  email,
  line,
  status,
  children,
  cards,
  actions,
}: {
  /** What its footer's ticks and its cards are saved under. Never renamed. */
  kind: string
  /** "enquiry", for "Hide the enquiry". */
  noun: string
  name: string
  email: string
  /** How they stand and what it is about: "New · Queen West loft". */
  line: string
  status?: RecordStatus
  /** Its own lines in Details. */
  children: React.ReactNode
  /** Its own cards, after Details. */
  cards?: React.ReactNode
  actions: RecordAction[]
}) {
  return (
    <RecordFrame
      avatar={initialsFor(name, email)}
      title={name}
      line={line}
      status={status}
      hideLabel={`Hide the ${noun}`}
      body={
        <>
          <RecordDetails storageId={`${kind}-details`}>
            <PropertyRows>{children}</PropertyRows>
          </RecordDetails>
          {cards}
        </>
      }
      footer={<RecordFooter kind={kind} defaults={["email"]} label={`More for this ${noun}`} actions={actions} />}
    />
  )
}

/** Their address, which opens the admin's own mail app. The footer's Email writes from the site. */
export function EmailRow({ email, subject }: { email: string; subject: string }) {
  return (
    <PropertyFact
      icon={<MailIcon />}
      label="Email"
      value={
        <a href={mailAppHref({ email, subject })} className="underline underline-offset-2">
          {email}
        </a>
      }
    />
  )
}

/** The form's own question and what they answered, as one line: "Team name?" with "Walk-ins" beside it. */
export function AnswerRow({ question, answer }: { question: string; answer: string }) {
  if (!question && !answer) return null
  return (
    <PropertyFact
      icon={<MessageCircleQuestionIcon />}
      label={question || "Answer"}
      value={answer || "Not answered"}
      tone={answer ? "plain" : "empty"}
    />
  )
}

/** The day this is deleted by itself, or how it will be counted while what it is about is still up. */
export function KeptUntilRow({ day, otherwise, tip }: { day: Date | null; otherwise: string; tip: string }) {
  return <PropertyFact icon={<ClockAlertIcon />} label="Kept until" value={day ? <PropertyDate value={day} /> : otherwise} tip={tip} />
}
