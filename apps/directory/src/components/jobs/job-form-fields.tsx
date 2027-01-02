import { CharacterCount } from "@/components/shared/character-count"
import { Checkbox } from "@/components/ui/checkbox"
import { DatePicker } from "@/components/ui/date-picker"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { dayForPicker, dayFromPicker } from "@/lib/events/picker-day"
import { readJobDraft, type JobDraft } from "@/lib/jobs/job-draft"
import {
  APPLY_BY,
  JOB_EMAIL_MAX,
  JOB_EXPERIENCE,
  JOB_EXPERIENCE_YEARS_MAX,
  JOB_QUESTION_MAX,
  JOB_SHIFT_LABELS,
  JOB_SHIFTS,
  JOB_URL_MAX,
  PAY_PER_LABELS,
  PAY_PERS,
  payRangeIsWide,
  payText,
  readJobShifts,
  WIDE_PAY_WORDS,
  type ApplyBy,
  type JobExperience,
} from "@/lib/jobs/job-fields"

/**
 * The parts of a job that take more than one box, drawn once for the open job
 * on the dashboard and for the owner's window on the business dashboard.
 */

export type JobFieldsProps = {
  /** Unique on the page: "job", "owner-job". */
  idPrefix: string
  draft: JobDraft
  update: (patch: Partial<JobDraft>) => void
  disabled?: boolean
}

/** A single choice as a dropdown, with "Not said" when it may be left open. */
export function JobSelect<Value extends string>({
  id,
  label,
  hint,
  value,
  options,
  disabled,
  notSaid = false,
  notSaidWords = "Not said",
  spokenLabel,
  onChange,
}: {
  id: string
  label: string
  /** What a screen reader hears in place of the label, where several of these sit in one list. */
  spokenLabel?: string
  hint?: string
  value: Value | null
  options: readonly { value: Value; label: string }[]
  disabled?: boolean
  notSaid?: boolean
  /** What leaving it open is called. */
  notSaidWords?: string
  onChange: (value: Value | null) => void
}) {
  return (
    <div className="grid gap-2">
      <FieldLabel htmlFor={id} hint={hint}>
        {label}
      </FieldLabel>
      <Select
        value={value ?? NOT_SAID}
        disabled={disabled}
        onValueChange={(next) => onChange(options.find((option) => option.value === next)?.value ?? null)}
      >
        <SelectTrigger id={id} className="w-full" aria-label={spokenLabel}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {notSaid || value === null ? <SelectItem value={NOT_SAID}>{notSaidWords}</SelectItem> : null}
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

const NOT_SAID = "not-said"

/** A tick with its words beside it. */
export function JobTick({
  id,
  label,
  checked,
  disabled,
  onChange,
}: {
  id: string
  label: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <div className="flex items-center gap-2">
      <Checkbox id={id} checked={checked} disabled={disabled} onCheckedChange={(next) => onChange(next === true)} />
      <Label htmlFor={id} className="font-normal">
        {label}
      </Label>
    </div>
  )
}

/** One amount or a range, by the hour, day or year, with what it reads as underneath. */
export function JobPayFields({ idPrefix, draft, update, disabled, missing }: JobFieldsProps & { missing?: string }) {
  const read = readJobDraft({ ...draft, applyEmail: "", applyUrl: "" })
  const words = read.details ? payText(read.details) : ""
  const amount = (key: "payFrom" | "payTo", label: string) => (
    <div className="grid gap-2">
      <FieldLabel htmlFor={`${idPrefix}-${key}`}>{label}</FieldLabel>
      <Input
        id={`${idPrefix}-${key}`}
        inputMode="decimal"
        maxLength={14}
        placeholder={key === "payFrom" ? "18" : "22"}
        value={draft[key]}
        disabled={disabled}
        aria-invalid={Boolean(read.problem) || Boolean(missing && !draft[key].trim() && key === "payFrom")}
        onChange={(event) => update({ [key]: event.target.value })}
      />
    </div>
  )
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-4">
        {amount("payFrom", "From")}
        {amount("payTo", "To (optional)")}
      </div>
      <JobSelect
        id={`${idPrefix}-pay-per`}
        label="Paid by"
        value={draft.payPer}
        options={PAY_PERS.map((per) => ({ value: per, label: PAY_PER_LABELS[per] }))}
        disabled={disabled}
        onChange={(per) => per && update({ payPer: per })}
      />
      <JobTick
        id={`${idPrefix}-pay-tips`}
        label="Plus tips"
        checked={draft.payTips}
        disabled={disabled}
        onChange={(payTips) => update({ payTips })}
      />
      {read.problem ? (
        <p role="status" className="text-xs text-destructive">
          {read.problem}
        </p>
      ) : words ? (
        <p role="status" className="text-sm text-muted-foreground">
          Reads as: {words}
        </p>
      ) : missing ? (
        <p role="status" className="text-xs text-destructive">
          {missing}
        </p>
      ) : null}
      {read.details && payRangeIsWide(read.details) ? (
        <p role="status" className="text-xs text-amber-700 dark:text-amber-300">
          {WIDE_PAY_WORDS}
        </p>
      ) : null}
    </div>
  )
}

export function JobShiftTicks({ idPrefix, draft, update, disabled }: JobFieldsProps) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">Shifts</legend>
      <div className="grid grid-cols-2 gap-2">
        {JOB_SHIFTS.map((shift) => (
          <JobTick
            key={shift}
            id={`${idPrefix}-shift-${shift}`}
            label={JOB_SHIFT_LABELS[shift]}
            checked={draft.shifts.includes(shift)}
            disabled={disabled}
            onChange={(on) =>
              update({ shifts: readJobShifts(on ? [...draft.shifts, shift] : draft.shifts.filter((each) => each !== shift)) })
            }
          />
        ))}
      </div>
    </fieldset>
  )
}

