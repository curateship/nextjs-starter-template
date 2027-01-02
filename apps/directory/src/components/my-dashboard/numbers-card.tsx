import { Card, CardContent } from "@/components/ui/card"

/** A row of counts, each with its name over it and what it is weighed against under it. */
export function NumbersCard({ numbers }: { numbers: { label: string; value: string; line: string }[] }) {
  return (
    <Card size="sm">
      <CardContent>
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {numbers.map(({ label, value, line }) => (
            <div key={label} className="grid content-start gap-1">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
              <dd className="text-xs text-muted-foreground">{line}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  )
}
