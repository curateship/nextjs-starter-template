import { Loader2Icon } from "lucide-react"
import * as React from "react"
import { Link, useNavigate } from "@tanstack/react-router"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { CharacterCount } from "@/components/shared/character-count"
import { FieldProblem } from "@/components/directory/public/field-problem"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import type { SubmissionForm } from "@/lib/api/directory/submissions"
import {
  getSubmissionErrorMessage,
  resendSubmissionEmail,
  submitListing,
} from "@/lib/api/directory/submissions"
import { categoryTreeOrder } from "@/lib/directory/category-tree"
import {
  emptySubmissionValues,
  looksLikeEmail,
  SUBMISSION_FIELDS,
  type SubmissionFieldName,
} from "@/lib/directory/submission-fields"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/**
 * The public "add your listing" form.
 *
 * Two states, and the second one is the whole point: filling it in does not add
 * anything, it sends an email. Nobody — not an admin, not a visitor — sees the
 * submission until the address is confirmed, which is what stops the queue
 * filling with addresses nobody owns.
 *
 * The fields come from `lib/directory/submission-fields.ts`, the same list the
 * server checks against, so the form and the check cannot drift.
 */
export function ListingSubmissionForm({ form }: { form: SubmissionForm }) {
  const [values, setValues] = React.useState(emptySubmissionValues())
  const [chosen, setChosen] = React.useState<string[]>([])
  const [sending, setSending] = React.useState(false)
  const [sent, setSent] = React.useState(false)
  /** Where the last "Send it again" went, said on the card instead of a toast. */
  const [resentTo, setResentTo] = React.useState<string | null>(null)
  const [leaving, setLeaving] = React.useState(false)
  const navigate = useNavigate()
  const leave = () => void navigate({ to: "/directory" })
  const dirty = chosen.length > 0 || Object.values(values).some((value) => value.trim())
  /** Which fields have been left, so nothing is marked wrong while it is typed. */
  const [touched, setTouched] = React.useState<Set<SubmissionFieldName>>(
    new Set()
  )

  function problemWith(field: SubmissionFieldName): string | null {
    const value = values[field].trim()
    if (SUBMISSION_FIELDS.find((row) => row.name === field)?.required && !value) {
      return "This one is needed."
    }
    if (field === "contactEmail" && value && !looksLikeEmail(value)) {
      return "That does not look like an email address."
    }
    return null
  }

  async function send() {
    dismissErrorToast()

    // Checked on the way out as well as by the server: the person is standing
    // right here, and a round trip to be told "you left the name blank" is a
    // worse answer than saying so now.
    const everyField = new Set(SUBMISSION_FIELDS.map((field) => field.name))
    setTouched(everyField)
    // The reason is under the box, so the cursor goes there rather than a toast.
    const wrong = SUBMISSION_FIELDS.find((field) => problemWith(field.name))
    if (wrong) {
      document.getElementById(`submission-${wrong.name}`)?.focus()
      return
    }

    setSending(true)
    try {
      await submitListing({ ...values, categoryIds: chosen })
      setSent(true)
    } catch (error) {
      showErrorToast(getSubmissionErrorMessage(error))
    } finally {
      setSending(false)
    }
  }

  async function resend() {
    dismissErrorToast()
    setResentTo(null)
    setSending(true)
    try {
      await resendSubmissionEmail(values.contactEmail)
      setResentTo(values.contactEmail)
    } catch (error) {
      showErrorToast(getSubmissionErrorMessage(error))
    } finally {
      setSending(false)
    }
  }

  if (sent) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Check your email</CardTitle>
          <CardDescription>
            We sent a link to {values.contactEmail}. Click it and your listing
            goes to {form.siteName} to be looked at. Until then nobody sees it.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={sending}
            onClick={() => void resend()}
          >
            {sending ? <Loader2Icon className="animate-spin" /> : null}
            Send it again
          </Button>
          <Button asChild variant="ghost">
            <Link to="/directory">Back to the directory</Link>
          </Button>
          <p role="status" className="basis-full text-sm text-muted-foreground">
            {resentTo ? `Sent again to ${resentTo}.` : null}
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <form
      className="grid gap-2 md:gap-3"
      // The browser's own message on a wrong email would stop Send before the form's reason shows.
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void send()
      }}
    >
      <Card>
        <CardHeader>
          <CardTitle>About the business</CardTitle>
          <CardDescription>
            Somebody reads every submission before it appears on {form.siteName}.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {SUBMISSION_FIELDS.map((field) => {
            const problem = touched.has(field.name)
              ? problemWith(field.name)
              : null
            const id = `submission-${field.name}`
            return (
              <div key={field.name} className="relative grid gap-2">
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel htmlFor={id} hint={field.hint}>
                    {field.label}
                    {field.required ? "" : " (optional)"}
                  </FieldLabel>
                  <CharacterCount
                    value={values[field.name]}
                    max={field.maxLength}
                  />
                </div>
                {field.multiline ? (
                  <Textarea
                    id={id}
                    rows={1}
                    maxLength={field.maxLength}
                    value={values[field.name]}
                    disabled={sending}
                    aria-invalid={problem ? true : undefined}
                    aria-describedby={problem ? `${id}-problem` : undefined}
                    onBlur={() =>
                      setTouched((was) => new Set(was).add(field.name))
                    }
                    onChange={(event) =>
                      setValues((was) => ({
                        ...was,
                        [field.name]: event.target.value,
                      }))
                    }
                  />
                ) : (
                  <Input
                    id={id}
                    type={field.type ?? "text"}
                    maxLength={field.maxLength}
                    value={values[field.name]}
                    disabled={sending}
                    aria-invalid={problem ? true : undefined}
                    aria-describedby={problem ? `${id}-problem` : undefined}
                    onBlur={() =>
                      setTouched((was) => new Set(was).add(field.name))
                    }
                    onChange={(event) =>
                      setValues((was) => ({
                        ...was,
                        [field.name]: event.target.value,
                      }))
                    }
                  />
                )}
                <FieldProblem id={id} problem={problem} />
              </div>
            )
          })}
        </CardContent>
      </Card>

      {form.categories.length ? (
        <Card>
          <CardHeader>
            <CardTitle>Where it belongs</CardTitle>
            <CardDescription>
              Pick as many as fit. Whoever reviews it can change these.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2">
            {categoryTreeOrder(form.categories).map(({ category, depth }) => (
              <label
                key={category.id}
                className="flex items-center gap-2 text-sm"
                // Under its group, a tick box's width further in.
                style={depth ? { paddingLeft: `${depth * 1.5}rem` } : undefined}
              >
                <Checkbox
                  checked={chosen.includes(category.id)}
                  disabled={sending}
                  onCheckedChange={() =>
                    setChosen((was) =>
                      was.includes(category.id)
                        ? was.filter((id) => id !== category.id)
                        : [...was, category.id]
                    )
                  }
                />
                {category.name}
              </label>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <div className="flex items-center gap-2">
        {/* Stays enabled while empty: the fields say what is missing when it is
            pressed, which a greyed-out button never does. */}
        <Button type="submit" disabled={sending}>
          {sending ? <Loader2Icon className="animate-spin" /> : null}
          Send it in
        </Button>
        <Button type="button" variant="ghost" disabled={sending} onClick={() => (dirty ? setLeaving(true) : leave())}>
          Cancel
        </Button>
      </div>
      <ConfirmDialog
        open={leaving}
        onOpenChange={setLeaving}
        title="Leave this form?"
        description="What you typed is not kept."
        confirmLabel="Leave"
        cancelLabel="Keep editing"
        onConfirm={leave}
      />
    </form>
  )
}
