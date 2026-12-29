import { BoxProblem } from "@/components/shared/box-problem"
import { cn } from "@/lib/utils"

/**
 * The title over a post's words, typed where it is read. It grows with its
 * words, and Enter goes nowhere, because a title is one line.
 */
export function WordsTitle({
  id,
  label,
  value,
  max,
  disabled,
  className,
  onChange,
}: {
  id: string
  label: string
  value: string
  max: number
  disabled?: boolean
  className?: string
  onChange: (value: string) => void
}) {
  const empty = !value.trim()
  return (
    <div className={cn("grid gap-1 px-4 pt-4 pb-2", className)}>
      <textarea
        id={id}
        aria-label={label}
        rows={1}
        value={value}
        maxLength={max}
        disabled={disabled}
        placeholder={label}
        aria-invalid={empty || undefined}
        aria-describedby={empty ? `${id}-problem` : undefined}
        className="field-sizing-content w-full resize-none bg-transparent text-2xl leading-tight font-semibold tracking-tight outline-none placeholder:text-muted-foreground"
        onKeyDown={(event) => {
          if (event.key === "Enter") event.preventDefault()
        }}
        onChange={(event) => onChange(event.target.value.replace(/\n/g, " "))}
      />
      <BoxProblem id={id} words={empty ? `The ${label.toLowerCase()} can't be empty.` : undefined} />
    </div>
  )
}
