import { InfoTip } from "@/components/ui/field-label"

/**
 * The one line above Place when a grid and a DCA ladder would share a coin.
 *
 * The line carries the part that can cost money, and the "i" the rest. It was
 * a five-line paragraph, which in a short window left little room for the
 * fields it was warning about.
 */
export function PairedOrderNotice({
  line,
  tip,
}: {
  line: string
  tip: string
}) {
  return (
    <div
      data-paired-notice
      className="flex items-center gap-1.5 pb-3 text-xs text-muted-foreground"
    >
      <p>{line}</p>
      <InfoTip about="sharing one position" tip={tip} />
    </div>
  )
}