const EXPERIENCE_LABELS: Record<JobExperience, string> = { none: "None", some: "Some", years: "A number of years" }

export function JobExperienceFields({ idPrefix, draft, update, disabled }: JobFieldsProps) {
  return (
    <div className="grid gap-4">
      <JobSelect
        id={`${idPrefix}-experience`}
        label="Experience needed"
        value={draft.experience}
        options={JOB_EXPERIENCE.map((each) => ({ value: each, label: EXPERIENCE_LABELS[each] }))}
        disabled={disabled}
        notSaid
        onChange={(experience) =>
          update({ experience, experienceYears: experience === "years" ? (draft.experienceYears ?? 1) : null })
        }
      />
      {draft.experience === "years" ? (
        <div className="grid gap-2">
          <FieldLabel htmlFor={`${idPrefix}-experience-years`}>Years</FieldLabel>
          <Input
            id={`${idPrefix}-experience-years`}
            type="number"
            min={1}
            max={JOB_EXPERIENCE_YEARS_MAX}
            className="max-w-24"
            value={draft.experienceYears ?? ""}
            disabled={disabled}
            aria-invalid={!draft.experienceYears}
            onChange={(event) => {
              const years = Math.floor(Number(event.target.value))
              update({ experienceYears: years >= 1 ? Math.min(years, JOB_EXPERIENCE_YEARS_MAX) : null })
            }}
          />
        </div>
      ) : null}
    </div>
  )
}

/** As soon as possible, or a day. A day not picked yet is neither. */
export function JobStartFields({ idPrefix, draft, update, disabled }: JobFieldsProps) {
  return (
    <div className="grid gap-4">
      <JobTick
        id={`${idPrefix}-starts-asap`}
        label="As soon as possible"
        checked={draft.startsAsap}
        disabled={disabled}
        onChange={(startsAsap) => update({ startsAsap, startDate: startsAsap ? null : draft.startDate })}
      />
      {draft.startsAsap ? null : (
        <div className="grid gap-2">
          <FieldLabel htmlFor={`${idPrefix}-start-date`}>Or on a day</FieldLabel>
          <DatePicker
            id={`${idPrefix}-start-date`}
            value={dayForPicker(draft.startDate ?? "")}
            disabled={disabled}
            onChange={(day) => update({ startDate: dayFromPicker(day) || null })}
          />
        </div>
      )}
    </div>
  )
}

/** The site's form with the email it goes to, or the employer's own page. */
export function JobApplyFields({
  idPrefix,
  draft,
  update,
  disabled,
  labels,
  missing,
}: JobFieldsProps & {
  labels: Record<ApplyBy, string>
  /** Why a Send was refused for this box, said under it. */
  missing?: string
}) {
  const read = readJobDraft({ ...draft, payFrom: "", payTo: "" })
  const said = read.problem ?? missing ?? null
  const problem = said ? (
    <p role="status" className="text-xs text-destructive">
      {said}
    </p>
  ) : null
  return (
    <div className="grid gap-4">
      <JobSelect
        id={`${idPrefix}-apply-by`}
        label="How people apply"
        value={draft.applyBy}
        options={APPLY_BY.map((each) => ({ value: each, label: labels[each] }))}
        disabled={disabled}
        onChange={(applyBy) => applyBy && update({ applyBy })}
      />
      {draft.applyBy === "link" ? (
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <FieldLabel htmlFor={`${idPrefix}-apply-url`} hint="The page where people apply. The job's page gets a button that opens it.">
              Link
            </FieldLabel>
            <CharacterCount value={draft.applyUrl} max={JOB_URL_MAX} />
          </div>
          <Input
            id={`${idPrefix}-apply-url`}
            type="url"
            inputMode="url"
            maxLength={JOB_URL_MAX}
            placeholder="https://"
            value={draft.applyUrl}
            disabled={disabled}
            aria-invalid={said !== null}
            onChange={(event) => update({ applyUrl: event.target.value })}
          />
          {problem}
        </div>
      ) : (
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <FieldLabel
              htmlFor={`${idPrefix}-apply-email`}
              hint="Each application and each question about the job is emailed here. Visitors never see this address."
            >
              Send applications to
            </FieldLabel>
            <CharacterCount value={draft.applyEmail} max={JOB_EMAIL_MAX} />
          </div>
          <Input
            id={`${idPrefix}-apply-email`}
            type="email"
            maxLength={JOB_EMAIL_MAX}
            value={draft.applyEmail}
            disabled={disabled}
            aria-invalid={said !== null}
            onChange={(event) => update({ applyEmail: event.target.value })}
          />
          {problem}
        </div>
      )}
    </div>
  )
}

/** One question of the employer's own, on the site's form. */
export function JobQuestionFields({ idPrefix, draft, update, disabled }: JobFieldsProps) {
  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor={`${idPrefix}-question`} hint="One question of your own, asked on the application form.">
            Question (optional)
          </FieldLabel>
          <CharacterCount value={draft.question} max={JOB_QUESTION_MAX} />
        </div>
        <Input
          id={`${idPrefix}-question`}
          maxLength={JOB_QUESTION_MAX}
          placeholder="Do you have your Smart Serve?"
          value={draft.question}
          disabled={disabled}
          onChange={(event) => update({ question: event.target.value })}
        />
      </div>
      {draft.question.trim() ? (
        <JobTick
          id={`${idPrefix}-question-required`}
          label="Must be answered"
          checked={draft.questionRequired}
          disabled={disabled}
          onChange={(questionRequired) => update({ questionRequired })}
        />
      ) : null}
    </div>
  )
}
