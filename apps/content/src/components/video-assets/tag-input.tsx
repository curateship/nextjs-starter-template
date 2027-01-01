import * as React from "react"
import { XIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { showErrorToast } from "@/lib/toast/error-toast"
import { MAX_ASSET_TAGS, normalizeAssetTags } from "@/lib/video/asset-factories"
import { cn } from "@/lib/utils"

/**
 * Tags as pills inside one box the height of an input. Enter or a comma
 * turns what was typed into a pill, the x on a pill removes it, and
 * Backspace in an empty box removes the last one. Leaving the box keeps
 * whatever was typed, so pressing Save never loses a half-typed tag. An
 * asset's tags are lowercased, as the server stores them; the Vault and Hooks
 * give their own `split`. Each tag is kept once.
 */
export function TagInput({
  id,
  value,
  onChange,
  placeholder,
  disabled,
  known = [],
  split = normalizeAssetTags,
  max = MAX_ASSET_TAGS,
}: {
  id: string
  value: string[]
  onChange: (tags: string[]) => void
  placeholder?: string
  disabled?: boolean
  /** Tags used before, offered while typing. */
  known?: readonly string[]
  /** What was typed as tags. An asset's are lowercased; the Vault's and Hooks' keep their capitals. */
  split?: (text: string) => string[]
  max?: number
}) {
  const [draft, setDraft] = React.useState("")

  function commit(text: string) {
    const has = new Set(value.map((tag) => tag.toLowerCase()))
    const added = split(text).filter((tag) => !has.has(tag.toLowerCase()))
    // Over the limit the typed words stay in the box rather than vanish.
    if (value.length + added.length > max) {
      showErrorToast(`Up to ${max} tags.`)
      return
    }
    setDraft("")
    if (added.length) onChange([...value, ...added])
  }

  return (
    <div
      className={cn(
        "flex min-h-8 w-full flex-wrap items-center gap-1 rounded-lg border border-input px-1.5 py-[3px] transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30",
        disabled && "pointer-events-none opacity-50"
      )}
    >
      {value.map((tag) => (
        <Badge key={tag} variant="secondary" className="h-6 pr-1">
          {tag}
          <button
            type="button"
            aria-label={`Remove tag ${tag}`}
            disabled={disabled}
            className="rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
            onClick={() => onChange(value.filter((other) => other !== tag))}
          >
            <XIcon className="size-3" />
          </button>
        </Badge>
      ))}
      {/* w-0: the input's own 20-character width would push the box past a narrow panel's edge. */}
      <input
        id={id}
        list={known.length ? `${id}-known` : undefined}
        value={draft}
        disabled={disabled}
        placeholder={value.length ? undefined : placeholder}
        className="h-6 w-0 min-w-24 flex-1 bg-transparent px-1 text-base outline-none placeholder:text-muted-foreground md:text-sm"
        onChange={(event) => {
          // A comma ends a tag, and a pasted "host, casual" makes two.
          if (event.target.value.includes(",")) commit(event.target.value)
          else setDraft(event.target.value)
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault()
            commit(draft)
          } else if (event.key === "Backspace" && !draft && value.length) {
            onChange(value.slice(0, -1))
          }
        }}
        onBlur={() => commit(draft)}
      />
      {known.length ? (
        <datalist id={`${id}-known`}>
          {known
            .filter((tag) => !value.includes(tag))
            .map((tag) => (
              <option key={tag} value={tag} />
            ))}
        </datalist>
      ) : null}
    </div>
  )
}
