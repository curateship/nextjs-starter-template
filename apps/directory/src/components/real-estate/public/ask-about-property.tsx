import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { FieldProblem } from "@/components/directory/public/field-problem"
import { CharacterCount } from "@/components/shared/character-count"
import { HumanCheck, type HumanCheckHandle } from "@/components/shell/human-check"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import type { PublicRealEstate } from "@/lib/api/real-estate/public"
import { sendEnquiry } from "@/lib/api/real-estate/visitor-forms"
import { useKnownVisitor } from "@/lib/hooks/use-known-visitor"
import {
  ENQUIRY_EMAIL_MAX,
  ENQUIRY_MESSAGE_MAX,
  ENQUIRY_NAME_MAX,
  ENQUIRY_PRIVACY_LINE,
  enquiryProblems,
  getEnquiryErrorMessage,
  type EnquiryProblems,
} from "@/lib/real-estate/enquiry-fields"
import { useLeftBoxes } from "@/lib/hooks/use-left-boxes"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

const EMPTY = { name: "", email: "", message: "" }
type Box = keyof typeof EMPTY

/**
 * "Ask about this property" beside a property that is up (task
 * real-estate/01, Part 32). The message goes to whoever posted it by email,
 * and their answer goes straight to the visitor. The page never learns the
 * poster's address.
 *
 * A building asks which free unit the question is about. The "I'd like a
 * viewing" tick shows only while the property has no viewing times to book.
 */
export function AskAboutProperty({
  property,
  offerViewing,
  humanCheckSiteKey,
}: {
  property: PublicRealEstate
  /** The property has no viewing times to come, so the form offers its tick. */
  offerViewing: boolean
  humanCheckSiteKey: string | null
}) {
  const freeUnits = property.units.filter((unit) => !unit.rented)
  const [sent, setSent] = React.useState(false)
  const [values, setValues] = React.useState(EMPTY)
  useKnownVisitor(({ name, email }) =>
    setValues((was) => ({ ...was, name: was.name || name, email: was.email || email }))
  )
  const [unitName, setUnitName] = React.useState(freeUnits[0]?.name ?? "")
  const [wantsViewing, setWantsViewing] = React.useState(false)
  const boxes = useLeftBoxes<Box>()
  /** What the server said about a box, until that box is typed in again. */
  const [refused, setRefused] = React.useState<EnquiryProblems>({})
  const [sending, setSending] = React.useState(false)
  const humanCheck = React.useRef<HumanCheckHandle>(null)

  const input = { ...values, wantsViewing: offerViewing && wantsViewing, unitName }
  const problems = boxes.shown(enquiryProblems(input), refused)
  const set = (box: Box) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { value } = event.target
    setValues((was) => ({ ...was, [box]: value }))
    setRefused((was) => ({ ...was, [box]: undefined }))
  }
  const box = (name: Box) => ({
    id: `ask-${name}`,
    value: values[name],
    disabled: sending,
    onChange: set(name),
    onBlur: () => boxes.leave(name),
    "aria-invalid": Boolean(problems[name]),
    "aria-describedby": problems[name] ? `ask-${name}-problem` : undefined,
  })

  async function send() {
    dismissErrorToast()
    boxes.checkAll()
    setRefused({})
    const wrong = Object.keys(enquiryProblems(input))[0]
    if (wrong) {
      document.getElementById(`ask-${wrong}`)?.focus()
      return
    }
    setSending(true)
    try {
      const token = humanCheckSiteKey ? await humanCheck.current?.getToken() : undefined
      if (humanCheckSiteKey && !token) throw new Error("HUMAN_CHECK_FAILED")
      const answer = await sendEnquiry({ ...input, propertyId: property.id, humanCheckToken: token ?? undefined })
      if (answer.sent) return setSent(true)
      if (answer.problems) setRefused(answer.problems)
      if (answer.problem) showErrorToast(answer.problem)
      // Each answer is good once, so a second try needs a fresh one.
      humanCheck.current?.reset()
    } catch (error) {
      showErrorToast(getEnquiryErrorMessage(error))
      humanCheck.current?.reset()
    } finally {
      setSending(false)
    }
  }

  if (sent) {
    return (
      <Card>
        <CardHeader>
          <CardTitle role="status">Your question is sent</CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          {property.listerName || "Whoever posted this property"} will reply to you by email. We also sent you a short
          email to say it arrived.
        </CardContent>
      </Card>
    )
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Ask about this property</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            void send()
          }}
        >
          {freeUnits.length ? (
            <div className="grid gap-2">
              <FieldLabel htmlFor="ask-unit">Which unit</FieldLabel>
              <Select value={unitName} disabled={sending} onValueChange={setUnitName}>
                <SelectTrigger id="ask-unit" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {freeUnits.map((unit) => (
                    <SelectItem key={unit.name} value={unit.name}>
                      {[`Unit ${unit.name}`, unit.rent].filter(Boolean).join(", ")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
          <div className="relative grid gap-2">
            <FieldLabel htmlFor="ask-name">Name</FieldLabel>
            <Input {...box("name")} autoComplete="name" maxLength={ENQUIRY_NAME_MAX} />
            <FieldProblem id="ask-name" problem={problems.name ?? null} />
          </div>
          <div className="relative grid gap-2">
            <FieldLabel htmlFor="ask-email">Email</FieldLabel>
            <Input {...box("email")} type="email" autoComplete="email" maxLength={ENQUIRY_EMAIL_MAX} />
            <FieldProblem id="ask-email" problem={problems.email ?? null} />
          </div>
          <div className="relative grid gap-2">
            <div className="flex items-center justify-between gap-2">
              <FieldLabel htmlFor="ask-message">Message</FieldLabel>
              <CharacterCount value={values.message} max={ENQUIRY_MESSAGE_MAX} />
            </div>
            <Textarea {...box("message")} rows={3} maxLength={ENQUIRY_MESSAGE_MAX} />
            <FieldProblem id="ask-message" problem={problems.message ?? null} />
          </div>
          {offerViewing ? (
            <div className="flex items-center gap-2">
              <Checkbox
                id="ask-viewing"
                checked={wantsViewing}
                disabled={sending}
                onCheckedChange={(next) => setWantsViewing(next === true)}
              />
              <Label htmlFor="ask-viewing" className="font-normal">
                I'd like a viewing
              </Label>
            </div>
          ) : null}
          <HumanCheck ref={humanCheck} siteKey={humanCheckSiteKey} />
          <Button type="submit" disabled={sending}>
            {sending ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
            Send
          </Button>
          <p className="text-xs text-muted-foreground">{ENQUIRY_PRIVACY_LINE}</p>
        </form>
      </CardContent>
    </Card>
  )
}
