import { FileTextIcon } from "lucide-react"

import { PropertyBoxRow, type PropertyTone } from "@/components/shared/property-rows"
import { DocumentEditor } from "@/components/shared/rich-text-editor"
import { writeUpStart } from "@/lib/directory/listing-lines"
import { hasWords } from "@/lib/directory/needs-work"
import type { WrittenPageNode } from "@/lib/pages/written-page-body"

/** The long text on a record's public page, as a line of its Details. Its box holds the editor, and it saves by itself. */
export function WriteUpRow({
  label = "Description",
  value,
  missing = false,
  placeholder,
  onChange,
  ...box
}: {
  label?: string
  value: WrittenPageNode
  missing?: boolean
  placeholder: string
  onChange: (body: WrittenPageNode) => void
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const written = hasWords(value)
  const tone: PropertyTone = written ? "plain" : missing ? "missing" : "empty"
  return (
    <PropertyBoxRow {...box} icon={<FileTextIcon />} label={label} value={written ? writeUpStart(value) : missing ? "Missing" : "None"} tone={tone} wide="writing">
      <DocumentEditor value={value} onChange={onChange} placeholder={placeholder} />
    </PropertyBoxRow>
  )
}
