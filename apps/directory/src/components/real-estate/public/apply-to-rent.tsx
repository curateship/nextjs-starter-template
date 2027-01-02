import * as React from "react"
import { Loader2Icon, PaperclipIcon } from "lucide-react"

import { FieldProblem } from "@/components/directory/public/field-problem"
import { CharacterCount } from "@/components/shared/character-count"
import { HumanCheck, type HumanCheckHandle } from "@/components/shell/human-check"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { DatePicker } from "@/components/ui/date-picker"
import {
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { FormDialog } from "@/components/ui/form-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { sendRentalApplication } from "@/lib/api/real-estate/visitor-forms"
import { dayForPicker, dayFromPicker } from "@/lib/events/picker-day"
import { useKnownVisitor } from "@/lib/hooks/use-known-visitor"
import { ENQUIRY_EMAIL_MAX, ENQUIRY_NAME_MAX } from "@/lib/real-estate/enquiry-fields"
import { keepPickedFiles } from "@/lib/real-estate/picked-files"
import {
  getRentalApplyErrorMessage,
  RENTAL_APPLY_TRAP,
  RENTAL_FILE_ACCEPT,
  RENTAL_FILES_HINT,
  RENTAL_FILES_MOST,
  RENTAL_INCOME_MAX,
  RENTAL_PHONE_MAX,
  RENTAL_PRIVACY_LINE,
  RENTAL_TEXT_MAX,
  rentalApplicationProblems,
  rentalFileProblem,
  type RentalApplicationInput,
  type RentalApplicationProblems,
} from "@/lib/real-estate/rental-application-fields"
import { useLeftBoxes } from "@/lib/hooks/use-left-boxes"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

const EMPTY: RentalApplicationInput = {
  name: "",
  email: "",
  phone: "",
  moveIn: "",
  people: "",
  rentedBefore: "",
  references: "",
  creditCheckOk: false,
  income: "",
}

type TypedBox = "name" | "email" | "phone" | "people" | "rentedBefore" | "references" | "income"

/**
 * "Apply to rent" beside a rental whose poster takes applications on its page
 * (task real-estate/01, Part 37). The form opens in a window. It never asks
 * for a SIN, an age, a family, where somebody is from or whether they get
 * public assistance, and its files box says not to send ID.
 */
export function ApplyToRent({
  propertyId,
  propertyTitle,
  takesFiles,
  humanCheckSiteKey,
}: {
  propertyId: string
  propertyTitle: string
  /** The site can lock files away and this rental's poster has somewhere to open them. */
  takesFiles: boolean
  humanCheckSiteKey: string | null
}) {
  const [open, setOpen] = React.useState(false)
  const [sent, setSent] = React.useState<{ mailed: boolean } | null>(null)
  const [values, setValues] = React.useState(EMPTY)
  const me = useKnownVisitor(({ name, email }) =>
    setValues((was) => ({ ...was, name: was.name || name, email: was.email || email })),
    open
  )
  const [files, setFiles] = React.useState<File[]>([])
  const [trap, setTrap] = React.useState("")
  const boxes = useLeftBoxes<keyof RentalApplicationProblems>()
  /** What the server said about a box, until that box is typed in again. */
  const [refused, setRefused] = React.useState<RentalApplicationProblems>({})
  const [sending, setSending] = React.useState(false)
  const humanCheck = React.useRef<HumanCheckHandle>(null)

  const problems = boxes.shown(rentalApplicationProblems(values), refused)
  const change = (patch: Partial<RentalApplicationInput>) => {
    setValues((was) => ({ ...was, ...patch }))
    setRefused((was) => ({ ...was, ...Object.fromEntries(Object.keys(patch).map((box) => [box, undefined])) }))
  }
  const box = (name: TypedBox) => ({
    id: `rent-${name}`,
    value: values[name],
    disabled: sending,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => change({ [name]: event.target.value }),
    ...(name === "income"
      ? {}
      : {
          onBlur: () => boxes.leave(name),
          "aria-invalid": Boolean(problems[name]),
          "aria-describedby": problems[name] ? `rent-${name}-problem` : undefined,
        }),
  })
  const dirty = files.length > 0 || Object.values(values).some((value) => (typeof value === "string" ? me.wrote(value) : value))

  /** The window starts empty each time it opens, as every form in a window does. */
  const close = () => {
    setOpen(false)
    setValues(EMPTY)
    setFiles([])
    setRefused({})
    boxes.startAgain()
  }

  async function send() {
    dismissErrorToast()
    boxes.checkAll()
    setRefused({})
    const wrong = Object.keys(rentalApplicationProblems(values))[0]
    if (wrong) {
      document.getElementById(`rent-${wrong}`)?.focus()
      return
    }
    setSending(true)
    try {
      const token = humanCheckSiteKey ? await humanCheck.current?.getToken() : undefined
      if (humanCheckSiteKey && !token) throw new Error("HUMAN_CHECK_FAILED")
      const answer = await sendRentalApplication({
        ...values,
        propertyId,
        files: takesFiles ? files : [],
        trap,
        humanCheckToken: token ?? undefined,
      })
      if (answer.sent) {
        setOpen(false)
        return setSent(answer)
      }
      if (answer.problems) setRefused(answer.problems)
      if (answer.problem) showErrorToast(answer.problem)
      // Each answer is good once, so a second try needs a fresh one.
      humanCheck.current?.reset()
    } catch (error) {
      showErrorToast(getRentalApplyErrorMessage(error))
      humanCheck.current?.reset()
    } finally {
      setSending(false)
    }
  }

  if (sent) {
    return (
      <Card>
        <CardHeader>
          <CardTitle role="status">Your application is sent</CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          Whoever posted this rental will reply to you by email.
          {sent.mailed ? " We also sent you a short email to say it arrived." : null}
        </CardContent>
      </Card>
    )
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Apply to rent</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <p className="text-sm">
          This rental takes applications here. The form asks about your renting and your references, and never for ID or
          a SIN.
        </p>
        <Button type="button" variant="outline" onClick={() => setOpen(true)}>
          Start an application
        </Button>
      </CardContent>
      <FormDialog open={open} dirty={dirty} busy={sending} onClose={close}>
        {(requestClose) => (
          <DialogContent variant="admin">
            <DialogHeader>
              <DialogTitle>Apply to rent</DialogTitle>
              <DialogDescription>{propertyTitle}</DialogDescription>
            </DialogHeader>
            <form
              className="flex min-h-0 flex-1 flex-col"
              noValidate
              onSubmit={(event) => {
                event.preventDefault()
                void send()
              }}
            >
              <DialogBody className="relative grid gap-4">
                {/* A box no person sees or reaches. A bot fills every box it finds, and
                    the server throws away anything that arrives with this one filled. */}
                <div aria-hidden="true" className="pointer-events-none absolute -left-[9999px] size-px overflow-hidden">
                  <label htmlFor="rent-trap">Leave this empty</label>
                  <input
                    id="rent-trap"
                    name={RENTAL_APPLY_TRAP}
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={trap}
                    onChange={(event) => setTrap(event.target.value)}
                  />
                </div>
                <Card size="sm">
                  <CardHeader>
                    <CardTitle>You</CardTitle>
                  </CardHeader>
                  {/* The last box's reason is 16px tall and the card ends 12px under it. */}
                  <CardContent className="grid gap-4 pb-1">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="relative grid gap-2">
                        <FieldLabel htmlFor="rent-name">Name</FieldLabel>
                        <Input {...box("name")} autoComplete="name" maxLength={ENQUIRY_NAME_MAX} />
                        <FieldProblem id="rent-name" problem={problems.name ?? null} />
                      </div>
                      <div className="relative grid gap-2">
                        <FieldLabel htmlFor="rent-email">Email</FieldLabel>
                        <Input {...box("email")} type="email" autoComplete="email" maxLength={ENQUIRY_EMAIL_MAX} />
                        <FieldProblem id="rent-email" problem={problems.email ?? null} />
                      </div>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="relative grid gap-2">
                        <FieldLabel htmlFor="rent-phone">Phone</FieldLabel>
                        <Input {...box("phone")} type="tel" autoComplete="tel" maxLength={RENTAL_PHONE_MAX} />
                        <FieldProblem id="rent-phone" problem={problems.phone ?? null} />
                      </div>
                      <div className="relative grid gap-2">
                        <FieldLabel htmlFor="rent-people" hint="Everybody who would live there, you included.">
                          How many people
                        </FieldLabel>
                        <Input {...box("people")} inputMode="numeric" maxLength={2} />
                        <FieldProblem id="rent-people" problem={problems.people ?? null} />
                      </div>
                    </div>
                    <div
                      className="relative grid gap-2"
                      onBlur={(event) => {
                        // Into the calendar and back is still this box. React sends the
                        // calendar's own blurs here too, though it is drawn elsewhere.
                        const to = event.relatedTarget
                        const stays = event.currentTarget.contains(to) || to?.closest('[data-slot="popover-content"]')
                        if (!stays) boxes.leave("moveIn")
                      }}
                    >
                      <FieldLabel htmlFor="rent-moveIn">The day you want to move in</FieldLabel>
                      <DatePicker
                        id="rent-moveIn"
                        value={dayForPicker(values.moveIn)}
                        disabled={sending}
                        aria-invalid={Boolean(problems.moveIn)}
                        onChange={(day) => change({ moveIn: dayFromPicker(day) })}
                      />
                      <FieldProblem id="rent-moveIn" problem={problems.moveIn ?? null} />
                    </div>
                  </CardContent>
                </Card>
                <Card size="sm">
                  <CardHeader>
                    <CardTitle>Renting before</CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-4">
                    <div className="relative grid gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <FieldLabel htmlFor="rent-rentedBefore" hint="First time renting? Say so.">
                          Where you have rented before
                        </FieldLabel>
                        <CharacterCount value={values.rentedBefore} max={RENTAL_TEXT_MAX} />
                      </div>
                      <Textarea {...box("rentedBefore")} rows={2} maxLength={RENTAL_TEXT_MAX} />
                      <FieldProblem id="rent-rentedBefore" problem={problems.rentedBefore ?? null} />
                    </div>
                    <div className="relative grid gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <FieldLabel htmlFor="rent-references" hint="Somebody who can speak for you, and how to reach them.">
                          References
                        </FieldLabel>
                        <CharacterCount value={values.references} max={RENTAL_TEXT_MAX} />
                      </div>
                      <Textarea {...box("references")} rows={2} maxLength={RENTAL_TEXT_MAX} />
                      <FieldProblem id="rent-references" problem={problems.references ?? null} />
                    </div>
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id="rent-credit"
                        checked={values.creditCheckOk}
                        disabled={sending}
                        onCheckedChange={(next) => change({ creditCheckOk: next === true })}
                      />
                      <Label htmlFor="rent-credit" className="font-normal">
                        I agree to a credit check
                      </Label>
                    </div>
                    <div className="grid gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <FieldLabel htmlFor="rent-income">Income (optional)</FieldLabel>
                        <CharacterCount value={values.income} max={RENTAL_INCOME_MAX} />
                      </div>
                      <Input {...box("income")} maxLength={RENTAL_INCOME_MAX} />
                    </div>
                  </CardContent>
                </Card>
                {takesFiles ? <FilesCard files={files} disabled={sending} onChange={setFiles} /> : null}
                <HumanCheck ref={humanCheck} siteKey={humanCheckSiteKey} />
                <p className="text-xs text-muted-foreground">{RENTAL_PRIVACY_LINE}</p>
              </DialogBody>
              <DialogFooter>
                <Button type="button" variant="outline" disabled={sending} onClick={requestClose}>
                  Cancel
                </Button>
                <Button type="submit" disabled={sending}>
                  {sending ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
                  Send application
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </FormDialog>
    </Card>
  )
}

/** Up to three files, kept in the browser until Send. */
function FilesCard({ files, disabled, onChange }: { files: File[]; disabled: boolean; onChange: (files: File[]) => void }) {
  const input = React.useRef<HTMLInputElement>(null)
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Files (optional, up to {RENTAL_FILES_MOST})</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <input
          ref={input}
          type="file"
          multiple
          accept={RENTAL_FILE_ACCEPT}
          className="hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            const picked = [...(event.target.files ?? [])]
            event.target.value = ""
            const { kept, leftOut } = keepPickedFiles(
              picked,
              RENTAL_FILES_MOST - files.length,
              rentalFileProblem,
              `An application takes ${RENTAL_FILES_MOST} files.`
            )
            if (leftOut) showErrorToast(leftOut)
            else dismissErrorToast()
            if (kept.length) onChange([...files, ...kept])
          }}
        />
        {files.map((file, index) => (
          <div key={`${file.name}-${index}`} className="flex items-center gap-2 text-sm">
            <PaperclipIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{file.name}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              aria-label={`Remove ${file.name}`}
              onClick={() => onChange(files.filter((_, each) => each !== index))}
            >
              Remove
            </Button>
          </div>
        ))}
        {files.length < RENTAL_FILES_MOST ? (
          <div>
            <Button type="button" variant="outline" disabled={disabled} onClick={() => input.current?.click()}>
              <PaperclipIcon aria-hidden="true" />
              Choose files
            </Button>
          </div>
        ) : null}
        <p className="text-xs text-muted-foreground">{RENTAL_FILES_HINT} PDF or picture, up to 10MB each.</p>
      </CardContent>
    </Card>
  )
}
