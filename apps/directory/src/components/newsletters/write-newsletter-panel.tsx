import * as React from "react"

import { InspectorCard, InspectorNote } from "@/components/automations/inspector-card"
import { FieldLabel } from "@/components/ui/field-label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { loadNewsletterTemplates, type NewsletterTemplateRow } from "@/lib/api/newsletters/templates"
import type { AutomationNodeFieldsProps } from "@/lib/automations/node-descriptor"
import { readWriteNewsletterTemplate } from "@/lib/newsletters/write-newsletter-step"

/** A Select item cannot hold "", so the main template travels as this. */
const MAIN = "main"

/** The Write newsletter draft step's settings: which template it writes from. */
export default function WriteNewsletterFields({ node, onChange }: AutomationNodeFieldsProps) {
  const templateId = readWriteNewsletterTemplate(node.settings)
  // Advisory: a failed load leaves only the main template to pick, and the step still saves.
  const [templates, setTemplates] = React.useState<NewsletterTemplateRow[] | null>(null)
  React.useEffect(() => {
    let cancelled = false
    loadNewsletterTemplates()
      .then((rows) => {
        if (!cancelled) setTemplates(rows)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])
  const gone = templates !== null && templateId !== "" && !templates.some((template) => template.id === templateId)
  const id = `write-newsletter-${node.id}-template`

  return (
    <InspectorCard title="Newsletter">
      <div className="grid gap-1.5">
        <FieldLabel htmlFor={id} className="text-xs">
          Template
        </FieldLabel>
        <Select
          value={templateId || MAIN}
          onValueChange={(value) => onChange({ ...node, settings: { ...node.settings, templateId: value === MAIN ? "" : value } })}
        >
          <SelectTrigger id={id} className="w-full sm:w-fit">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={MAIN}>The main template</SelectItem>
            {templates?.map((template) => (
              <SelectItem key={template.id} value={template.id}>
                {template.name}
              </SelectItem>
            ))}
            {templateId && !templates?.some((template) => template.id === templateId) ? (
              <SelectItem value={templateId}>{templates === null ? "Loading…" : "Deleted template"}</SelectItem>
            ) : null}
          </SelectContent>
        </Select>
        {gone ? <InspectorNote className="mt-1">This template was deleted. The step stops until you pick another one.</InspectorNote> : null}
      </div>
      <InspectorNote>This step writes a draft and never sends it. The draft waits in Newsletters until you click Review and send.</InspectorNote>
    </InspectorCard>
  )
}
