import { countryName, flagOf } from "@/lib/travel/countries"
import { cn } from "@/lib/utils"

/** A country's flag beside a name (Travel features 8, part 1). A screen reader hears the country. */
export function CountryFlag({ code, className }: { code: string; className?: string }) {
  return (
    <span role="img" aria-label={countryName(code)} className={cn("shrink-0 text-sm leading-none", className)}>
      {flagOf(code)}
    </span>
  )
}
