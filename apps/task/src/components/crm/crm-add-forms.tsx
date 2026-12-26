import * as React from "react"

import { SegmentLiveCount } from "@/components/broadcasts/segment-dialog"
import { SegmentRuleBuilder } from "@/components/broadcasts/segment-rule-builder"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { createBroadcast, getBroadcastErrorMessage, type BroadcastTemplateItem } from "@/lib/api/email/broadcasts"
import { getSegmentErrorMessage, saveSegment } from "@/lib/api/people/contact-segments"
import {
  defaultSegmentRules,
  segmentConditionIsComplete,
  segmentRulesMatch,
  type SegmentCondition,
  type SegmentRuleOptions,
} from "@/lib/contacts/contact-segments"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/**
 * Add segment and Add broadcast, for the CRM page's + (Tyler, 9 Nov 2026: "in
 * crm. Fix all of these ... they either forward somewhere else or open a
 * modal"). Each is a form inside the + dropdown; making one keeps the admin
 * where they are.
 */

/**
 * A segment from rules: its name, an optional line about it, and the same
 * rules the segment window and Subscribers' Filter use. A hand-picked segment
 * is made on Subscribers, by ticking people and adding them to it.
 */
export function useSegmentForm(options: SegmentRuleOptions | null, onCreated: () => Promise<void>) {
  const [name, setName] = React.useState("")
  const [description, setDescription] = React.useState("")
  const [conditions, setConditions] = React.useState<SegmentCondition[]>(() => defaultSegmentRules().conditions)
  const [match, setMatch] = React.useState<"all" | "any">(() => segmentRulesMatch(defaultSegmentRules()))
  const [nameInvalid, setNameInvalid] = React.useState(false)
  const [saving, setSaving] = React.useState(false)

  /** Saves it; true once it exists. */
  const submit = async (): Promise<boolean> => {
    dismissErrorToast()
    if (!name.trim()) {
      setNameInvalid(true)
      showErrorToast(getSegmentErrorMessage(new Error("SEGMENT_NAME_REQUIRED")))
      return false
    }
    if (conditions.some((condition) => !segmentConditionIsComplete(condition))) {
      showErrorToast(getSegmentErrorMessage(new Error("SEGMENT_RULE_INCOMPLETE")))
      return false
    }
    setSaving(true)
    try {
      await saveSegment(null, {
        name,
        description,
        kind: "rules",
        rules: { ...(match === "any" ? { match } : {}), conditions },
        contactIds: [],
      })
      setName("")
      setDescription("")
      setConditions(defaultSegmentRules().conditions)
      setMatch(segmentRulesMatch(defaultSegmentRules()))
      setNameInvalid(false)
      await onCreated()
      return true
    } catch (error) {
      showErrorToast(getSegmentErrorMessage(error))
      return false
    } finally {
      setSaving(false)
    }
  }

  const fields = (
    <>
      <div className="grid gap-2">
        <Label htmlFor="crm-new-segment-name">Name</Label>
        <Input
          id="crm-new-segment-name"
          autoFocus
          value={name}
          placeholder="Paying customers"
          aria-invalid={nameInvalid || undefined}
          onChange={(event) => {
            setName(event.target.value)
            if (event.target.value.trim()) setNameInvalid(false)
          }}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="crm-new-segment-description">Description (optional)</Label>
        <Input
          id="crm-new-segment-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </div>
      {options ? (
        <>
        <SegmentRuleBuilder
          idPrefix="crm-new-segment-rule"
          title="Rules"
          description="Who is in it. A rule about being on the list drops somebody the moment they opt out."
          emptyText="No rules yet, so this segment is every contact you have, people who opted out included."
          conditions={conditions}
          onChange={setConditions}
          match={match}
          onMatchChange={setMatch}
          options={options}
        />
        {/* Counted again whenever the rules change, as in the segment window. */}
        <SegmentLiveCount
          key={JSON.stringify({ match, conditions })}
          rules={{ ...(match === "any" ? { match } : {}), conditions }}
        />
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Reading the tags and sources…</p>
      )}
    </>
  )

  return { fields, submit, saving: saving || !options }
}

/** The template choice that means the header / text / footer starter blocks. */
const STARTER_BLOCKS = "starter"

/** Template names longer than this are cut short in the list, and shown whole on hover. */
const LONG_TEMPLATE_NAME = 32

/**
 * New broadcast: its subject, the only thing a broadcast is called (Tyler,
 * 13 Dec 2026: "there is no such thing as broadcast name. only subject"), and the template it
 * starts from ("when I add a new broadcast I should be able to choose a
 * template"). Used by the Broadcasts header's New broadcast and the left
 * panel's Add broadcast, so the two ask the same things.
 *
 * - **Template** starts on the default template, or on Starter blocks when
 *   there is none. `pickTemplate` sets it from outside, as "New broadcast
 *   from it" on a template does.
 * - **`templates` null** means the list is still being read. Making one then
 *   starts from the default, the server's choice, as before there was a list.
 * - Typed values stay when the box is closed, and reset once it is made.
 */
export function useBroadcastForm({
  templates,
  onCreated,
}: {
  templates: BroadcastTemplateItem[] | null
  onCreated: (broadcastId: string) => Promise<void> | void
}) {
  const [subject, setSubject] = React.useState("")
  const [invalid, setInvalid] = React.useState(false)
  // Null until a template is picked: the default then shows.
  const [picked, setPicked] = React.useState<string | null>(null)
  const [run, saving] = useAsyncAction(getBroadcastErrorMessage)
  const subjectId = React.useId()
  const templateId = React.useId()

  const defaultChoice = templates?.find((template) => template.isDefault)?.id ?? STARTER_BLOCKS
  // A pick deleted since stops counting, and the default shows again.
  const stillThere = picked === STARTER_BLOCKS || templates?.some((template) => template.id === picked)
  const choice = picked && stillThere ? picked : defaultChoice

  /** Makes the draft; true once it exists. */
  const submit = async (): Promise<boolean> => {
    if (!subject.trim()) {
      setInvalid(true)
      showErrorToast("Give the broadcast a subject first.")
      return false
    }
    let created = false
    await run(async () => {
      const made = await createBroadcast(
        subject.trim(),
        templates === null && !picked ? undefined : choice === STARTER_BLOCKS ? null : choice
      )
      setSubject("")
      setInvalid(false)
      setPicked(null)
      created = true
      await onCreated(made.id)
    })
    return created
  }

  const fields = (
    <>
      <div className="grid gap-2">
        <Label htmlFor={subjectId}>Subject</Label>
        <Input
          id={subjectId}
          autoFocus
          value={subject}
          maxLength={255}
          placeholder="March update"
          aria-invalid={invalid || undefined}
          onChange={(event) => {
            setSubject(event.target.value)
            if (event.target.value.trim()) setInvalid(false)
          }}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={templateId}>Template</Label>
        <Select value={templates === null && !picked ? "" : choice} onValueChange={setPicked}>
          <SelectTrigger id={templateId} className="w-full min-w-0">
            <SelectValue placeholder="Reading your templates…" />
          </SelectTrigger>
          {/* As wide as the box: a long name is cut short, never widening it. */}
          <SelectContent position="popper" className="w-(--radix-select-trigger-width)">
            {(templates ?? []).map((template) => (
              <TemplateOption key={template.id} template={template} />
            ))}
            <SelectItem value={STARTER_BLOCKS}>Starter blocks</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </>
  )

  return { fields, submit, saving, pickTemplate: setPicked }
}

/**
 * One template in New broadcast's list: its name, cut short when long and
 * shown whole on hover, and Default on the default one. The same words show in
 * the box once picked, tooltip included.
 */
function TemplateOption({ template }: { template: BroadcastTemplateItem }) {
  const name = <span className="min-w-0 truncate">{template.name}</span>
  return (
    <SelectItem value={template.id}>
      {template.name.length > LONG_TEMPLATE_NAME ? (
        <Tooltip>
          <TooltipTrigger asChild>{name}</TooltipTrigger>
          <TooltipContent side="right" className="max-w-80 break-words">
            {template.name}
          </TooltipContent>
        </Tooltip>
      ) : (
        name
      )}
      {template.isDefault ? <Badge variant="secondary">Default</Badge> : null}
    </SelectItem>
  )
}
